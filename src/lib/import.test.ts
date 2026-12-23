import { crc32, deflateRawSync } from "node:zlib"
import { afterEach, describe, expect, it, vi } from "vitest"

import { fromBackup, toBackup } from "./backup"
import { fileUrl, latest, parseLink, searchGitHub } from "./github"
import { collect, diffLines, hashText, match, readHeader, renew, standing } from "./skill-md"
import { usePlan } from "./store"
import { emptyPlan, type Skill, type Source } from "./types"
import { searchZip } from "./zip"

const SHA = "b2e42b71b15bb1a0957fdf9419597f5e174604dd"
const md = (name: string, text = "Passos") => `---\nname: ${name}\ndescription: Faz ${name}\n---\n\n${text}\n`
const source = (over: Partial<Source> = {}): Source => ({ kind: "github", repo: "ana/skills", ref: "", path: "a/SKILL.md", commit: SHA, hash: hashText(md("a")), files: [], ...over })
const skill = (over: Partial<Skill> = {}): Skill => ({ id: "1", name: "a", description: "Faz a", body: md("a"), triggers: ["pedido"], onRequest: "oi", onEvent: "", status: "em-uso", memberIds: [], source: source(), ...over })

describe("cabeçalho do SKILL.md", () => {
  it("lê as formas de texto usadas no YAML", () => {
    expect(readHeader("---\nname: pdf # nota\ndescription: Lê C#: e mais\n---\n")).toEqual({ name: "pdf", description: "Lê C#: e mais" })
    expect(readHeader('---\r\nname: "a \\"b\\""\r\ndescription: \'d\'\'água\'\r\n---')).toEqual({ name: 'a "b"', description: "d'água" })
    expect(readHeader("---\ndescription: >-\n  Uma linha\n  e outra\n\n  fim\nname: x\n---\n")).toEqual({ name: "x", description: "Uma linha e outra fim" })
    expect(readHeader("---\nname: x\ndescription: começa\n  e continua\nlicense: MIT\n---\n").description).toBe("começa e continua")
    expect(readHeader("---\nmetadata:\n  name: outro\n---\n")).toEqual({ name: "", description: "" })
    expect(readHeader("# Sem cabeçalho\nname: x")).toEqual({ name: "", description: "" })
  })
})

describe("links do GitHub", () => {
  it("aceita repositório, pasta, arquivo e a forma curta", () => {
    const repo = "ana/skills"
    for (const l of ["ana/skills", "github.com/ana/skills", " https://github.com/ana/skills/ ", "https://www.github.com/ana/skills.git", "git@github.com:ana/skills.git", "https://github.com/ana/skills?tab=readme#x", "https://github.com/ana/skills/issues/3"]) expect(parseLink(l), l).toEqual({ repo, rest: [] })
    expect(parseLink("https://github.com/ana/skills/tree/main/uma%20pasta/a")).toEqual({ repo, rest: ["main", "uma pasta", "a"] })
    expect(parseLink("https://github.com/ana/skills/blob/refs/heads/main/a/SKILL.md")).toEqual({ repo, rest: ["main", "a", "SKILL.md"] })
    expect(parseLink("https://raw.githubusercontent.com/ana/skills/main/a/SKILL.md")).toEqual({ repo, rest: ["main", "a", "SKILL.md"] })
  })
  it("recusa outros endereços", () => {
    for (const l of ["", "skills", "github.com/ana", "https://gitlab.com/ana/skills", "https://github.com.mau.com/ana/skills", "https://github.com/ana/..", "javascript:alert(1)//a", "http://169.254.169.254/latest/meta-data"]) expect(parseLink(l), l).toBeNull()
  })
})

