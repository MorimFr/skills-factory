import { useEffect, useState } from "react"
import { toast } from "sonner"
import { create } from "zustand"
import { useShallow } from "zustand/react/shallow"

import { planOf, usePlan, type Scope } from "./store"
import type { Cadence, Member, Plan, World } from "./types"

export const SECTIONS = ["rotinas", "assistentes", "agentes", "skills"] as const
export type Section = (typeof SECTIONS)[number]
export type Range = "dia" | "semana" | "mes"

export type Editor =
  | { type: "member"; id: string | null; world: World }
  | { type: "skill"; id: string | null }
  | { type: "routine"; id: string | null; preset?: { skillId?: string; memberId?: string | null; cadence?: Cadence } }

/** "all", "w:<mundo>", "f:<pasta>" ou "m:<quem>". */
export type Filter = string

interface UI {
  section: Section
  scope: Record<World, Scope>
  filter: Filter
  range: Range
  date: Date
  editor: Editor | null
  takeaway: { filter: Filter } | null
  command: boolean
  settings: boolean
  importing: boolean
  set: (p: Partial<Omit<UI, "set">>) => void
}

const fromHash = (): Section => {
  const h = location.hash.slice(1) as Section
  return SECTIONS.includes(h) ? h : "rotinas"
}

export const useUI = create<UI>((set) => ({
  section: fromHash(),
  scope: { assistentes: "all", agentes: "all" },
  filter: "all",
  range: "dia",
  date: new Date(),
  editor: null,
  takeaway: null,
  command: false,
  settings: false,
  importing: false,
  set,
}))

export const go = (section: Section) => {
  if (location.hash.slice(1) !== section) location.hash = section
  useUI.setState({ section })
}
addEventListener("hashchange", () => useUI.setState({ section: fromHash() }))

export const edit = (editor: Editor) => useUI.setState({ editor })

/** Plano inteiro. */
export const useWholePlan = (): Plan => usePlan(useShallow(planOf))

export const openFolder = (world: World, scope: Scope) => {
  useUI.setState((s) => ({ scope: { ...s.scope, [world]: scope } }))
  go(world)
}

/** Depois de trocar o plano inteiro, nada pode apontar para pastas que sumiram. */
export const resetView = () => useUI.setState({ scope: { assistentes: "all", agentes: "all" }, filter: "all", editor: null })

/** Pasta em que algo novo deve nascer. */
export const currentFolder = (world: World) => {
  const scope = useUI.getState().scope[world]
  return scope === "all" || scope === "none" ? null : scope
}

export const matches = (filter: Filter, m: Member | undefined) => {
  if (filter === "all") return true
  if (!m) return false
  const id = filter.slice(2)
  return filter[0] === "w" ? m.world === id : filter[0] === "f" ? m.folderId === id : m.id === id
}

export function filterLabel(filter: Filter, plan: Plan) {
  const id = filter.slice(2)
  if (filter === "all") return "Todos"
  if (filter[0] === "w") return id === "agentes" ? "Agentes" : "Assistentes"
  return (filter[0] === "f" ? plan.folders : plan.members).find((x) => x.id === id)?.name ?? "Todos"
}

let release: (() => void) | null = null

/** Executa a mudança e oferece desfazer, enquanto nada mais tiver mudado depois dela. */
export function withUndo(message: string, change: () => void, description?: string) {
  release?.()
  const before = planOf(usePlan.getState())
  change()
  const id = toast(message, {
    description,
    duration: 7000,
    action: { label: "Desfazer", onClick: () => { release?.(); usePlan.getState().replace(before) } },
  })
  const stop = usePlan.subscribe(() => release?.())
  release = () => {
    stop()
    toast.dismiss(id)
    release = null
  }
}

/** Relógio que anda de minuto em minuto. */
export function useNow() {
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 20_000)
    return () => clearInterval(t)
  }, [])
  return now
}

/** Verdadeiro quando o valor mudou desde que o painel abriu. */
export function useDirty(value: unknown) {
  const now = JSON.stringify(value)
  const [initial] = useState(now)
  return now !== initial
}

export const reducedMotion = () => matchMedia("(prefers-reduced-motion: reduce)").matches
