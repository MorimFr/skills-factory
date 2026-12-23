import { create } from "zustand"
import { createJSONStorage, persist, type StateStorage } from "zustand/middleware"

import { readPlan } from "./backup"
import { treeLayout } from "./layout"
import { emptyPlan, type Folder, type Link, type Member, type Plan, type Profile, type Routine, type Skill } from "./types"

export const uid = () => globalThis.crypto?.randomUUID?.().slice(0, 8) ?? Math.random().toString(36).slice(2, 10)

/** O navegador pode negar o armazenamento (aba privada, página incorporada). */
const memory = new Map<string, string>()
const attempt = <T,>(f: () => T): T | null => {
  try {
    return f()
  } catch {
    return null
  }
}
export const STORAGE_KEY = "skills-factory"

/** Falso quando o navegador não guarda nada: o plano some ao fechar a página. */
export const storageWorks =
  attempt(() => {
    localStorage.setItem(`${STORAGE_KEY}:teste`, "1")
    localStorage.removeItem(`${STORAGE_KEY}:teste`)
    return true
  }) ?? false

export const safeStorage: StateStorage = {
  getItem: (k) => attempt(() => localStorage.getItem(k)) ?? memory.get(k) ?? null,
  setItem: (k, v) => {
    memory.set(k, v)
    attempt(() => localStorage.setItem(k, v))
  },
  removeItem: (k) => {
    memory.delete(k)
    attempt(() => localStorage.removeItem(k))
  },
}

/** Falso quando o plano passou do espaço do navegador e a última gravação não entrou. */
export const planStored = () => !storageWorks || attempt(() => localStorage.getItem(STORAGE_KEY)) === memory.get(STORAGE_KEY)

interface Actions {
  saveFolder: (f: Folder) => void
  removeFolder: (id: string) => void
  duplicateFolder: (id: string) => string
  saveMember: (m: Member, skillIds: string[]) => void
  moveMember: (id: string, x: number, y: number) => void
  arrange: () => void
  removeMember: (id: string) => void
  saveLink: (l: Link) => void
  removeLink: (id: string) => void
  saveSkill: (s: Skill) => void
  /** Põe na biblioteca as novas e troca as que já estavam lá. */
  importSkills: (list: Skill[]) => void
  assign: (skillId: string, memberId: string) => void
  removeSkill: (id: string) => void
  saveRoutine: (r: Routine) => void
  removeRoutine: (id: string) => void
  saveProfile: (p: Profile) => void
  replace: (p: Plan) => void
}

export type PlanStore = Plan & Actions

export const planOf = ({ folders, members, links, skills, routines, profile }: Plan): Plan => ({ folders, members, links, skills, routines, profile })

const upsert = <T extends { id: string }>(list: T[], item: T) =>
  list.some((x) => x.id === item.id) ? list.map((x) => (x.id === item.id ? item : x)) : [...list, item]

/** Nenhuma rotina fica apontando para quem deixou de executar a skill. */
const releaseRoutines = (routines: Routine[], skills: Skill[]) =>
  routines.map((r) => (r.memberId && !skills.find((s) => s.id === r.skillId)?.memberIds.includes(r.memberId) ? { ...r, memberId: null } : r))