describe("achar as skills", () => {
  const list = (files: Record<string, string>, within = "") =>
    collect({ files: Object.entries(files).map(([path, t]) => ({ path, size: t.length })), within, base: { kind: "github", repo: "ana/skills", ref: "", commit: SHA }, read: async (p) => files[p] })

  it("procura em toda pasta, junta cópias iguais e anota os arquivos de cada uma", async () => {
    const { found, total } = await list({
      "README.md": "", ".claude/skills/a/SKILL.md": md("a"), "skills/a/SKILL.md": md("a"), "skills/a/scripts/x.py": "", "skills/a/interna/SKILL.md": md("b"), "skills/a/interna/y.md": "", "sem-nome/skill.md": "texto",
    })
    expect(total).toBe(4)
    expect(found.map((f) => [f.name, f.source.path, f.copies, f.source.files])).toEqual([
      ["a", "skills/a/SKILL.md", [".claude/skills/a/SKILL.md"], ["scripts/x.py"]],
      ["b", "skills/a/interna/SKILL.md", [], ["y.md"]],
      ["sem-nome", "sem-nome/skill.md", [], []],
    ])
  })
  it("fica só na pasta ou no arquivo do link", async () => {
    const files = { "a/SKILL.md": md("a"), "ab/SKILL.md": md("ab"), "a/x/SKILL.md": md("x") }
    expect((await list(files, "a")).found.map((f) => f.name)).toEqual(["a", "x"])
    expect((await list(files, "a/SKILL.md")).found.map((f) => f.name)).toEqual(["a"])
    expect((await list(files, "nada")).found).toEqual([])
  })
  it("diz quantas ficaram de fora do limite", async () => {
    const { found, total } = await list(Object.fromEntries(Array.from({ length: 310 }, (_, i) => [`s${i}/SKILL.md`, md(`s${i}`)])))
    expect([found.length, total]).toEqual([300, 310])
  })
})

describe("busca no GitHub", () => {
  afterEach(() => vi.unstubAllGlobals())
  const json = (body: unknown, status = 200, headers = {}) => new Response(JSON.stringify(body), { status, headers })
  const commit = (repo = "ana/skills") => json({ sha: SHA, html_url: `https://github.com/${repo}/commit/${SHA}` })
  const serve = (routes: Record<string, () => Response>) => {
    const calls: string[] = []
    vi.stubGlobal("fetch", async (url: string) => {
      const path = url.replace("https://api.github.com/repos/", "").replace("https://raw.githubusercontent.com/", "raw:")
      calls.push(path)
      return routes[path]?.() ?? json({}, 404)
    })
    return calls
  }
  const tree = () => json({ truncated: false, tree: [{ path: "a/SKILL.md", mode: "100644", type: "blob", size: 9 }, { path: "b/SKILL.md", mode: "120000", type: "blob", size: 9 }, { path: "sub", mode: "160000", type: "commit" }] })
  const go = (link: string) => searchGitHub(parseLink(link)!)

  it("gasta duas consultas, ignora atalhos e segue o nome novo do repositório", async () => {
    const calls = serve({ "ana/antigo/commits/HEAD?per_page=1": () => commit(), [`ana/skills/git/trees/${SHA}?recursive=1`]: tree, [`raw:ana/skills/${SHA}/a/SKILL.md`]: () => new Response(md("a").replaceAll("\n", "\r\n")) })
    const { found } = await go("ana/antigo")
    expect(found).toHaveLength(1)
    expect(found[0]).toMatchObject({ name: "a", body: md("a"), source: source() })
    expect(calls).toHaveLength(3)
  })
  it("separa do caminho uma branch com barra", async () => {
    serve({
      "ana/skills/commits/feat?per_page=1": () => json({}, 422),
      "ana/skills/git/matching-refs/heads/feat": () => json([{ ref: "refs/heads/feat/x" }, { ref: "refs/heads/feature" }]),
      "ana/skills/commits/feat%2Fx?per_page=1": () => commit(), [`ana/skills/git/trees/${SHA}?recursive=1`]: tree, [`raw:ana/skills/${SHA}/a/SKILL.md`]: () => new Response(md("a")),
    })
    expect((await go("https://github.com/ana/skills/tree/feat/x/a")).found[0].source).toMatchObject({ ref: "feat/x", path: "a/SKILL.md" })
    await expect(go("https://github.com/ana/skills/tree/outra")).rejects.toThrow(/Não consegui abrir/)
  })
  it("explica repositório fechado, recém-aberto, vazio, limite e falta de conexão", async () => {
    serve({})
    await expect(go("ana/skills")).rejects.toThrow(/privado ou o endereço está errado.*espere um minuto/)
    serve({ "ana/skills/commits/HEAD?per_page=1": () => commit(), [`ana/skills/git/trees/${SHA}?recursive=1`]: tree })
    await expect(go("ana/skills")).rejects.toThrow(/ainda não liberou os arquivos/)
    serve({ "ana/skills/commits/HEAD?per_page=1": () => json({}, 409) })
    await expect(go("ana/skills")).rejects.toThrow(/vazio/)
    serve({ "ana/skills/commits/HEAD?per_page=1": () => json({}, 403, { "x-ratelimit-remaining": "0", "x-ratelimit-reset": "1797986814" }) })
    await expect(go("ana/skills")).rejects.toThrow(/limite acabou por agora. Tente de novo às \d\d:\d\d/)
    vi.stubGlobal("fetch", async () => { throw new TypeError("Failed to fetch") })
    await expect(go("ana/skills")).rejects.toThrow(/Confira a conexão/)
  })
  it("confere a versão atual sem mexer na skill", async () => {
    serve({ "ana/skills/commits/HEAD?per_page=1": () => commit(), [`raw:ana/skills/${SHA}/a/SKILL.md`]: () => new Response(md("a", "Novos")) })
    expect(await latest(source())).toEqual({ body: md("a", "Novos"), commit: SHA })
    await expect(latest(source({ path: "sumiu/SKILL.md" }))).rejects.toThrow(/não está mais em sumiu/)
    serve({})
    await expect(latest(source())).rejects.toThrow(/Não consegui abrir ana\/skills/)
  })
})

