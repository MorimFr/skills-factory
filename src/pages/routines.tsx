import { ChevronLeftIcon, ChevronRightIcon, PlusIcon } from "lucide-react"
import { Fragment, useEffect, useMemo, useState, type DragEvent } from "react"
import { toast } from "sonner"

import {
  addDays, addMonths, capitalize, describeDays, formatDate, monthGrid, occurrencesOn, relativeRun, nextRun, sameDay, toTime, weekOf, WEEKDAYS,
  type Occurrence,
} from "@/lib/schedule"
import { usePlan } from "@/lib/store"
import { count } from "@/lib/transfer"
import { memberColor, type Member, type Plan, type Skill } from "@/lib/types"
import { edit, matches, useNow, useUI, useWholePlan, withUndo, type Range } from "@/lib/ui"
import { cn } from "@/lib/utils"
import { MemberMark, Dot, PageHeader, Segmented } from "@/components/bits"
import { Dial } from "@/components/dial"
import { FilterMenu } from "@/components/filter-menu"
import { Button } from "@/components/ui/button"

const RANGES: { value: Range; label: string }[] = [
  { value: "dia", label: "Dia" },
  { value: "semana", label: "Semana" },
  { value: "mes", label: "Mês" },
]

export function RoutinesPage() {
  const whole = useWholePlan()
  const { range, date, filter, set } = useUI()
  const plan = useMemo(() => {
    const members = whole.members.filter((m) => matches(filter, m))
    return { ...whole, members, routines: whole.routines.filter((r) => matches(filter, members.find((m) => m.id === r.memberId))) }
  }, [whole, filter])
  const now = useNow()

  const shift = (n: number) =>
    set({ date: range === "dia" ? addDays(date, n) : range === "semana" ? addDays(date, n * 7) : addMonths(date, n) })

  const week = weekOf(date)
  const label =
    range === "dia"
      ? capitalize(formatDate(date, { weekday: "long", day: "numeric", month: "long" }))
      : range === "semana"
        ? `${week[0].getMonth() === week[6].getMonth() ? week[0].getDate() : formatDate(week[0], { day: "numeric", month: "long" })} a ${formatDate(week[6], { day: "numeric", month: "long" })}`
        : capitalize(formatDate(date, { month: "long", year: "numeric" }))
  const unit = { dia: "dia", semana: "semana", mes: "mês" }[range]
  const isCurrent = range === "dia" ? sameDay(date, now) : range === "semana" ? week.some((d) => sameDay(d, now)) : date.getMonth() === now.getMonth() && date.getFullYear() === now.getFullYear()

  return (
    <>
      <PageHeader title="Rotinas" meta={count(plan.routines.length, "rotina no plano", "rotinas no plano")}>
        <FilterMenu value={filter} onChange={(f) => set({ filter: f })} />
        <Segmented label="Período" value={range} onChange={(r) => set({ range: r })} options={RANGES} />
        <Button onClick={() => edit({ type: "routine", id: null, preset: filter.startsWith("m:") ? { memberId: filter.slice(2) } : undefined })}>
          <PlusIcon data-icon="inline-start" />
          <span className="max-sm:sr-only">Nova rotina</span>
        </Button>
      </PageHeader>
      <div className="flex items-center gap-1 px-4 pt-4 md:px-6">
        <h2 aria-live="polite" className="mr-3 text-base font-medium">{label}</h2>
        <Button variant="ghost" size="icon-sm" aria-label={`Voltar ${unit}`} onClick={() => shift(-1)}><ChevronLeftIcon /></Button>
        <Button variant="ghost" size="icon-sm" aria-label={`Avançar ${unit}`} onClick={() => shift(1)}><ChevronRightIcon /></Button>
        {!isCurrent && <Button variant="ghost" size="sm" className="text-muted-foreground" onClick={() => set({ date: new Date() })}>Hoje</Button>}
      </div>
      {range === "dia" && <DayView plan={plan} date={date} now={now} />}
      {range === "semana" && <WeekView plan={plan} date={date} now={now} />}
      {range === "mes" && <MonthView plan={plan} date={date} now={now} />}
    </>
  )
}

/** Procura no plano inteiro: a pasta recorta as linhas, não os nomes. */
function useNames() {
  const plan = useWholePlan()
  return useMemo(() => {
    const members = new Map(plan.members.map((m) => [m.id, m]))
    const skills = new Map(plan.skills.map((s) => [s.id, s]))
    return {
      members: plan.members,
      member: (o: Occurrence): Member | undefined => (o.routine.memberId ? members.get(o.routine.memberId) : undefined),
      skill: (o: Occurrence): Skill | undefined => skills.get(o.routine.skillId),
    }
  }, [plan])
}

