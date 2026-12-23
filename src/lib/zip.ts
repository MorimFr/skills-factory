import { collect, MAX_BYTES, SourceError, type Listing } from "./skill-md"

interface Entry { path: string; size: number; packed: number; at: number; method: number; locked: boolean }

const u16 = (v: DataView, at: number) => v.getUint16(at, true)
const u32 = (v: DataView, at: number) => v.getUint32(at, true)
const view = async (file: Blob, from: number, to: number) => new DataView(await file.slice(from, to).arrayBuffer())
const text = (v: DataView, at: number, size: number) => new TextDecoder().decode(new Uint8Array(v.buffer, at, size))
const broken = () => new SourceError("Este arquivo não é um .zip que dê para ler. Se o navegador abriu o .zip sozinho, compacte a pasta de novo")

/** Lê só o índice do .zip, que fica no fim. O conteúdo é aberto depois, um arquivo por vez. */
async function readIndex(file: Blob) {
  const tail = await view(file, Math.max(0, file.size - 65_557), file.size)
  let end = tail.byteLength - 22
  while (end >= 0 && u32(tail, end) !== 0x06054b50) end--
  if (end < 0) throw broken()
  const count = u16(tail, end + 10), size = u32(tail, end + 12), start = u32(tail, end + 16)
  if (count === 0xffff || start === 0xffffffff) throw new SourceError("Este .zip é grande demais. Compacte só a pasta das skills")
  const index = await view(file, start, start + size)
  const entries: Entry[] = []
  for (let i = 0, at = 0; i < count; i++) {
    if (at + 46 > index.byteLength || u32(index, at) !== 0x02014b50) throw broken()
    const name = u16(index, at + 28)
    if (at + 46 + name > index.byteLength) throw broken()
    const path = text(index, at + 46, name)
    // Os 4 bits de cima dizem o tipo no Unix: 0xA é atalho para outro arquivo.
    if (!path.endsWith("/") && u32(index, at + 38) >>> 28 !== 0xa) {
      entries.push({ path, size: u32(index, at + 24), packed: u32(index, at + 20), at: u32(index, at + 42), method: u16(index, at + 10), locked: (u16(index, at + 8) & 1) === 1 })
    }
    at += 46 + name + u16(index, at + 30) + u16(index, at + 32)
  }
  return { entries, comment: text(tail, end + 22, Math.min(u16(tail, end + 20), tail.byteLength - end - 22)) }
}

async function readEntry(file: Blob, e: Entry) {
  if (e.locked) throw new SourceError("Este .zip tem senha. Compacte de novo sem ela")
  if (e.method !== 0 && e.method !== 8) throw broken()
  const head = await view(file, e.at, e.at + 30)
  if (head.byteLength < 30 || u32(head, 0) !== 0x04034b50) throw broken()
  const from = e.at + 30 + u16(head, 26) + u16(head, 28)
  const packed = file.slice(from, from + e.packed)
  const parts: BlobPart[] = []
  let size = 0
  try {
    const reader = (e.method ? packed.stream().pipeThrough(new DecompressionStream("deflate-raw")) : packed.stream()).getReader()
    for (let r = await reader.read(); !r.done; r = await reader.read()) {
      // O tamanho anotado no índice pode mentir.
      if ((size += r.value.length) > MAX_BYTES) throw broken()
      parts.push(r.value as BlobPart)
    }
  } catch {
    throw broken()
  }
  return new Blob(parts).text()
}

/** Tudo acontece no navegador: o .zip não é enviado a lugar nenhum. */
export async function searchZip(file: File, onProgress?: (done: number, total: number) => void): Promise<Listing> {
  let index: Awaited<ReturnType<typeof readIndex>>
  try {
    index = await readIndex(file)
  } catch (e) {
    throw e instanceof SourceError ? e : broken()
  }
  // O .zip do GitHub guarda tudo numa pasta "repositorio-branch" e anota a versão exata no comentário.
  const entries = index.entries.filter((e) => !e.path.startsWith("__MACOSX/"))
  const top = entries[0]?.path.split("/")[0] ?? ""
  const wrapped = entries.length > 0 && entries.every((e) => e.path.startsWith(`${top}/`))
  const cut = wrapped ? top.length + 1 : 0
  const byPath = new Map(entries.map((e) => [e.path.slice(cut), e]))
  return collect({
    files: [...byPath].map(([path, e]) => ({ path, size: e.size })), within: "", onProgress,
    base: { kind: "zip", repo: wrapped ? top : file.name.replace(/\.\w+$/, ""), ref: "", commit: /^[0-9a-f]{40}$/.test(index.comment) ? index.comment : "" },
    read: (path) => readEntry(file, byPath.get(path)!),
  })
}