describe("leitura do .zip", () => {
  /** Um .zip mínimo, como o que o GitHub entrega. */
  const zip = (files: [path: string, text: string, over?: { stored?: boolean; mode?: number; flags?: number }][], comment = "", name = "baixado.zip") => {
    const body: Buffer[] = [], index: Buffer[] = []
    let at = 0
    for (const [path, text, { stored = false, mode = 0o100644, flags = 0 } = {}] of files) {
      const raw = Buffer.from(text), data = stored ? raw : deflateRawSync(raw), n = Buffer.from(path)
      const common = Buffer.alloc(26)
      common.writeUInt16LE(20, 0); common.writeUInt16LE(flags, 2); common.writeUInt16LE(stored ? 0 : 8, 4)
      common.writeUInt32LE(crc32(raw), 10); common.writeUInt32LE(data.length, 14); common.writeUInt32LE(raw.length, 18); common.writeUInt16LE(n.length, 22)
      const extra = Buffer.alloc(14)
      extra.writeUInt32LE((mode << 16) >>> 0, 6); extra.writeUInt32LE(at, 10)
      body.push(Buffer.from("PK\x03\x04"), common, n, data)
      index.push(Buffer.from("PK\x01\x02"), Buffer.from([20, 3]), common, extra, n)
      at += 30 + n.length + data.length
    }
    const dir = Buffer.concat(index), end = Buffer.alloc(22)
    end.write("PK\x05\x06", 0, "latin1"); end.writeUInt16LE(files.length, 8); end.writeUInt16LE(files.length, 10); end.writeUInt32LE(dir.length, 12); end.writeUInt32LE(at, 16); end.writeUInt16LE(comment.length, 20)
    return new File([Buffer.concat([...body, dir, end, Buffer.from(comment)])], name)
  }

  it("lê o .zip do GitHub, com a versão que ele anota", async () => {
    const { found } = await searchZip(zip([["skills-main/", "", { stored: true }], ["skills-main/ação/SKILL.md", md("a")], ["skills-main/ação/x.py", ""], ["skills-main/b/SKILL.md", "../a/SKILL.md", { mode: 0o120000 }], ["skills-main/c/SKILL.md", md("c"), { stored: true }]], SHA))
    expect(found.map((f) => f.source)).toEqual([
      { kind: "zip", repo: "skills-main", ref: "", path: "ação/SKILL.md", commit: SHA, hash: hashText(md("a")), files: ["x.py"] },
      { kind: "zip", repo: "skills-main", ref: "", path: "c/SKILL.md", commit: SHA, hash: hashText(md("c")), files: [] },
    ])
  })
  it("aceita um .zip sem pasta principal e o de uma skill só", async () => {
    expect((await searchZip(zip([["a/SKILL.md", md("a")], ["LEIA.md", ""]], "", "minhas.zip"))).found[0].source).toMatchObject({ repo: "minhas", path: "a/SKILL.md", commit: "" })
    expect((await searchZip(zip([["pdf/SKILL.md", "texto"]]))).found[0]).toMatchObject({ name: "pdf", source: { path: "SKILL.md" } })
  })
  it("recusa o que não dá para ler", async () => {
    await expect(searchZip(new File(["oi"], "a.zip"))).rejects.toThrow(/não é um .zip/)
    await expect(searchZip(new File([], "a.zip"))).rejects.toThrow(/não é um .zip/)
    await expect(searchZip(zip([["a/SKILL.md", md("a"), { flags: 1 }]]))).rejects.toThrow(/senha/)
    expect((await searchZip(zip([["a/SKILL.md", "x".repeat(2_000_000)]])))).toMatchObject({ found: [], total: 1 })
  })
})

