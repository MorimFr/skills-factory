import { leadOf, linkProblem } from "./links"
import { isTime } from "./schedule"
import { MAX_FILES, REPO } from "./skill-md"
import { EFFORTS, LINK_KINDS, TRIGGERS, emptyPlan, type Effort, type Link, type LinkKind, type Member, type Plan, type Routine, type Skill, type Source, type Status, type Trigger, type World } from "./types"

export const toBackup = (plan: Plan) => JSON.stringify({ app: "skills-factory", version: 1, plan }, null, 2)

type Raw = Record<string, unknown>
const str = (v: unknown, fallback = "") => (typeof v === "string" ? v : fallback)
const num = (v: unknown, fallback: number) => (typeof v === "number" && Number.isFinite(v) ? v : fallback)
const has = <T extends object>(o: T, v: unknown): v is keyof T => typeof v === "string" && Object.hasOwn(o, v)
/** Só itens com id próprio; repetidos ficam de fora. */
const arr = (v: unknown): Raw[] => {
  const seen = new Set<string>()
  return Array.isArray(v) ? v.filter((x): x is Raw => !!x && typeof x === "object" && typeof x.id === "string" && !seen.has(x.id) && !!seen.add(x.id)) : []
}
const ints = (v: unknown, min: number, max: number) =>
  Array.isArray(v) ? [...new Set(v.filter((n): n is number => Number.isInteger(n) && n >= min && n <= max))] : []
const status = (v: unknown): Status => (v === "planejado" || v === "em-uso" ? v : "ideia")
const world = (v: unknown): World => (v === "assistentes" ? "assistentes" : "agentes")

/** Vazio quando não há origem, para a skill escrita à mão ficar sem o campo. */
const source = (v: unknown): { source?: Source } => {
  const s = (v ?? {}) as Raw
  const kind = s.kind === "github" || s.kind === "zip" ? s.kind : null
  if (!kind || !str(s.path) || !(kind === "github" ? REPO.test(str(s.repo)) : str(s.repo))) return {}
  const files = Array.isArray(s.files) ? s.files.filter((f): f is string => typeof f === "string").slice(0, MAX_FILES) : []
  return { source: { kind, repo: str(s.repo), ref: str(s.ref), path: str(s.path), commit: /^[0-9a-f]{40}$/.test(str(s.commit)) ? str(s.commit) : "", hash: str(s.hash), files } }
}

/** Monta um plano sem confiar na origem: referências quebradas são soltas e campos estranhos, ignorados. */
export function readPlan(src: Raw): Plan {
  const base = emptyPlan()
  const folders = arr(src.folders).map((f) => ({ id: str(f.id), name: str(f.name, "Pasta"), world: world(f.world) }))
  const members = arr(src.members).map((m): Member => {
    const w = world(m.world)
    return {
      id: str(m.id), world: w, name: str(m.name, "Sem nome"), role: str(m.role), mission: str(m.mission), platform: str(m.platform),
      model: str(m.model), effort: has(EFFORTS, m.effort) ? (m.effort as Effort) : "", status: status(m.status),
      folderId: folders.find((f) => f.id === m.folderId && f.world === w)?.id ?? null,
      color: Math.abs(Math.trunc(num(m.color, 0))), x: num(m.x, 0), y: num(m.y, 0),
    }
  })
  const known = (v: unknown) => members.find((m) => m.id === v)?.id ?? null

  const links: Link[] = []
  for (const l of arr(src.links)) {
    const from = members.find((m) => m.id === l.from), to = members.find((m) => m.id === l.to)
    if (!from || !to || from.world !== "agentes" || to.world !== "agentes" || !has(LINK_KINDS, l.kind)) continue
    const link: Link = { id: str(l.id), from: from.id, to: to.id, kind: l.kind as LinkKind, what: str(l.what), when: str(l.when) }
    if (!linkProblem(links, link) && !(link.kind === "responde" && leadOf(links, link.from))) links.push(link)
  }

  const skills = arr(src.skills).map((s): Skill => ({
    ...source(s.source),
    id: str(s.id), name: str(s.name, "Skill"), description: str(s.description), body: str(s.body),
    triggers: Array.isArray(s.triggers) ? [...new Set(s.triggers.filter((t): t is Trigger => has(TRIGGERS, t)))] : [],
    onRequest: str(s.onRequest), onEvent: str(s.onEvent), status: status(s.status),
    memberIds: Array.isArray(s.memberIds) ? [...new Set(s.memberIds.map(known).filter((x) => x !== null))] : [],
  }))
  const routines = arr(src.routines).flatMap((r): Routine[] => {
    const c = r.cadence as { kind?: string; days?: unknown } | undefined
    const days = ints(c?.days, c?.kind === "monthly" ? 1 : 0, c?.kind === "monthly" ? 31 : 6)
    const cadence =
      c?.kind === "daily" ? ({ kind: "daily" } as const)
      : (c?.kind === "weekly" || c?.kind === "monthly") && days.length ? ({ kind: c.kind, days } as Routine["cadence"])
      : null
    const times = Array.isArray(r.times) ? [...new Set(r.times.filter((t): t is string => typeof t === "string" && isTime(t)))].sort() : []
    const skill = skills.find((s) => s.id === r.skillId)
    if (!cadence || !times.length || !skill) return []
    if (r.paused !== true && !skill.triggers.includes("horario")) skill.triggers.unshift("horario")
    const memberId = known(r.memberId)
    if (memberId && !skill.memberIds.includes(memberId)) skill.memberIds.push(memberId)
    return [{ id: str(r.id), skillId: skill.id, memberId, cadence, times, minutes: Math.min(720, Math.max(1, num(r.minutes, 15))), note: str(r.note), paused: r.paused === true }]
  })
  const p = (src.profile ?? {}) as Raw
  return {
    folders, members, links, skills, routines,
    profile: { start: isTime(str(p.start)) ? str(p.start) : base.profile.start, end: isTime(str(p.end)) ? str(p.end) : base.profile.end },
  }
}

export function fromBackup(text: string): Plan {
  let raw: { app?: unknown; plan?: unknown } | null
  try {
    raw = JSON.parse(text)
  } catch {
    throw new Error("O arquivo não é um JSON válido")
  }
  if (!raw || raw.app !== "skills-factory" || !raw.plan || typeof raw.plan !== "object") throw new Error("Este arquivo não é uma cópia do Skills Factory")
  return readPlan(raw.plan as Raw)
}
