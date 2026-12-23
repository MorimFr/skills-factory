import type { Skill, Source } from "./types"

/** dono/repositório, nos nomes que o GitHub aceita. */
export const REPO = /^[a-z\d][a-z\d-]{0,38}\/(?!\.{1,2}$)[\w.-]{1,100}$/i
/** Quantos dos outros arquivos da pasta ficam anotados na skill. */
export const MAX_FILES = 50

/** Erro com um texto pronto para a pessoa ler. */
export class SourceError extends Error {}

/** Mesma forma em todo lugar, para comparar textos que vieram de sistemas diferentes. */
export const cleanText = (text: string) => text.replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n")

/** Impressão curta do texto (cyrb53). Só compara versões, não protege nada. */
export function hashText(text: string) {
  let a = 0xdeadbeef, b = 0x41c6ce57
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i)
    a = Math.imul(a ^ c, 2654435761)
    b = Math.imul(b ^ c, 1597334677)
  }
  a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909)
  b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909)
  return (4294967296 * (2097151 & b) + (a >>> 0)).toString(36)
}

/** Lê nome e descrição do cabeçalho do SKILL.md. Cobre as formas de texto do YAML usadas ali. */
export function readHeader(text: string): { name: string; description: string } {
  const head = /^---[ \t]*\n([\s\S]*?)\n---[ \t]*(?:\n|$)/.exec(cleanText(text))?.[1].split("\n") ?? []
  const read = (key: string) => {
    const at = head.findIndex((l) => l.startsWith(`${key}:`))
    if (at < 0) return ""
    const first = head[at].slice(key.length + 1).trim()
    const next = head.slice(at + 1)
    const end = next.findIndex((l) => l.trim() && !/^\s/.test(l))
    const more = (end < 0 ? next : next.slice(0, end)).map((l) => l.trim())
    if (/^[|>][-+\d]*(\s+#.*)?$/.test(first)) return more.join(" ")
    const all = [first, ...more].join(" ").trim()
    const quoted = /^"((?:[^"\\]|\\.)*)"|^'((?:[^']|'')*)'/.exec(all)
    if (quoted?.[1] !== undefined) {
      try {
        return JSON.parse(`"${quoted[1]}"`) as string
      } catch {
        return quoted[1].replace(/\\(.)/g, "$1")
      }
    }
    if (quoted) return quoted[2].replaceAll("''", "'")
    return all.replace(/(^|\s)#.*$/, "")
  }
  const flat = (s: string) => s.replace(/\s+/g, " ").trim()
  return { name: flat(read("name")), description: flat(read("description")) }
}

export interface Found {
  name: string
  description: string
  body: string
  source: Source
  /** Outras pastas com exatamente o mesmo texto. */
  copies: string[]
}
export interface Listing {
  found: Found[]
  /** Quantos SKILL.md existem na origem, com as cópias e os que ficaram de fora. */
  total: number
  /** A origem não mostrou tudo o que tem. */
  partial: boolean
}

export const MAX_SKILLS = 300
export const MAX_BYTES = 1024 * 1024
const isSkill = (path: string) => /(^|\/)skill\.md$/i.test(path)
export const folderOf = (path: string) => path.slice(0, path.lastIndexOf("/") + 1)

/** Acha as skills numa lista de arquivos e lê só o texto delas. */
export async function collect({ files, within, base, read, partial = false, onProgress }: {
  files: { path: string; size: number }[]
  /** Pasta ou arquivo do link. Vazio é tudo. */
  within: string
  base: Pick<Source, "kind" | "repo" | "ref" | "commit">
  read: (path: string) => Promise<string>
  partial?: boolean
  onProgress?: (done: number, total: number) => void
}): Promise<Listing> {
  const all = files.filter((f) => isSkill(f.path) && (!within || f.path === within || f.path.startsWith(`${within}/`)))
  // As pastas mais curtas e visíveis vêm primeiro: entre cópias iguais, é a delas que aparece.
  const weight = (p: string) => (/(^|\/)\./.test(p) ? 1000 : 0) + p.length
  const list = all.filter((f) => f.size <= MAX_BYTES).sort((a, b) => weight(a.path) - weight(b.path)).slice(0, MAX_SKILLS)
  // Cada arquivo é da skill mais próxima acima dele.
  const mates = new Map<string, string[]>(files.filter((f) => isSkill(f.path)).map((f) => [folderOf(f.path), []]))
  for (const { path } of files) {
    if (isSkill(path)) continue
    let home = folderOf(path)
    while (home && !mates.has(home)) home = folderOf(home.slice(0, -1))
    const mine = mates.get(home)
    if (mine && mine.length < MAX_FILES) mine.push(path.slice(home.length))
  }

  const texts: string[] = []
  let next = 0, done = 0
  onProgress?.(0, list.length)
  const worker = async () => {
    try {
      while (next < list.length) {
        const i = next++
        texts[i] = cleanText(await read(list[i].path))
        onProgress?.(++done, list.length)
      }
    } catch (e) {
      // Uma falha encerra também os outros leitores.
      next = list.length
      throw e
    }
  }
  await Promise.all(Array.from({ length: 8 }, worker))

  const byText = new Map<string, Found>()
  list.forEach(({ path }, i) => {
    const body = texts[i]
    const same = byText.get(body)
    if (same) return same.copies.push(path)
    const { name, description } = readHeader(body)
    const home = folderOf(path)
    byText.set(body, {
      name: (name || home.split("/").at(-2) || base.repo.split("/").at(-1)!).slice(0, 80), description, body, copies: [],
      source: { ...base, path, hash: hashText(body), files: mates.get(home) ?? [] },
    })
  })
  const found = [...byText.values()].sort((a, b) => a.name.localeCompare(b.name, "pt-BR") || a.source.path.localeCompare(b.source.path))
  return { found, total: all.length, partial }
}