function DayView({ plan, date, now }: { plan: Plan; date: Date; now: Date }) {
  const names = useNames()
  const [active, setActive] = useState<string | null>(null)
  const items = useMemo(() => occurrencesOn(plan.routines, date), [plan.routines, date])
  const today = sameDay(date, now)
  const minute = now.getHours() * 60 + now.getMinutes()
  const upcoming = today ? items.find((o) => o.start + o.routine.minutes > minute) : items[0]
  const focus = items.find((o) => o.key === active) ?? upcoming
  const running = today && focus && focus.start <= minute && focus.start + focus.routine.minutes > minute
  const label = (o: Occurrence) => `${o.time}, ${names.skill(o)?.name}, ${names.member(o)?.name ?? "sem ninguém"}`

  const upNext = useMemo(() => {
    if (items.length) return null
    return plan.routines.map((r) => ({ r, at: nextRun(r, now) })).filter((x) => x.at).sort((a, b) => +a.at! - +b.at!)[0] ?? null
  }, [items.length, plan.routines, now])

  return (
    <div className="grid gap-8 px-4 py-6 md:px-6 xl:grid-cols-[minmax(0,1.1fr)_minmax(360px,1fr)] xl:items-start xl:gap-12">
      <Dial occurrences={items} members={names.members} profile={plan.profile} now={today ? minute : null} dayKey={date.toDateString()} active={active} onActive={setActive}
        onOpen={(o) => edit({ type: "routine", id: o.routine.id })} labelOf={label}>
        {focus ? (
          <>
            <span className="text-xs text-muted-foreground">{active ? `${focus.routine.minutes} min` : running ? "Em andamento" : today ? "Próxima" : "Primeira"}</span>
            <span className="text-3xl leading-none font-medium sm:text-4xl">{focus.time}</span>
            <span className="mt-1 line-clamp-2 text-[13px] leading-4.5 text-balance">{names.skill(focus)?.name}</span>
            <span className="max-w-full truncate text-[13px]" style={{ color: memberColor(names.member(focus)) }}>{names.member(focus)?.name ?? "Sem ninguém"}</span>
          </>
        ) : (
          <>
            {today && <span className="text-3xl leading-none font-medium sm:text-4xl">{toTime(minute)}</span>}
            <span className="mt-1 text-[13px] text-muted-foreground">{items.length ? "Nada mais hoje" : "Dia livre"}</span>
          </>
        )}
      </Dial>

      <section aria-label="Rotinas do dia" className="min-w-0">
        {items.length ? (
          <ol className="divide-y border-y">
            {items.map((o) => {
              const member = names.member(o)
              const past = today && o.start + o.routine.minutes <= minute
              return (
                <li key={o.key}>
                  <button type="button" onClick={() => edit({ type: "routine", id: o.routine.id })} onPointerEnter={() => setActive(o.key)} onPointerLeave={() => setActive(null)} onFocus={() => setActive(o.key)} onBlur={() => setActive(null)}
                    className={cn("grid w-full grid-cols-[52px_minmax(0,1fr)_auto] items-center gap-3 px-2 py-3 text-left outline-none transition-colors hover:bg-foreground/4 focus-visible:ring-2 focus-visible:ring-ring/60", active === o.key && "bg-foreground/4")}>
                    <span className={cn("text-base font-medium", past && "text-faint", focus === o && !active && today && "text-lume")}>{o.time}</span>
                    <span className="min-w-0">
                      <span className={cn("block truncate", past && "text-muted-foreground")}>{names.skill(o)?.name}</span>
                      <span className="block truncate text-[13px] text-faint">{describeDays(o.routine.cadence)}, {o.routine.minutes} min</span>
                    </span>
                    <span className="flex items-center gap-2 text-[13px] text-muted-foreground">
                      <span className="max-w-28 truncate">{member?.name ?? "Sem ninguém"}</span>
                      <MemberMark member={member} />
                    </span>
                  </button>
                </li>
              )
            })}
          </ol>
        ) : (
          <div className="flex flex-col items-start gap-4 rounded-xl border px-6 py-8">
            <div>
              <h3 className="text-base font-medium">Nenhuma rotina neste dia</h3>
              <p className="mt-1 max-w-prose text-muted-foreground">
                {upNext ? `A próxima é ${plan.skills.find((s) => s.id === upNext.r.skillId)?.name}, ${relativeRun(upNext.at!, now)}` : "Escolha uma skill, um horário e quem executa"}
              </p>
            </div>
            <Button variant="secondary" onClick={() => edit({ type: "routine", id: null, preset: { cadence: { kind: "weekly", days: [date.getDay()] } } })}>
              <PlusIcon data-icon="inline-start" />
              Rotina para {WEEKDAYS.find((w) => w.day === date.getDay())!.long}
            </Button>
          </div>
        )}
      </section>
    </div>
  )
}

