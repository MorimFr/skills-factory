import type { Link } from "./types"

export const leadOf = (links: Link[], id: string) => links.find((l) => l.kind === "responde" && l.from === id)?.to ?? null

/** Motivo para recusar a ligação, ou nulo quando ela vale. */
export function linkProblem(links: Link[], l: Link): string | null {
  if (l.from === l.to) return "Escolha outro agente"
  if (links.some((x) => x.id !== l.id && x.from === l.from && x.to === l.to && x.kind === l.kind)) return "Esta ligação já existe"
  if (l.kind !== "responde") return null
  const others = links.filter((x) => x.id !== l.id)
  for (let cur: string | null = l.to, i = 0; cur && i < 100; i++) {
    if (cur === l.from) return "Os dois responderiam um ao outro. Desfaça a ligação contrária antes"
    cur = leadOf(others, cur)
  }
  return null
}