export const usePlan = create<PlanStore>()(
  persist<PlanStore, [], [], Plan>(
    (set, get) => ({
      ...emptyPlan(),

      saveFolder: (f) => set((s) => ({ folders: upsert(s.folders, f) })),
      removeFolder: (id) =>
        set((s) => ({ folders: s.folders.filter((f) => f.id !== id), members: s.members.map((m) => (m.folderId === id ? { ...m, folderId: null } : m)) })),
      duplicateFolder: (id) => {
        const s = get()
        const original = s.folders.find((f) => f.id === id)!
        const copy: Folder = { ...original, id: uid(), name: `${original.name} (cópia)` }
        const ids = new Map(s.members.filter((m) => m.folderId === id).map((m) => [m.id, uid()]))
        const members = [...s.members, ...s.members.filter((m) => ids.has(m.id)).map((m) => ({ ...m, id: ids.get(m.id)!, folderId: copy.id }))]
        const links = [...s.links, ...s.links.filter((l) => ids.has(l.from) && ids.has(l.to)).map((l) => ({ ...l, id: uid(), from: ids.get(l.from)!, to: ids.get(l.to)! }))]
        const folders = [...s.folders, copy]
        set({
          folders, links,
          members: treeLayout(members, folders, links),
          // A biblioteca é uma só: as cópias passam a usar as mesmas skills.
          skills: s.skills.map((k) => ({ ...k, memberIds: [...k.memberIds, ...k.memberIds.flatMap((m) => ids.get(m) ?? [])] })),
          routines: [...s.routines, ...s.routines.filter((r) => r.memberId && ids.has(r.memberId)).map((r) => ({ ...r, id: uid(), memberId: ids.get(r.memberId!)! }))],
        })
        return copy.id
      },

      saveMember: (m, skillIds) =>
        set((s) => {
          const skills = s.skills.map((k) => {
            const has = k.memberIds.includes(m.id)
            const wants = skillIds.includes(k.id)
            return has === wants ? k : { ...k, memberIds: wants ? [...k.memberIds, m.id] : k.memberIds.filter((x) => x !== m.id) }
          })
          return { members: upsert(s.members, m), skills, routines: releaseRoutines(s.routines, skills) }
        }),
      moveMember: (id, x, y) => set((s) => ({ members: s.members.map((m) => (m.id === id ? { ...m, x, y } : m)) })),
      arrange: () => set((s) => ({ members: treeLayout(s.members, s.folders, s.links) })),
      removeMember: (id) =>
        set((s) => ({
          members: s.members.filter((m) => m.id !== id),
          links: s.links.filter((l) => l.from !== id && l.to !== id),
          skills: s.skills.map((k) => ({ ...k, memberIds: k.memberIds.filter((x) => x !== id) })),
          routines: s.routines.map((r) => (r.memberId === id ? { ...r, memberId: null } : r)),
        })),

      // Cada agente responde a um só: uma nova chefia substitui a anterior.
      saveLink: (l) => set((s) => ({ links: upsert(l.kind === "responde" ? s.links.filter((x) => x.id === l.id || x.kind !== "responde" || x.from !== l.from) : s.links, l) })),
      removeLink: (id) => set((s) => ({ links: s.links.filter((l) => l.id !== id) })),

      saveSkill: (k) =>
        set((s) => {
          const skills = upsert(s.skills, k)
          // Desligar o acionamento por horário pausa as rotinas da skill, e ligar de novo as retoma.
          const on = k.triggers.includes("horario")
          const flipped = on !== (s.skills.find((x) => x.id === k.id)?.triggers.includes("horario") ?? on)
          const routines = flipped ? s.routines.map((r) => (r.skillId === k.id ? { ...r, paused: !on } : r)) : s.routines
          return { skills, routines: releaseRoutines(routines, skills) }
        }),
      importSkills: (list) => set((s) => ({ skills: list.reduce(upsert, s.skills) })),
      assign: (skillId, memberId) =>
        set((s) => ({
          skills: s.skills.map((k) => (k.id === skillId && !k.memberIds.includes(memberId) ? { ...k, memberIds: [...k.memberIds, memberId] } : k)),
          routines: s.routines.map((r) => (r.skillId === skillId && !r.memberId ? { ...r, memberId } : r)),
        })),
      removeSkill: (id) => set((s) => ({ skills: s.skills.filter((k) => k.id !== id), routines: s.routines.filter((r) => r.skillId !== id) })),

      saveRoutine: (r) =>
        set((s) => ({
          routines: upsert(s.routines, { ...r, times: [...new Set(r.times)].sort() }),
          skills: s.skills.map((k) => {
            if (k.id !== r.skillId) return k
            return {
              ...k,
              triggers: k.triggers.includes("horario") ? k.triggers : ["horario", ...k.triggers],
              memberIds: r.memberId && !k.memberIds.includes(r.memberId) ? [...k.memberIds, r.memberId] : k.memberIds,
            }
          }),
        })),
      removeRoutine: (id) => set((s) => ({ routines: s.routines.filter((r) => r.id !== id) })),
      saveProfile: (profile) => set({ profile }),
      replace: (p) => set(planOf(p)),
    }),
    {
      name: STORAGE_KEY, version: 1, storage: createJSONStorage<Plan>(() => safeStorage), partialize: planOf,
      // O que está guardado passa pela mesma limpeza de uma cópia de segurança.
      merge: (saved, current) => (saved ? { ...current, ...readPlan(saved as Record<string, unknown>) } : current),
    }
  )
)

/** Aplica uma mudança que veio de outra aba ou do servidor, e não da pessoa nesta tela. */
export function outside(change: () => void) {
  outside.active = true
  try {
    change()
  } finally {
    outside.active = false
  }
}
outside.active = false

// Duas abas abertas mostram sempre o mesmo plano.
if (typeof window !== "undefined") addEventListener("storage", (e) => e.key === STORAGE_KEY && outside(() => void usePlan.persist.rehydrate()))

export type Scope = "all" | "none" | (string & {})

export const inScope = (m: Member, world: Member["world"], scope: Scope) =>
  m.world === world && (scope === "all" || m.folderId === (scope === "none" ? null : scope))