function WeekView({ plan, date, now }: { plan: Plan; date: Date; now: Date }) {
  const names = useNames()
  const [by, setBy] = useState<"quem" | "skill">("quem")
  const [drag, setDrag] = useState<{ id: string; day: Date } | null>(null)
  const [over, setOver] = useState<string | null>(null)
  const days = weekOf(date)
  const { saveRoutine } = usePlan.getState()
  const perDay = useMemo(() => weekOf(date).map((d) => occurrencesOn(plan.routines, d)), [plan.routines, date])

  const orphan = perDay.some((d) => d.some((o) => !o.routine.memberId))
  type Row = { id: string | null; head: React.ReactNode; name: string }
  const people = (world: Member["world"]): Row[] =>
    plan.members.filter((m) => m.world === world).map((m) => ({
      id: m.id, name: m.name,
      head: <><MemberMark member={m} /><span className="min-w-0"><span className="block truncate font-medium">{m.name}</span>{m.role && <span className="block truncate text-xs text-faint">{m.role}</span>}</span></>,
    }))
  const groups: { title: string | null; rows: Row[] }[] = (
    by === "quem"
      ? [
          { title: "Assistentes", rows: people("assistentes") },
          { title: "Agentes", rows: people("agentes") },
          { title: "Sem ninguém", rows: orphan ? [{ id: null, name: "Sem ninguém", head: <><MemberMark /><span>A definir</span></> }] : [] },
        ]
      : [{ title: null, rows: plan.skills.filter((s) => plan.routines.some((r) => r.skillId === s.id)).map((s) => ({ id: s.id, name: s.name, head: <span className="line-clamp-2 font-medium">{s.name}</span> })) }]
  ).filter((g) => g.rows.length)

  const open = (id: string) => {
    const m = names.members.find((x) => x.id === id)
    edit(by === "quem" && m ? { type: "member", id, world: m.world } : { type: "skill", id })
  }

  const drop = (e: DragEvent, day: Date, rowId: string | null) => {
    e.preventDefault()
    setOver(null)
    const r = plan.routines.find((x) => x.id === drag?.id)
    if (!r || !drag) return
    setDrag(null)
    const memberId = by === "quem" ? rowId : r.memberId
    const moved = !sameDay(day, drag.day)
    if (!moved && memberId === r.memberId) return
    let cadence = r.cadence
    if (moved && cadence.kind === "weekly") cadence = { kind: "weekly", days: [...new Set(cadence.days.map((d) => (d === drag.day.getDay() ? day.getDay() : d)))] }
    if (moved && cadence.kind === "monthly") cadence = { kind: "monthly", days: [...new Set([...cadence.days.filter((d) => d !== drag.day.getDate()), day.getDate()])] }
    const skill = plan.skills.find((s) => s.id === r.skillId)?.name ?? "Rotina"
    if (cadence === r.cadence && memberId === r.memberId) return void toast(`${skill} roda todo dia`, { description: "Abra a rotina para escolher dias específicos" })
    const to = names.members.find((m) => m.id === memberId)?.name ?? "sem ninguém"
    withUndo(memberId !== r.memberId ? `${skill} agora é com ${to}` : `${skill} mudou de dia`, () => saveRoutine({ ...r, cadence, memberId }), memberId !== r.memberId && r.cadence.kind !== "daily" && r.cadence.days.length > 1 ? "Vale para todos os dias desta rotina" : undefined)
  }

  if (!groups.length) return <Nothing text="Nada para mostrar com este filtro" />

  return (
    <div className="flex flex-col gap-4 px-4 py-4 md:px-6">
      <div className="overflow-x-auto rounded-xl border thin-scroll">
        <table className="[&_tbody>:last-child]:border-b-0 w-full min-w-[980px] table-fixed border-collapse text-left">
          <caption className="sr-only">Rotinas da semana por {by === "quem" ? "quem executa" : "skill"}</caption>
          <thead>
            <tr className="border-b">
              <th scope="col" className="sticky left-0 z-10 w-48 bg-background p-2">
                <Segmented label="Linhas da tabela" value={by} onChange={setBy} options={[{ value: "quem", label: "Quem" }, { value: "skill", label: "Skills" }]} />
              </th>
              {days.map((d) => {
                const t = sameDay(d, now)
                return (
                  <th key={+d} scope="col" className="border-l px-2.5 py-2 font-normal" aria-current={t ? "date" : undefined}>
                    <button type="button" onClick={() => useUI.setState({ range: "dia", date: d })} className="flex items-baseline gap-2 rounded-sm outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/60">
                      <span className={cn("text-base font-medium", t && "text-lume")}>{d.getDate()}</span>
                      <span className={cn("text-[13px] text-faint", t && "text-lume")}>{WEEKDAYS.find((w) => w.day === d.getDay())!.short}</span>
                    </button>
                  </th>
                )
              })}
            </tr>
          </thead>
          <tbody>
            {groups.map((g) => (
              <Fragment key={g.title ?? "skills"}>
              {g.title && groups.length > 1 && (
                <tr className="border-b bg-foreground/2">
                  <th scope="colgroup" colSpan={8} className="px-3 py-1.5 text-[13px] font-normal text-faint"><span className="sticky left-3">{g.title}</span></th>
                </tr>
              )}
              {g.rows.map((row) => (
              <tr key={row.id ?? "none"} className="border-b">
                <th scope="row" className="sticky left-0 z-10 bg-background px-3 py-2.5 align-top font-normal">
                  <button type="button" disabled={row.id === null} onClick={() => row.id && open(row.id)} className="flex w-full items-center gap-2.5 rounded-md text-left outline-none focus-visible:ring-2 focus-visible:ring-ring/60">
                    {row.head}
                  </button>
                </th>
                {days.map((d, i) => {
                  const cell = perDay[i].filter((o) => (by === "quem" ? o.routine.memberId === row.id : o.routine.skillId === row.id))
                  const key = `${row.id}-${i}`
                  const allowed = drag && (by === "quem" || plan.routines.find((r) => r.id === drag.id)?.skillId === row.id)
                  return (
                    <td key={key} className={cn("group/cell h-px border-l p-1.5 align-top transition-colors", over === key && "bg-foreground/6")}
                      onDragOver={(e) => { if (allowed) { e.preventDefault(); if (over !== key) setOver(key) } }} onDragLeave={() => setOver((o) => (o === key ? null : o))} onDrop={(e) => allowed && drop(e, d, row.id)}>
                      <div className="flex h-full min-h-12 flex-col gap-1">
                        {cell.map((o) => {
                          const member = names.member(o)
                          return (
                            <button key={o.key} type="button" draggable onDragStart={(e) => { e.dataTransfer.setData("text/plain", o.routine.id); e.dataTransfer.effectAllowed = "move"; setDrag({ id: o.routine.id, day: d }) }} onDragEnd={() => { setDrag(null); setOver(null) }}
                              onClick={() => edit({ type: "routine", id: o.routine.id })}
                              className="w-full rounded-md bg-[color-mix(in_oklab,var(--c)_14%,var(--card))] px-2 py-1.5 text-left leading-4 outline-none transition-colors hover:bg-[color-mix(in_oklab,var(--c)_24%,var(--card))] focus-visible:ring-2 focus-visible:ring-ring/60"
                              style={{ "--c": memberColor(member) } as React.CSSProperties}>
                              <span className="block text-xs font-medium" style={{ color: memberColor(member) }}>{o.time}</span>
                              <span className="line-clamp-2 text-[13px]">{by === "quem" ? names.skill(o)?.name : member?.name ?? "Sem ninguém"}</span>
                            </button>
                          )
                        })}
                        <button type="button" aria-label={`Nova rotina, ${row.name}, ${WEEKDAYS.find((w) => w.day === d.getDay())!.long}`}
                          onClick={() => edit({ type: "routine", id: null, preset: { ...(by === "quem" ? { memberId: row.id } : { skillId: row.id!, memberId: plan.skills.find((s) => s.id === row.id)?.memberIds[0] ?? null }), cadence: { kind: "weekly", days: [d.getDay()] } } })}
                          className="grid min-h-6 w-full flex-1 place-items-center rounded-md text-faint opacity-0 outline-none transition-opacity group-hover/cell:opacity-100 hover:bg-foreground/5 focus-visible:opacity-100 focus-visible:ring-2 focus-visible:ring-ring/60">
                          <PlusIcon className="size-4" />
                        </button>
                      </div>
                    </td>
                  )
                })}
              </tr>
              ))}
              </Fragment>
            ))}
          </tbody>
        </table>
      </div>
      <p className="text-[13px] text-faint"><span className="pointer-coarse:hidden">Arraste um horário para outro dia{by === "quem" && " ou para outra linha"}. </span>Clique em um espaço vazio para criar</p>
    </div>
  )
}