describe("biblioteca", () => {
  const found = (body: string, over: Partial<Source> = {}) => ({ name: "a", description: "", body, copies: [], source: source({ hash: hashText(body), ...over }) })

  it("reconhece a mesma skill vinda pelo link ou pelo .zip", () => {
    const zip = { kind: "zip", repo: "skills-main" } as const
    expect(match(found(md("a"), zip), [skill()]).state).toBe("igual")
    expect(match(found(md("a"), { ...zip, repo: "outras-main" }), [skill()]).state).toBe("nova")
    expect(match(found(md("a"), { path: "b/SKILL.md" }), [skill()]).state).toBe("nova")
    expect(match(found(md("a")), [skill({ source: undefined })]).state).toBe("nova")
  })
  it("sabe quem mudou: a origem, a pessoa ou as duas", () => {
    expect(standing(skill(), md("a", "Novos"))).toBe("mudou")
    expect(standing(skill({ body: "meu" }), md("a"))).toBe("editada")
    expect(standing(skill({ body: "meu" }), md("a", "Novos"))).toBe("ambas")
  })
  it("ao renovar, mantém o que a pessoa decidiu e o endereço no GitHub", () => {
    const next = md("a", "Novos").replace("Faz a", "Faz a e b")
    const out = renew(skill({ name: "Minha" }), found(next, { kind: "zip", repo: "skills-main", commit: "", files: ["x"] }))
    expect(out).toEqual(skill({ name: "Minha", body: next, description: "Faz a e b", source: source({ commit: "", hash: hashText(next), files: ["x"] }) }))
    expect(renew(skill({ description: "Do meu jeito" }), found(next)).description).toBe("Do meu jeito")
    expect(renew(skill({ source: source({ kind: "zip", repo: "skills-main" }) }), found(next)).source).toMatchObject({ kind: "github", repo: "ana/skills" })
  })
  it("importa sem tocar no resto", () => {
    usePlan.getState().replace({ ...emptyPlan(), skills: [skill(), skill({ id: "2", source: undefined })] })
    usePlan.getState().importSkills([skill({ body: "novo" }), skill({ id: "3" })])
    expect(usePlan.getState().skills.map((s) => [s.id, s.body])).toEqual([["1", "novo"], ["2", md("a")], ["3", md("a")]])
  })
  it("a origem vai na cópia de segurança e é limpa na volta", () => {
    const back = (s: unknown) => fromBackup(toBackup({ ...emptyPlan(), skills: [skill({ source: s as Source })] })).skills[0]
    expect(back(source({ files: ["x.py"] })).source).toEqual(source({ files: ["x.py"] }))
    expect("source" in back(undefined)).toBe(false)
    expect("source" in back({ ...source(), repo: "../x" })).toBe(false)
    expect(back({ ...source(), commit: "javascript:", files: [1, "a"] }).source).toMatchObject({ commit: "", files: ["a"] })
  })
  it("os endereços apontam para a versão importada", () => {
    expect(fileUrl(source({ path: "uma pasta/a/SKILL.md" }), "x#1.py")).toBe(`https://github.com/ana/skills/blob/${SHA}/uma%20pasta/a/x%231.py`)
    expect(fileUrl(source({ path: "SKILL.md", commit: "" }))).toBe("https://github.com/ana/skills/tree/HEAD/")
  })
})

describe("diferença entre versões", () => {
  const show = (a: string, b: string) => diffLines(a, b).map((l) => ({ igual: " ", sai: "-", entra: "+", salto: "…" })[l.kind] + l.text)
  it("mostra só o que mudou, com contexto", () => {
    expect(show("1\n2\n3\n4\n5\n6\n7\n8", "1\n2\n3\n4\nx\n6\n7\n8")).toEqual(["…", " 3", " 4", "-5", "+x", " 6", " 7", "…"])
    expect(show("a\nb", "a\nb\nc")).toEqual([" a", " b", "+c"])
    expect(show("a", "a")).toEqual([])
  })
})
