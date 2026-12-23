import { beforeEach, describe, expect, it } from "vitest"

import { fromBackup, toBackup } from "./backup"
import { examplePlan } from "./example"
import { NODE_H, NODE_W, freeSpot, onBoard, routeLinks, toStored, treeLayout } from "./layout"
import { leadOf, linkProblem } from "./links"
import { effortsFor, keepEffort, MODELS, shortModel } from "./models"
import { conflictsOn, describeRoutine, monthGrid, nextRun, occurrencesOn, occursOn, weekOf } from "./schedule"
import { inScope, planOf, usePlan } from "./store"
import { memberSheet, planSheet } from "./transfer"
import { emptyPlan, type Link, type Routine } from "./types"

const routine = (over: Partial<Routine> = {}): Routine => ({
  id: "r", skillId: "s1", memberId: "bento", cadence: { kind: "daily" }, times: ["08:00"], minutes: 30, note: "", paused: false, ...over,
})
const link = (from: string, kind: Link["kind"], to: string, id = `${from}-${kind}-${to}`): Link => ({ id, from, to, kind, what: "", when: "" })

describe("agenda", () => {
  it("joga dias mensais inexistentes para o último dia do mês", () => {
    const c = { kind: "monthly" as const, days: [31] }
    expect(occursOn(c, new Date(2026, 1, 28))).toBe(true)
    expect(occursOn(c, new Date(2026, 1, 27))).toBe(false)
    expect(occursOn(c, new Date(2026, 0, 31))).toBe(true)
  })
  it("não repete a rotina quando dois dias caem no mesmo último dia", () => {
    expect(occurrencesOn([routine({ cadence: { kind: "monthly", days: [30, 31] } })], new Date(2026, 1, 28))).toHaveLength(1)
  })
  it("semana começa na segunda e o mês vem em semanas completas", () => {
    expect(weekOf(new Date(2026, 11, 27))[0].getDate()).toBe(21)
    const grid = monthGrid(new Date(2026, 11, 22))
    expect(grid.length % 7).toBe(0)
    expect(grid[0].getDay()).toBe(1)
    expect(grid.some((d) => d.getMonth() === 11 && d.getDate() === 31)).toBe(true)
  })
  it("acha a próxima execução, inclusive no dia seguinte", () => {
    const r = routine({ times: ["08:00", "15:00"] })
    expect(nextRun(r, new Date(2026, 11, 22, 9))!.getHours()).toBe(15)
    expect(nextRun(r, new Date(2026, 11, 22, 16))!.getDate()).toBe(23)
    expect(nextRun({ ...r, paused: true }, new Date())).toBeNull()
  })
  it("descreve em português", () => {
    expect(describeRoutine(routine({ cadence: { kind: "weekly", days: [5, 1, 3, 2, 4] } }))).toBe("Dias úteis, 08:00")
    expect(describeRoutine(routine({ cadence: { kind: "weekly", days: [0] } }))).toBe("Todo domingo, 08:00")
    expect(describeRoutine(routine({ cadence: { kind: "weekly", days: [2, 4] }, times: ["15:00", "09:00"] }))).toBe("Ter e qui, 09:00 e 15:00")
    expect(describeRoutine(routine({ cadence: { kind: "monthly", days: [15, 1] } }))).toBe("Dias 1 e 15 do mês, 08:00")
  })
  it("só acusa conflito de quem executa duas coisas ao mesmo tempo", () => {
    const d = new Date(2026, 11, 22)
    expect(conflictsOn([routine(), routine({ id: "b", times: ["08:15"] })], d)).toHaveLength(1)
    expect(conflictsOn([routine(), routine({ id: "b", times: ["08:30"] })], d)).toHaveLength(0)
    expect(conflictsOn([routine(), routine({ id: "b", memberId: "lia" })], d)).toHaveLength(0)
  })
})

describe("plano", () => {
  beforeEach(() => usePlan.getState().replace(examplePlan()))
  const s = () => usePlan.getState()
  const skill = (id: string) => s().skills.find((k) => k.id === id)!

  it("apagar um agente solta skills, rotinas e ligações", () => {
    s().removeMember("lia")
    expect(skill("s11").memberIds).toEqual([])
    expect(s().routines.find((r) => r.id === "r9")!.memberId).toBeNull()
    expect(s().links.some((l) => l.from === "lia" || l.to === "lia")).toBe(false)
  })
  it("rotina nova dá a skill a quem executa e liga o acionamento por horário", () => {
    s().saveRoutine(routine({ id: "n", skillId: "s17", memberId: "bento" }))
    expect(skill("s17")).toMatchObject({ memberIds: ["bento"], triggers: ["horario"] })
    s().saveSkill({ ...skill("s17"), memberIds: [] })
    expect(s().routines.find((r) => r.id === "n")!.memberId).toBeNull()
  })
  it("desligar o horário pausa as rotinas da skill e ligar retoma", () => {
    const paused = () => s().routines.find((r) => r.id === "r1")!.paused
    s().saveSkill({ ...skill("s1"), triggers: ["pedido"] })
    expect(paused()).toBe(true)
    s().saveSkill({ ...skill("s1"), triggers: ["horario", "pedido"] })
    expect(paused()).toBe(false)
  })
  it("cada agente responde a um só", () => {
    s().saveLink(link("tomas", "responde", "lia", "novo"))
    expect(leadOf(s().links, "tomas")).toBe("lia")
    expect(s().links.filter((l) => l.from === "tomas" && l.kind === "responde")).toHaveLength(1)
  })
  it("duplica a pasta sem ligar a cópia ao original, usando a mesma biblioteca", () => {
    const before = s().skills.length
    const id = s().duplicateFolder("conteudo")
    const copy = s().members.filter((m) => m.folderId === id)
    const ids = new Set(copy.map((m) => m.id))
    expect(copy).toHaveLength(4)
    expect(s().skills).toHaveLength(before)
    const links = s().links.filter((l) => ids.has(l.from) || ids.has(l.to))
    expect(links).toHaveLength(6)
    expect(links.every((l) => ids.has(l.from) && ids.has(l.to))).toBe(true)
    expect(copy.find((m) => m.name === "Vera")).toMatchObject({ model: "Claude Opus 5.6", effort: "high" })
  })
  it("apagar a pasta mantém quem estava nela", () => {
    s().removeFolder("conteudo")
    expect(s().members).toHaveLength(8)
    expect(s().members.filter((m) => inScope(m, "agentes", "none"))).toHaveLength(4)
    expect(s().members.filter((m) => inScope(m, "assistentes", "none"))).toHaveLength(0)
  })
})

