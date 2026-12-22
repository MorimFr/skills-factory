import type { Cadence, Routine } from "./types"

export const WEEKDAYS = [
  { day: 1, short: "seg", long: "segunda" },
  { day: 2, short: "ter", long: "terça" },
  { day: 3, short: "qua", long: "quarta" },
  { day: 4, short: "qui", long: "quinta" },
  { day: 5, short: "sex", long: "sexta" },
  { day: 6, short: "sáb", long: "sábado" },
  { day: 0, short: "dom", long: "domingo" },
]

const weekdayName = (d: number) => WEEKDAYS.find((w) => w.day === d)!

export const toMinutes = (time: string) => {
  const [h, m] = time.split(":").map(Number)
  return h * 60 + m
}

export const toTime = (minutes: number) => {
  const m = ((Math.round(minutes) % 1440) + 1440) % 1440
  return `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`
}

export const isTime = (v: string) => /^([01]\d|2[0-3]):[0-5]\d$/.test(v)

export const daysInMonth = (d: Date) =>
  new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate()

export const addDays = (d: Date, n: number) =>
  new Date(d.getFullYear(), d.getMonth(), d.getDate() + n)

export const addMonths = (d: Date, n: number) => {
  const first = new Date(d.getFullYear(), d.getMonth() + n, 1)
  return new Date(first.getFullYear(), first.getMonth(), Math.min(d.getDate(), daysInMonth(first)))
}

export const sameDay = (a: Date, b: Date) => a.toDateString() === b.toDateString()

/** Semana de segunda a domingo. */
export const weekOf = (d: Date) => {
  const monday = addDays(d, -((d.getDay() + 6) % 7))
  return Array.from({ length: 7 }, (_, i) => addDays(monday, i))
}

/** Semanas completas que cobrem o mês. */
export const monthGrid = (d: Date) => {
  const first = new Date(d.getFullYear(), d.getMonth(), 1)
  const start = weekOf(first)[0]
  const lead = (first.getDay() + 6) % 7
  const cells = Math.ceil((lead + daysInMonth(d)) / 7) * 7
  return Array.from({ length: cells }, (_, i) => addDays(start, i))
}

export function occursOn(cadence: Cadence, date: Date) {
  if (cadence.kind === "daily") return true
  if (cadence.kind === "weekly") return cadence.days.includes(date.getDay())
  const last = daysInMonth(date)
  return cadence.days.some((d) => Math.min(d, last) === date.getDate())
}

export interface Occurrence {
  key: string
  routine: Routine
  time: string
  start: number
}

export function occurrencesOn(routines: Routine[], date: Date): Occurrence[] {
  return routines
    .filter((r) => !r.paused && occursOn(r.cadence, date))
    .flatMap((r) =>
      r.times.map((time) => ({ key: `${r.id}-${time}`, routine: r, time, start: toMinutes(time) }))
    )
    .sort((a, b) => a.start - b.start)
}

export function nextRun(routine: Routine, from: Date): Date | null {
  if (routine.paused) return null
  const now = from.getHours() * 60 + from.getMinutes()
  // 62 dias cobrem qualquer rotina mensal
  for (let i = 0; i <= 62; i++) {
    const day = addDays(from, i)
    const hit = occurrencesOn([routine], day).find((o) => i > 0 || o.start >= now)
    if (hit) return new Date(day.getFullYear(), day.getMonth(), day.getDate(), 0, hit.start)
  }
  return null
}

const list = (parts: string[]) =>
  parts.length < 2 ? (parts[0] ?? "") : `${parts.slice(0, -1).join(", ")} e ${parts.at(-1)}`

const weekSort = (a: number, b: number) => ((a + 6) % 7) - ((b + 6) % 7)

export function describeDays(cadence: Cadence) {
  if (cadence.kind === "daily") return "Todo dia"
  if (cadence.kind === "weekly") {
    const days = [...cadence.days].sort(weekSort)
    if (days.length === 7) return "Todo dia"
    if (days.join() === "1,2,3,4,5") return "Dias úteis"
    if (days.join() === "6,0") return "Fim de semana"
    if (days.length === 1) {
      const name = weekdayName(days[0]).long
      return `${days[0] === 0 || days[0] === 6 ? "Todo" : "Toda"} ${name}`
    }
    return capitalize(list(days.map((d) => weekdayName(d).short)))
  }
  const days = [...cadence.days].sort((a, b) => a - b)
  return days.length === 1 ? `Todo dia ${days[0]} do mês` : `Dias ${list(days.map(String))} do mês`
}

export const describeRoutine = (r: Pick<Routine, "cadence" | "times">) =>
  `${describeDays(r.cadence)}, ${list([...r.times].sort())}`

export const capitalize = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)

export const formatDate = (d: Date, opts: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat("pt-BR", opts).format(d)

/** "agora", "hoje, 14:00", "amanhã, 08:30", "sex, 26 de dez., 17:00" */
export function relativeRun(date: Date, now: Date) {
  const time = toTime(date.getHours() * 60 + date.getMinutes())
  if (sameDay(date, now)) return `hoje, ${time}`
  if (sameDay(date, addDays(now, 1))) return `amanhã, ${time}`
  return `${weekdayName(date.getDay()).short}, ${formatDate(date, { day: "numeric", month: "short" })}, ${time}`
}

/** Pares de execuções do mesmo agente que se sobrepõem no dia. */
export function conflictsOn(routines: Routine[], date: Date) {
  const byMember = new Map<string, Occurrence[]>()
  for (const o of occurrencesOn(routines, date)) {
    if (!o.routine.memberId) continue
    byMember.set(o.routine.memberId, [...(byMember.get(o.routine.memberId) ?? []), o])
  }
  const out: [Occurrence, Occurrence][] = []
  for (const items of byMember.values())
    for (let i = 0; i < items.length; i++)
      for (let j = i + 1; j < items.length && items[j].start < items[i].start + items[i].routine.minutes; j++)
        out.push([items[i], items[j]])
  return out
}