function MonthView({ plan, date, now }: { plan: Plan; date: Date; now: Date }) {
  const names = useNames()
  const [first, ...rest] = useMemo(() => {
    const cells = monthGrid(date).map((d) => ({ date: d, items: occurrencesOn(plan.routines, d) }))
    return Array.from({ length: cells.length / 7 }, (_, i) => cells.slice(i * 7, i * 7 + 7))
  }, [plan.routines, date])
  const frequent = (o: Occurrence) => o.routine.cadence.kind === "daily" || (o.routine.cadence.kind === "weekly" && o.routine.cadence.days.length > 2)

  return (
    <div className="flex flex-col gap-4 px-4 py-4 md:px-6">
      <div className="overflow-hidden rounded-xl border">
        <div className="grid grid-cols-7 border-b">
          {WEEKDAYS.map((w) => <div key={w.day} className="border-l px-2 py-2 text-[13px] text-faint first:border-l-0 sm:px-3">{w.short}</div>)}
        </div>
        {[first, ...rest].map((week, i) => (
          <div key={i} className="grid grid-cols-7 border-b last:border-b-0">
            {week.map(({ date: d, items }) => {
              const rare = items.filter((o) => !frequent(o))
              const often = items.filter(frequent)
              const outside = d.getMonth() !== date.getMonth()
              const t = sameDay(d, now)
              return (
                <button key={+d} type="button" onClick={() => useUI.setState({ range: "dia", date: d })} aria-current={t ? "date" : undefined}
                  aria-label={`${formatDate(d, { day: "numeric", month: "long" })}, ${count(items.length, "execução", "execuções")}`}
                  className={cn("flex min-h-24 min-w-0 flex-col gap-1.5 border-l p-2 text-left outline-none transition-colors first:border-l-0 hover:bg-foreground/4 focus-visible:ring-2 focus-visible:ring-ring/60 focus-visible:ring-inset sm:min-h-28 sm:px-3", outside && "opacity-40")}>
                  <span className={cn("text-[13px]", t ? "font-medium text-lume" : "text-muted-foreground")}>{d.getDate()}</span>
                  <span className="flex min-w-0 flex-col gap-1 max-sm:hidden">
                    {rare.slice(0, 3).map((o) => (
                      <span key={o.key} className="flex min-w-0 items-center gap-1.5 text-xs leading-4">
                        <Dot color={memberColor(names.member(o))} className="size-1.5" />
                        <span className="truncate">{names.skill(o)?.name}</span>
                      </span>
                    ))}
                    {rare.length > 3 && <span className="text-xs text-faint">mais {rare.length - 3}</span>}
                  </span>
                  <span className="mt-auto flex flex-wrap gap-1">
                    {rare.map((o) => <Dot key={o.key} color={memberColor(names.member(o))} className="size-1.5 sm:hidden" />)}
                    {often.slice(0, 12).map((o) => <Dot key={o.key} color={memberColor(names.member(o))} className="size-1.5 opacity-60" />)}
                  </span>
                </button>
              )
            })}
          </div>
        ))}
      </div>
      <p className="text-[13px] text-faint">Os pontos são rotinas que rodam três dias ou mais por semana. Clique em um dia para ver tudo</p>
    </div>
  )
}

const Nothing = ({ text }: { text: string }) => <p className="px-4 py-16 text-center text-muted-foreground md:px-6">{text}</p>

/** Setas do teclado andam no calendário quando nada está sendo editado. */
export function useCalendarKeys() {
  useEffect(() => {
    const on = (e: KeyboardEvent) => {
      const { section, editor, command, takeaway, settings, range, date } = useUI.getState()
      if (section !== "rotinas" || editor || command || takeaway || settings || e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey) return
      if ((e.target as HTMLElement).closest("input,textarea,select,[role=radiogroup],[role=group],[role=menu],[role=radio]")) return
      const n = e.key === "ArrowLeft" ? -1 : e.key === "ArrowRight" ? 1 : 0
      if (!n) return
      useUI.setState({ date: range === "dia" ? addDays(date, n) : range === "semana" ? addDays(date, n * 7) : addMonths(date, n) })
    }
    addEventListener("keydown", on)
    return () => removeEventListener("keydown", on)
  }, [])
}