describe("ligações", () => {
  it("recusa ciclo de hierarquia, repetição e ligação consigo", () => {
    const links = [link("a", "responde", "b"), link("b", "responde", "c")]
    expect(linkProblem(links, link("c", "responde", "a"))).toMatch(/um ao outro/)
    expect(linkProblem(links, link("a", "responde", "b", "outra"))).toMatch(/já existe/)
    expect(linkProblem(links, link("a", "entrega", "a"))).toMatch(/outro agente/)
    expect(linkProblem(links, link("c", "entrega", "a"))).toBeNull()
  })
  it("organiza sem sobrepor cartões e acha lugar para um novo", () => {
    const { members, folders, links } = examplePlan()
    const agents = treeLayout(members, folders, links).filter((m) => m.world === "agentes")
    const all = [...agents, { ...freeSpot(members, "conteudo"), id: "novo" }].map((a) => ({ id: a.id, ...onBoard(a) }))
    for (const a of all) for (const b of all) if (a.id < b.id) expect(Math.abs(a.x - b.x) >= NODE_W || Math.abs(a.y - b.y) >= NODE_H).toBe(true)
  })
  it("guardar e mostrar uma posição não desloca o cartão", () => {
    for (const a of examplePlan().members) expect(toStored(onBoard(a))).toEqual({ x: Math.round(a.x / 8) * 8, y: Math.round(a.y / 8) * 8 })
  })
  it("traça só as ligações visíveis", () => {
    const { members, links } = examplePlan()
    expect(routeLinks(members, links, [])).toHaveLength(7)
    expect(routeLinks(members, links, ["responde"])).toHaveLength(4)
  })
})

describe("modelos", () => {
  it("oferece os níveis que o modelo aceita, e a escala comum para os demais", () => {
    expect(effortsFor("gemini 3.1 pro")).toEqual(["low", "medium", "high"])
    expect(effortsFor("Modelo da casa")).toEqual(["low", "medium", "high", "xhigh", "max"])
  })
  it("solta o nível que o novo modelo não aceita", () => {
    expect(keepEffort("Gemini 3.1 Pro", "max")).toBe("")
    expect(keepEffort("Claude Opus 5.6", "max")).toBe("max")
  })
  it("encurta o nome só no cartão", () => {
    expect(shortModel("Claude Opus 5.6")).toBe("Opus 5.6")
    expect(shortModel("Claude")).toBe("Claude")
    expect(new Set(MODELS.flatMap((g) => g.models.map((m) => m.name))).size).toBe(MODELS.flatMap((g) => g.models).length)
  })
})

describe("levar e trazer", () => {
  it("a cópia de segurança vai e volta igual", () => {
    expect(fromBackup(toBackup(examplePlan()))).toEqual(examplePlan())
    expect(fromBackup(toBackup(emptyPlan()))).toEqual(emptyPlan())
  })
  it("recusa arquivo estranho", () => {
    expect(() => fromBackup("oi")).toThrow(/JSON/)
    expect(() => fromBackup("{}")).toThrow(/cópia/)
    expect(() => fromBackup("null")).toThrow(/cópia/)
  })
  it("solta referências quebradas e valores desconhecidos", () => {
    const p = examplePlan()
    p.skills[0].memberIds.push("fantasma")
    p.routines.push(routine({ id: "x", skillId: "nada" }))
    p.links.push(link("vera", "responde", "tomas"), link("bento", "entrega", "vera"), link("vera", "manda" as never, "lia"))
    p.members[2].effort = "turbo" as never
    p.members[0].folderId = "conteudo"
    const out = fromBackup(toBackup(p))
    expect(out.skills[0].memberIds).toEqual(["bento"])
    expect(out.routines).toHaveLength(13)
    expect(out.links).toHaveLength(7)
    expect(out.members[2].effort).toBe("")
    expect(out.members[0].folderId).toBeNull()
  })
  it("a ficha traz modelo, esforço, comunicação e acionamento", () => {
    const plan = examplePlan()
    const md = memberSheet(plan.members.find((m) => m.id === "tomas")!, plan)
    expect(md).toContain("- Modelo: Gemini 3.5 Flash")
    expect(md).toContain("- Nível de esforço: médio (medium)")
    expect(md).toContain("- Entrega para Lia: Resumo em texto, com fontes. Ao terminar cada pesquisa")
    expect(md).toContain("- É consultado por Lia")
    expect(md).toContain("- Seg, ter e qui, 08:30")
    expect(planSheet("Tudo", plan.members, plan)).toContain("## Skills ainda sem ninguém")
    expect(planOf(plan)).toEqual(plan)
  })
})
