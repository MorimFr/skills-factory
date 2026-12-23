import { cleanText, collect, folderOf, REPO, SourceError, type Listing } from "./skill-md"
import type { Source } from "./types"

/** Só leitura e sem login: o GitHub responde apenas pelo que é público, até 60 consultas por hora. */
const API = "https://api.github.com/repos"
const RAW = "https://raw.githubusercontent.com"

export interface Address {
  repo: string
  /** Pedaços depois de /tree/ ou /blob/: a branch, que pode ter barras, e o caminho. */
  rest: string[]
}

/** Aceita dono/repositório e links de repositório, de pasta ou de arquivo. */
export function parseLink(input: string): Address | null {
  let text = input.trim().replace(/^git@github\.com:/i, "https://github.com/")
  if (REPO.test(text) && !/^(www\.)?github\.com\//i.test(text)) text = `https://github.com/${text}`
  if (!/^https?:\/\//i.test(text)) text = `https://${text}`
  let url: URL
  try {
    url = new URL(text)
  } catch {
    return null
  }
  const parts = url.pathname.split("/").filter(Boolean).map((p) => { try { return decodeURIComponent(p) } catch { return p } })
  const host = url.hostname.toLowerCase()
  const raw = host === "raw.githubusercontent.com"
  if (!raw && host !== "github.com" && host !== "www.github.com") return null
  const repo = `${parts[0]}/${(parts[1] ?? "").replace(/\.git$/i, "")}`
  if (!REPO.test(repo)) return null
  let rest = raw ? parts.slice(2) : ["tree", "blob", "raw"].includes(parts[2]) ? parts.slice(3) : []
  if (rest[0] === "refs" && (rest[1] === "heads" || rest[1] === "tags")) rest = rest.slice(2)
  return { repo, rest }
}

const encode = (path: string) => path.split("/").map(encodeURIComponent).join("/")
/** Endereço da pasta da skill ou de um arquivo dela, na versão importada. */
export const fileUrl = (s: Source, file?: string) =>
  `https://github.com/${s.repo}/${file === undefined ? "tree" : "blob"}/${s.commit || "HEAD"}/${encode((folderOf(s.path) + (file ?? "")).replace(/\/$/, ""))}`

async function ask(url: string, signal?: AbortSignal) {
  let res: Response
  try {
    // Sem cache: um repositório que acabou de ficar público não pode parecer fechado por causa da resposta antiga.
    res = await fetch(url, { signal, cache: "no-store" })
  } catch (e) {
    if (signal?.aborted) throw e
    throw new SourceError(typeof window !== "undefined" && window.self !== window.top
      ? "Esta página não alcança o GitHub. Use o .zip do repositório ou o app instalado"
      : "Não deu para falar com o GitHub. Confira a conexão e tente de novo")
  }
  if ((res.status === 403 || res.status === 429) && (res.headers.get("x-ratelimit-remaining") === "0" || res.headers.has("retry-after") || res.status === 429)) {
    const reset = Number(res.headers.get("x-ratelimit-reset"))
    const when = res.headers.get("x-ratelimit-remaining") === "0" && reset ? `às ${new Date(reset * 1000 + 59_999).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })}` : "em alguns minutos"
    throw new SourceError(`O GitHub limita as buscas sem login, e o limite acabou por agora. Tente de novo ${when} ou use o .zip`)
  }
  return res
}
const fail = (res: Response) => new SourceError(`O GitHub respondeu com um erro (${res.status}). Tente de novo daqui a pouco`)

interface Commit { sha: string; html_url: string }

/** Nulo quando o repositório existe e a branch não. */
async function commitOf(repo: string, ref: string, signal?: AbortSignal): Promise<Commit | null> {
  const res = await ask(`${API}/${repo}/commits/${encodeURIComponent(ref)}?per_page=1`, signal)
  if (res.status === 422) return null
  if (res.status === 409) throw new SourceError("Este repositório está vazio")
  if (res.status === 404 || res.status === 403 || res.status === 451) throw new SourceError(`Não consegui abrir ${repo}. Ele é privado ou o endereço está errado. Se você acabou de deixá-lo público, espere um minuto e tente de novo`)
  if (!res.ok) throw fail(res)
  return (await res.json()) as Commit
}

/** Separa a branch do caminho. "a/b/c" pode ser a branch "a" ou a branch "a/b". */
async function resolve(repo: string, rest: string[], signal?: AbortSignal) {
  if (!rest.length) return { commit: (await commitOf(repo, "HEAD", signal))!, ref: "", within: "" }
  const first = await commitOf(repo, rest[0], signal)
  // Um link com a versão exata não acompanha nada: dali em diante vale a branch principal.
  if (first) return { commit: first, ref: /^[0-9a-f]{40}$/.test(rest[0]) ? "" : rest[0], within: rest.slice(1).join("/") }
  const whole = rest.join("/")
  for (const kind of ["heads", "tags"]) {
    const res = await ask(`${API}/${repo}/git/matching-refs/${kind}/${encodeURIComponent(rest[0])}`, signal)
    if (!res.ok) continue
    const names = ((await res.json()) as { ref: string }[]).map((r) => r.ref.slice(`refs/${kind}/`.length))
    const ref = names.filter((n) => whole === n || whole.startsWith(`${n}/`)).sort((a, b) => b.length - a.length)[0]
    const commit = ref && (await commitOf(repo, ref, signal))
    if (commit) return { commit, ref, within: whole.slice(ref.length + 1) }
  }
  throw new SourceError(`Não achei a branch ${rest[0]} em ${repo}`)
}

async function readRaw(repo: string, commit: string, path: string, signal?: AbortSignal) {
  const res = await ask(`${RAW}/${repo}/${commit}/${encode(path)}`, signal)
  if (res.status === 404) return null
  if (!res.ok) throw fail(res)
  return cleanText(await res.text())
}

export async function searchGitHub({ repo: typed, rest }: Address, signal?: AbortSignal, onProgress?: (done: number, total: number) => void): Promise<Listing> {
  const { commit, ref, within } = await resolve(typed, rest, signal)
  // O endereço da resposta traz o nome atual, se o repositório mudou de nome ou de dono.
  const now = /^https:\/\/github\.com\/([^/]+\/[^/]+)\/commit\//.exec(commit.html_url)?.[1]
  const repo = now && REPO.test(now) ? now : typed
  const res = await ask(`${API}/${repo}/git/trees/${commit.sha}?recursive=1`, signal)
  if (!res.ok) throw fail(res)
  const { tree, truncated } = (await res.json()) as { tree: { path: string; mode: string; type: string; size?: number }[]; truncated: boolean }
  return collect({
    // 120000 é atalho para outro arquivo: o texto dele seria só um caminho.
    files: tree.filter((t) => t.type === "blob" && t.mode !== "120000").map((t) => ({ path: t.path, size: t.size ?? 0 })),
    within: within.replace(/\/+$/, ""), partial: truncated, onProgress,
    base: { kind: "github", repo, ref, commit: commit.sha },
    read: async (path) => {
      const text = await readRaw(repo, commit.sha, path, signal)
      if (text === null) throw new SourceError("O repositório já aparece, mas o GitHub ainda não liberou os arquivos. Espere uns minutos e tente de novo, ou use o .zip")
      return text
    },
  })
}

/** Texto atual de uma skill importada. Não muda nada no plano. */
export async function latest(source: Source, signal?: AbortSignal): Promise<{ body: string; commit: string }> {
  const commit = await commitOf(source.repo, source.ref || "HEAD", signal)
  if (!commit) throw new SourceError(`A branch ${source.ref} não existe mais em ${source.repo}`)
  const body = await readRaw(source.repo, commit.sha, source.path, signal)
  if (body === null) throw new SourceError(`O arquivo não está mais em ${source.path}. Se o repositório acabou de ficar público, espere uns minutos e tente de novo`)
  return { body, commit: commit.sha }
}
