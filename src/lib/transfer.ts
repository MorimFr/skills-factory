import { describeRoutine } from "./schedule"
import { EFFORTS, LINK_KINDS, SKILL_STATUS_LABEL, STATUS_LABEL, type Member, type Plan, type Routine, type Skill } from "./types"

export const count = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`

/** Tudo o que aciona a skill, em frases. */
export const triggerLines = (skill: Skill, routines: Routine[]) => [
  ...(skill.triggers.includes("horario") ? routines.filter((r) => r.skillId === skill.id && !r.paused).map(describeRoutine) : []),
  ...(skill.triggers.includes("pedido") ? [skill.onRequest.trim() ? `Quando eu pedir “${skill.onRequest.trim()}”` : "Quando eu pedir"] : []),
  ...(skill.triggers.includes("evento") ? [skill.onEvent.trim() ? `Quando acontecer: ${skill.onEvent.trim()}` : "Quando algo acontecer"] : []),
]

export const linkNote = (l: { what: string; when: string }) => [l.what.trim(), l.when.trim()].filter(Boolean).join(". ")

/** Ficha em Markdown, pronta para levar à plataforma escolhida. */
export function memberSheet(m: Member, plan: Plan, level = 1): string {
  const h = "#".repeat(level)
  const skills = plan.skills.filter((s) => s.memberIds.includes(m.id))
  const name = (id: string) => plan.members.find((x) => x.id === id)?.name ?? "?"
  const links = plan.links.flatMap((l) => {
    const note = linkNote(l)
    if (l.from === m.id) return [`- ${LINK_KINDS[l.kind].label} ${name(l.to)}${note ? `: ${note}` : ""}`]
    if (l.to === m.id) return [`- ${LINK_KINDS[l.kind].reverse} ${name(l.from)}${note ? `: ${note}` : ""}`]
    return []
  })
  return [
    `${h} ${m.name}`, "",
    `- Tipo: ${m.world === "agentes" ? "agente" : "assistente pessoal"}`,
    ...(m.role.trim() ? [`- ${m.world === "agentes" ? "Função" : "Ajuda com"}: ${m.role.trim()}`] : []),
    ...(m.platform.trim() ? [`- Plataforma: ${m.platform.trim()}`] : []),
    ...(m.world === "agentes" && m.model.trim() ? [`- Modelo: ${m.model.trim()}`] : []),
    ...(m.world === "agentes" && m.effort ? [`- Nível de esforço: ${EFFORTS[m.effort].toLowerCase()} (${m.effort})`] : []),
    `- Estado: ${STATUS_LABEL[m.status]}`, "",
    ...(m.mission.trim() ? [`${h}# ${m.world === "agentes" ? "Missão" : "Jeito de agir"}`, "", m.mission.trim(), ""] : []),
    ...(links.length ? [`${h}# Comunicação`, "", ...links, ""] : []),
    `${h}# Skills`, "",
    ...(skills.length
      ? skills.flatMap((s) => {
          const when = triggerLines(s, plan.routines.filter((r) => r.memberId === m.id))
          return [`${h}## ${s.name} (${SKILL_STATUS_LABEL[s.status].toLowerCase()})`, "", s.description.trim() || "Sem descrição ainda.", "", ...(when.length ? when.map((w) => `- ${w}`) : ["- Acionamento ainda não definido"]), ""]
        })
      : ["Nenhuma skill ainda.", ""]),
  ].join("\n")
}

export function planSheet(title: string, members: Member[], plan: Plan): string {
  const loose = plan.skills.filter((s) => !s.memberIds.length)
  return [
    `# ${title}`, "",
    ...members.map((m) => memberSheet(m, plan, 2)),
    ...(loose.length ? ["## Skills ainda sem ninguém", "", ...loose.map((s) => `- ${s.name}: ${s.description}`), ""] : []),
  ].join("\n")
}
