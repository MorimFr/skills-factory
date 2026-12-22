import { create } from "zustand"

import { readPlan } from "./backup"
import { outside, planOf, safeStorage, STORAGE_KEY, uid, usePlan } from "./store"
import { emptyPlan, type Plan } from "./types"
import { resetView, useUI, withUndo } from "./ui"

/** Verdadeiro na versão servida pelo container, em que o plano mora no servidor. */
export const hosted = import.meta.env.MODE === "server"

interface Sync {
  /** "abrindo" até a primeira resposta do servidor. */
  phase: "abrindo" | "pronto"
  offline: boolean
  /** Motivo dado pelo servidor quando ele recusa gravar. */
  problem: string | null
  /** Plano do servidor, quando ele e este aparelho mudaram ao mesmo tempo. */
  conflict: { revision: string | null; plan: Plan } | null
}
export const useSync = create<Sync>(() => ({ phase: hosted ? "abrindo" : "pronto", offline: false, problem: null, conflict: null }))

/** Fica no navegador, junto do plano, para uma mudança sem conexão sobreviver ao fechar a página. */
interface Mark {
  revision: string | null
  dirty: boolean
  /** Revisão do último envio: se a resposta se perdeu, é assim que se reconhece a própria gravação. */
  sent?: string
}
const MARK_KEY = `${STORAGE_KEY}:servidor`
/** Compara depois da mesma limpeza, para a ordem dos campos não contar como diferença. */
const text = (p: Plan) => JSON.stringify(readPlan({ ...p }))
const same = (a: Plan, b: Plan) => text(a) === text(b)
const isBlank = (p: Plan) => same(p, emptyPlan())
const local = () => planOf(usePlan.getState())
const mark = (): Mark => {
  try {
    const m = JSON.parse(safeStorage.getItem(MARK_KEY) as string) as Mark | null
    if (m) return m
  } catch {
    // Marca ilegível: trata como se nunca tivesse conversado com o servidor.
  }
  return { revision: null, dirty: !isBlank(local()) }
}
const setMark = (m: Mark) => void safeStorage.setItem(MARK_KEY, JSON.stringify(m))

/** Troca o plano pelo que veio do servidor, sem contar como mudança deste aparelho. */
function adopt(revision: string | null, plan: Plan) {
  if (!same(plan, local())) {
    outside(() => usePlan.getState().replace(plan))
    const { scope, filter } = useUI.getState()
    const ids = new Set([...plan.folders, ...plan.members].map((x) => x.id))
    const gone = (s: string) => s !== "all" && s !== "none" && !ids.has(s)
    if (gone(scope.agentes) || gone(scope.assistentes) || (/^[fm]:/.test(filter) && gone(filter.slice(2)))) resetView()
  }
  setMark({ revision, dirty: false })
}

const call = (path: string, method = "GET", body?: string, keepalive = false) =>
  fetch(`api/${path}`, { method, body, keepalive, headers: body ? { "Content-Type": "application/json" } : undefined, signal: AbortSignal.timeout(20_000) })

let timer: ReturnType<typeof setTimeout> | undefined
let busy = false
let again = false

/** Envia o que mudou aqui ou, se nada mudou, busca o que mudou nos outros aparelhos. */
export async function sync(leaving = false) {
  clearTimeout(timer)
  if (busy) {
    again = true
    return
  }
  if (leaving && !mark().dirty) return
  // Com uma ficha aberta ou um conflito na tela, o plano não troca por baixo.
  if (useSync.getState().conflict || (!mark().dirty && useUI.getState().editor && useSync.getState().phase === "pronto")) return
  busy = true
  again = false
  try {
    const { revision, dirty, sent: last } = mark()
    const plan = local()
    const next = `${uid()}-${uid()}`
    const body = dirty ? JSON.stringify({ base: revision, next, plan }) : undefined
    if (dirty) setMark({ revision, dirty, sent: next })
    // O navegador só termina um envio ao fechar a página se ele tiver menos de 64 KB.
    const res = await call("plan", dirty ? "PUT" : "GET", body, leaving && !!body && new Blob([body]).size < 60_000)
    const data = (await res.json()) as { revision: string | null; plan?: Record<string, unknown> | null; error?: string }
    if ((res.ok || res.status === 409) && data.revision === null && !isBlank(local())) {
      // "Apagar tudo" grava um plano vazio. Sem revisão, a pasta do servidor é nova
      // ou se perdeu, e o plano deste aparelho a preenche.
      setMark({ revision: null, dirty: true })
      again = true
    } else if (res.status === 409) {
      const theirs = data.plan ? readPlan(data.plan) : emptyPlan()
      if (same(theirs, local())) adopt(data.revision, theirs)
      else if (last && data.revision === last) {
        // A gravação anterior era daqui e só a resposta se perdeu.
        setMark({ revision: last, dirty: true })
        again = true
      } else useSync.setState({ conflict: { revision: data.revision, plan: theirs } })
    } else if (!res.ok) {
      return useSync.setState({ phase: "pronto", offline: false, problem: data.error ?? "O servidor falhou ao atender" })
    } else if (dirty) {
      const changed = !same(plan, local())
      setMark({ revision: data.revision, dirty: changed })
      again ||= changed
    } else if (mark().dirty) {
      // Mudou aqui enquanto a resposta vinha: o próximo envio resolve.
      again = true
    } else if (data.revision !== revision) {
      adopt(data.revision, data.plan ? readPlan(data.plan) : emptyPlan())
    }
    useSync.setState({ phase: "pronto", offline: false, problem: null })
  } catch {
    // Sem conexão: a mudança continua marcada aqui e vai na próxima tentativa.
    useSync.setState({ phase: "pronto", offline: true })
  } finally {
    busy = false
    if (again) timer = setTimeout(sync, 300)
  }
}

export function solveConflict(keep: "este" | "outro") {
  const { conflict } = useSync.getState()
  if (!conflict) return
  useSync.setState({ conflict: null })
  if (keep === "este") {
    setMark({ revision: conflict.revision, dirty: true })
    void sync()
  } else withUndo("Plano do outro aparelho aberto", () => adopt(conflict.revision, conflict.plan))
}

export function startSync() {
  usePlan.subscribe(() => {
    if (outside.active || useSync.getState().phase !== "pronto") return
    setMark({ ...mark(), dirty: true })
    clearTimeout(timer)
    timer = setTimeout(sync, 600)
  })
  document.addEventListener("visibilitychange", () => void sync(document.hidden))
  addEventListener("online", () => void sync())
  setInterval(() => {
    if (!document.hidden && useSync.getState().phase === "pronto") void sync()
  }, 15_000)
  void sync()
}