/** O mesmo repositório pode ter vindo pelo link ou pelo .zip, cuja pasta principal é "nome-branch". */
function sameRepo(a: Source, b: Source) {
  const x = a.repo.toLowerCase(), y = b.repo.toLowerCase()
  if (a.kind === b.kind) return x === y
  const [zip, name] = a.kind === "zip" ? [x, y.split("/")[1]] : [y, x.split("/")[1]]
  return zip === name || zip.startsWith(`${name}-`)
}

export type Standing = "nova" | "igual" | "editada" | "mudou" | "ambas"

/** Compara o texto que está na biblioteca com o da origem. */
export function standing(skill: Pick<Skill, "body" | "source">, body: string): Exclude<Standing, "nova"> {
  if (skill.body === body) return "igual"
  const edited = hashText(cleanText(skill.body)) !== skill.source?.hash
  if (hashText(body) === skill.source?.hash) return "editada"
  return edited ? "ambas" : "mudou"
}

export function match(found: Found, library: Skill[]): { skill: Skill | null; state: Standing } {
  const skill = library.find((s) => s.source && [found.source.path, ...found.copies].includes(s.source.path) && sameRepo(s.source, found.source)) ?? null
  return { skill, state: skill ? standing(skill, found.body) : "nova" }
}

/** Troca o texto e a origem. O que a pessoa decidiu na ficha continua como está. */
export function renew(skill: Skill, found: Pick<Found, "body" | "source">): Skill {
  const old = readHeader(skill.body).description
  const keep = skill.source?.kind === "github" && found.source.kind === "zip" ? skill.source : null
  return {
    ...skill,
    body: found.body,
    description: !skill.description.trim() || skill.description === old ? readHeader(found.body).description || skill.description : skill.description,
    // Um .zip renova uma skill do GitHub sem apagar o endereço dela.
    source: { ...found.source, ...(keep && { kind: keep.kind, repo: keep.repo, ref: keep.ref }), path: skill.source?.path ?? found.source.path },
  }
}

export interface Line {
  kind: "igual" | "sai" | "entra" | "salto"
  text: string
}

/** Diferença linha a linha, com duas linhas de contexto em volta de cada mudança. */
export function diffLines(before: string, after: string): Line[] {
  const a = before.split("\n"), b = after.split("\n")
  let start = 0, end = 0
  while (start < a.length && start < b.length && a[start] === b[start]) start++
  while (end < a.length - start && end < b.length - start && a[a.length - 1 - end] === b[b.length - 1 - end]) end++
  const x = a.slice(start, a.length - end), y = b.slice(start, b.length - end)
  const line = (kind: Line["kind"]) => (text: string): Line => ({ kind, text })
  const middle: Line[] = []
  if (x.length * y.length > 4_000_000) middle.push(...x.map(line("sai")), ...y.map(line("entra")))
  else {
    const w = y.length + 1
    const best = new Uint16Array((x.length + 1) * w)
    for (let i = x.length - 1; i >= 0; i--) for (let j = y.length - 1; j >= 0; j--) best[i * w + j] = x[i] === y[j] ? best[(i + 1) * w + j + 1] + 1 : Math.max(best[(i + 1) * w + j], best[i * w + j + 1])
    let i = 0, j = 0
    while (i < x.length || j < y.length) {
      if (i < x.length && j < y.length && x[i] === y[j]) { middle.push(line("igual")(x[i++])); j++ }
      else if (i < x.length && (j >= y.length || best[(i + 1) * w + j] >= best[i * w + j + 1])) middle.push(line("sai")(x[i++]))
      else middle.push(line("entra")(y[j++]))
    }
  }
  const all = [...a.slice(0, start).map(line("igual")), ...middle, ...a.slice(a.length - end).map(line("igual"))]
  const near = all.map((_, k) => all.slice(Math.max(0, k - 2), k + 3).some((l) => l.kind !== "igual"))
  return all.flatMap((l, k) => (near[k] ? [l] : near[k - 1] || (k === 0 && near.some(Boolean)) ? [{ kind: "salto" as const, text: "" }] : []))
}
