import { CalendarClockIcon, MessageCircleIcon, PlusIcon, ZapIcon } from "lucide-react"

import { describeRoutine, nextRun, occurrencesOn, relativeRun, sameDay } from "@/lib/schedule"
import { inScope } from "@/lib/store"
import { count } from "@/lib/transfer"
import { memberColor, type Member, type Plan } from "@/lib/types"
import { edit, useNow, useUI, useWholePlan } from "@/lib/ui"
import { MemberMark, PageHeader, StatusTag } from "@/components/bits"
import { DayRuler } from "@/components/ruler"
import { Button } from "@/components/ui/button"
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyTitle } from "@/components/ui/empty"

const create = () => edit({ type: "member", id: null, world: "assistentes" })

export function AssistantsPage() {
  const plan = useWholePlan()
  const scope = useUI((s) => s.scope.assistentes)
  const now = useNow()
  const shown = plan.members.filter((m) => inScope(m, "assistentes", scope))
  const folder = plan.folders.find((f) => f.id === scope)
  const groups = [...plan.folders.filter((f) => f.world === "assistentes"), null].map((f) => ({ f, list: shown.filter((m) => m.folderId === (f?.id ?? null)) })).filter((g) => g.list.length)

  return (
    <>
      <PageHeader title={folder?.name ?? "Assistentes"} meta={shown.length > 0 && count(shown.length, "assistente", "assistentes")}>
        <Button onClick={create}><PlusIcon data-icon="inline-start" />Novo assistente</Button>
      </PageHeader>
      {!shown.length ? (
        <Empty>
          <EmptyHeader>
            <EmptyTitle>Nenhum assistente aqui ainda</EmptyTitle>
            <EmptyDescription>Assistentes falam direto com você, como o Claude Duet ou o dot do ChatGPT. Registre no que cada um ajuda e quais skills usa</EmptyDescription>
          </EmptyHeader>
          <EmptyContent><Button variant="secondary" onClick={create}>Desenhar assistente</Button></EmptyContent>
        </Empty>
      ) : (
        <div className="flex flex-col gap-10 px-4 py-6 md:px-6">
          {groups.map(({ f, list }) => (
            <section key={f?.id ?? "none"} aria-label={f?.name ?? "Sem pasta"} className="flex flex-col gap-3">
              {!folder && <h2 className="text-sm text-muted-foreground">{f?.name ?? "Sem pasta"}</h2>}
              <div className="flex flex-col gap-4">{list.map((m) => <Assistant key={m.id} member={m} plan={plan} now={now} />)}</div>
            </section>
          ))}
        </div>
      )}
    </>
  )
}

function Assistant({ member, plan, now }: { member: Member; plan: Plan; now: Date }) {
  const skills = plan.skills.filter((s) => s.memberIds.includes(member.id))
  const mine = plan.routines.filter((r) => r.memberId === member.id)
  const next = mine.map((r) => ({ r, at: nextRun(r, now) })).filter((x) => x.at).sort((a, b) => +a.at! - +b.at!)[0]
  const day = next && !sameDay(next.at!, now) && !occurrencesOn(mine, now).length ? next.at! : now
  const nameOf = (id: string) => plan.skills.find((s) => s.id === id)?.name
  const blocks = occurrencesOn(mine, day).map((o) => ({ key: o.key, start: o.start, minutes: Math.max(o.routine.minutes, 12), color: memberColor(member), label: `${o.time} ${nameOf(o.routine.skillId)}` }))

  return (
    <article className="grid rounded-xl border bg-card lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
      <div className="flex flex-col gap-5 p-5 md:p-6">
        <div className="flex items-start gap-4">
          <button type="button" onClick={() => edit({ type: "member", id: member.id, world: "assistentes" })} className="group flex min-w-0 flex-1 items-center gap-3.5 rounded-md text-left outline-none focus-visible:ring-2 focus-visible:ring-ring/60 focus-visible:ring-offset-4 focus-visible:ring-offset-card">
            <MemberMark member={member} size="xl" />
            <span className="min-w-0">
              <span className="block truncate text-lg leading-6 font-medium decoration-foreground/30 underline-offset-4 group-hover:underline">{member.name}</span>
              <span className="block truncate text-[13px] text-faint">{member.platform || "Plataforma a decidir"}</span>
            </span>
          </button>
          <StatusTag status={member.status} className="mt-0.5" />
        </div>
        <div className="flex flex-col gap-1.5">
          <p className="text-[15px] leading-6">{member.role || "No que ele ajuda, a definir"}</p>
          {member.mission && <p className="max-w-[56ch] leading-5.5 text-muted-foreground">{member.mission}</p>}
        </div>
        <div className="mt-auto flex flex-col gap-2.5 pt-2">
          <p className="text-[13px] text-muted-foreground">
            {next ? <>Próxima: <span className="text-foreground">{relativeRun(next.at!, now)}</span>, {nameOf(next.r.skillId)}</> : "Só age quando você chama"}
          </p>
          {mine.length > 0 && <DayRuler blocks={blocks} profile={plan.profile} />}
        </div>
      </div>
      <div className="min-w-0 border-t p-5 md:p-6 lg:border-t-0 lg:border-l">
        <ul className="-mx-2 flex flex-col">
          {skills.map((s) => {
            const lines = [
              ...(s.triggers.includes("horario") ? mine.filter((r) => r.skillId === s.id && !r.paused).map((r) => ({ Icon: CalendarClockIcon, text: describeRoutine(r) })) : []),
              ...(s.triggers.includes("pedido") ? [{ Icon: MessageCircleIcon, text: s.onRequest ? `“${s.onRequest}”` : "Quando eu pedir" }] : []),
              ...(s.triggers.includes("evento") ? [{ Icon: ZapIcon, text: s.onEvent || "Quando algo acontecer" }] : []),
            ]
            return (
              <li key={s.id}>
                <button type="button" onClick={() => edit({ type: "skill", id: s.id })} className="grid w-full gap-x-4 gap-y-0.5 rounded-md px-2 py-2 text-left outline-none transition-colors hover:bg-foreground/4 focus-visible:ring-2 focus-visible:ring-ring/60 sm:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
                  <span className="truncate leading-5">{s.name}</span>
                  <span className="flex min-w-0 flex-col gap-0.5 text-[13px] leading-5 text-muted-foreground">
                    {lines.length ? lines.map(({ Icon, text }) => <span key={text} className="flex min-w-0 items-center gap-2"><Icon className="size-3.5 shrink-0 text-faint" /><span className="truncate">{text}</span></span>) : <span className="text-faint">Acionamento a definir</span>}
                  </span>
                </button>
              </li>
            )
          })}
          {!skills.length && <li className="px-2 py-2 text-faint">Nenhuma skill ainda. Abra a ficha para escolher na biblioteca</li>}
        </ul>
      </div>
    </article>
  )
}
