import { createHash } from "node:crypto"
import { closeSync, existsSync, fsyncSync, openSync, readFileSync, readdirSync, renameSync, writeFileSync } from "node:fs"
import { createServer, type IncomingMessage, type ServerResponse } from "node:http"
import { isIP } from "node:net"
import { extname, join, relative, sep } from "node:path"

/** O arquivo do plano tem o mesmo formato da cópia de segurança, então também pode ser restaurado em Ajustes. */
interface Saved {
  app: "skills-factory"
  version: 1
  revision: string
  savedAt: string
  plan: Record<string, unknown>
}

const MAX_BODY = 20 * 1024 * 1024
const TYPES: Record<string, string> = {
  ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8",
  ".svg": "image/svg+xml", ".png": "image/png", ".woff2": "font/woff2", ".json": "application/json",
}

const isObject = (v: unknown): v is Record<string, unknown> => !!v && typeof v === "object" && !Array.isArray(v)

/** Grava ao lado e troca no fim: uma queda no meio nunca deixa o arquivo pela metade. */
function writeWhole(file: string, text: string) {
  const temp = `${file}.tmp`
  const fd = openSync(temp, "w", 0o660)
  try {
    writeFileSync(fd, text)
    fsyncSync(fd)
  } finally {
    closeSync(fd)
  }
  renameSync(temp, file)
}

class HttpError extends Error {
  status: number
  constructor(status: number, message: string) {
    super(message)
    this.status = status
  }
}

async function readJson(req: IncomingMessage) {
  // Exigir JSON obriga o navegador a pedir licença antes de um envio vindo de outro site, e ela nunca é dada.
  if (!req.headers["content-type"]?.startsWith("application/json")) throw new HttpError(415, "Envie JSON")
  const parts: Buffer[] = []
  let size = 0
  for await (const part of req) {
    size += part.length
    if (size > MAX_BODY) throw new HttpError(413, "O plano passou do tamanho aceito")
    parts.push(part)
  }
  try {
    const body: unknown = JSON.parse(Buffer.concat(parts).toString("utf8"))
    if (isObject(body)) return body
  } catch {
    // Cai no erro abaixo.
  }
  throw new HttpError(400, "JSON inválido")
}

export interface Options {
  dataDir: string
  webDir: string
  /** Nomes em que o app atende, além de localhost e de endereços IP. */
  hosts?: string[]
}

export function createApp({ dataDir, webDir, hosts = [] }: Options) {
  const planFile = join(dataDir, "plano.json")

  const files = new Map<string, Buffer>()
  for (const f of readdirSync(webDir, { recursive: true, withFileTypes: true })) {
    if (f.isFile()) files.set(`/${relative(webDir, join(f.parentPath, f.name)).split(sep).join("/")}`, readFileSync(join(f.parentPath, f.name)))
  }

  const load = (): Saved | null => {
    if (!existsSync(planFile)) return null
    try {
      const saved: unknown = JSON.parse(readFileSync(planFile, "utf8"))
      // Uma cópia de segurança posta à mão na pasta não tem revisão: o conteúdo serve de identidade.
      if (isObject(saved) && saved.app === "skills-factory" && isObject(saved.plan)) {
        return { revision: createHash("sha256").update(JSON.stringify(saved.plan)).digest("hex"), savedAt: "", ...saved } as Saved
      }
    } catch (e) {
      console.error(e)
    }
    throw new HttpError(500, "O arquivo do plano está ilegível. Ele não foi alterado")
  }

  /**
   * O app não tem login. Um site qualquer poderia apontar o próprio domínio
   * para este endereço e ler o plano pelo navegador da pessoa (DNS rebinding).
   * Por isso, só valem os nomes conhecidos. Um IP não serve para esse ataque.
   */
  const knownHost = (req: IncomingMessage) => {
    const host = (req.headers.host ?? "").replace(/:\d+$/, "").toLowerCase()
    return host === "localhost" || isIP(host.replace(/^\[|\]$/g, "")) > 0 || hosts.includes(host)
  }

  const send = (res: ServerResponse, status: number, body: unknown) => {
    res.writeHead(status, { "Content-Type": "application/json", "Cache-Control": "no-store" })
    res.end(JSON.stringify(body))
  }

  async function api(req: IncomingMessage, res: ServerResponse, path: string) {
    if (path === "/api/health") return send(res, 200, { ok: true })
    if (path !== "/api/plan") throw new HttpError(404, "Não existe")
    if (req.method === "GET") {
      const saved = load()
      return send(res, 200, { revision: saved?.revision ?? null, plan: saved?.plan ?? null })
    }
    if (req.method === "PUT") {
      const { base, next: revision, plan } = await readJson(req)
      if (!isObject(plan)) throw new HttpError(400, "Falta o plano")
      if (typeof revision !== "string" || !/^[\w-]{8,64}$/.test(revision)) throw new HttpError(400, "Falta a revisão")
      // Daqui até gravar nada é assíncrono: dois envios nunca se misturam.
      const current = load()
      if ((current?.revision ?? null) !== base) return send(res, 409, { revision: current?.revision ?? null, plan: current?.plan ?? null })
      const next: Saved = { app: "skills-factory", version: 1, revision, savedAt: new Date().toISOString(), plan }
      writeWhole(planFile, JSON.stringify(next, null, 2))
      return send(res, 200, { revision: next.revision })
    }
    throw new HttpError(405, "Método não aceito")
  }

  function page(req: IncomingMessage, res: ServerResponse, path: string) {
    const name = path === "/" ? "/index.html" : path
    const file = files.get(name)
    if (!file) throw new HttpError(404, "Não existe")
    if (req.method !== "GET" && req.method !== "HEAD") throw new HttpError(405, "Método não aceito")
    res.writeHead(200, {
      "Content-Type": TYPES[extname(name)] ?? "application/octet-stream",
      "Content-Length": file.length,
      "Cache-Control": name.startsWith("/assets/") ? "public, max-age=31536000, immutable" : "no-cache",
    })
    res.end(req.method === "HEAD" ? undefined : file)
  }

  return createServer(async (req, res) => {
    res.setHeader("X-Content-Type-Options", "nosniff")
    res.setHeader("Referrer-Policy", "no-referrer")
    // Quem busca skills no GitHub é o navegador, e só nesses dois endereços. Este servidor não acessa a internet.
    res.setHeader("Content-Security-Policy", "default-src 'self'; connect-src 'self' https://api.github.com https://raw.githubusercontent.com; img-src 'self' data:; font-src 'self' data:; style-src 'self' 'unsafe-inline'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'")
    const path = (req.url ?? "/").split("?")[0]
    try {
      if (!knownHost(req)) throw new HttpError(421, "Endereço desconhecido. Inclua este nome em HOSTS")
      if (path.startsWith("/api/")) await api(req, res, path)
      else page(req, res, path)
    } catch (e) {
      if (!(e instanceof HttpError)) console.error(e)
      if (res.headersSent) return res.destroy()
      // O corpo pode ter ficado pela metade: a conexão não é reaproveitada.
      res.setHeader("Connection", "close")
      send(res, e instanceof HttpError ? e.status : 500, { error: e instanceof HttpError ? e.message : "O servidor falhou ao atender" })
    }
  })
}
