import { PlusIcon } from "lucide-react"
import { useState } from "react"

import { shortModel } from "@/lib/models"
import { nextRun, relativeRun } from "@/lib/schedule"
import { inScope } from "@/lib/store"
import { count } from "@/lib/transfer"
import { EFFORTS, LINK_KINDS, type LinkKind } from "@/lib/types"
import { edit, useNow, useUI, useWholePlan } from "@/lib/ui"
import { MemberMark, PageHeader, Segmented, StatusTag } from "@/components/bits"
import { Board } from "@/components/board"
import { LINK_ICONS } from "@/components/link-form"
import { EffortGauge } from "@/components/model-field"
import { Button } from "@/components/ui/button"
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyTitle } from "@/components/ui/empty"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"

const create = () => edit({ type: "member", id: null, world: "agentes" })

export function AgentsPage() {
  const plan = useWholePlan()
  const scope = useUI((s) => s.scope.agentes)
  const now = useNow()
  const [view, setView] = useState<"quadro" | "lista">(() => (innerWidth < 768 ? "lista" : "quadro"))
  const agents = plan.members.filter((m) => inScope(m, "agentes", scope))
  const folder = plan.folders.find((f) => f.id === scope)
  const nameOf = (id: string) => plan.members.find((m) => m.id === id)?.name

  return (
    <>
      <PageHeader title={folder?.name ?? "Agentes"} meta={agents.length > 0 && count(agents.length, "agente", "agentes")}>
        <Segmented label="Visualização" value={view} onChange={setView} options={[{ value: "quadro", label: "Quadro" }, { value: "lista", label: "Lista" }]} />
        <Button onClick={create}><PlusIcon data-icon="inline-start" />Novo agente</Button>
      </PageHeader>
      {!agents.length ? (
        <Empty>
          <EmptyHeader>
            <EmptyTitle>Nenhum agente aqui ainda</EmptyTitle>
            <EmptyDescription>Desenhe cada função do time, dê skills a ela e ligue quem conversa com quem</EmptyDescription>
          </EmptyHeader>
          <EmptyContent><Button variant="secondary" onClick={create}>Desenhar agente</Button></EmptyContent>
        </Empty>
      ) : view === "quadro" ? (
        <Board />
      ) : (
        <div className="px-4 py-4 md:px-6">
          <div className="overflow-hidden rounded-xl border">
            <Table className="table-fixed">
              <TableHeader>
                <TableRow className="hover:bg-transparent">
                  <TableHead className="pl-4 md:w-[24%]">Agente</TableHead>
                  <TableHead className="max-md:hidden">Skills</TableHead>
                  <TableHead className="w-[42%] md:w-[21%]">Comunicação</TableHead>
                  <TableHead className="w-40 max-md:hidden">Modelo</TableHead>
                  <TableHead className="w-40 max-xl:hidden">Próxima rotina</TableHead>
                  <TableHead className="w-32 pr-4 max-md:hidden">Estado</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {agents.map((a) => {
                  const skills = plan.skills.filter((s) => s.memberIds.includes(a.id))
                  const links = (Object.keys(LINK_KINDS) as LinkKind[]).flatMap((kind) => [
                    { kind, label: LINK_KINDS[kind].label, who: plan.links.filter((l) => l.kind === kind && l.from === a.id).map((l) => nameOf(l.to)) },
                    { kind, label: LINK_KINDS[kind].reverse, who: plan.links.filter((l) => l.kind === kind && l.to === a.id).map((l) => nameOf(l.from)) },
                  ]).filter((x) => x.who.length)
                  const next = plan.routines.filter((r) => r.memberId === a.id).map((r) => ({ r, at: nextRun(r, now) })).filter((x) => x.at).sort((x, y) => +x.at! - +y.at!)[0]
                  return (
                    <TableRow key={a.id} className="relative">
                      <TableCell className="py-3 pl-4 align-top whitespace-normal">
                        <span className="flex items-start gap-3">
                          <MemberMark member={a} size="lg" />
                          <span className="min-w-0">
                            <button type="button" onClick={() => edit({ type: "member", id: a.id, world: "agentes" })} className="font-medium outline-none after:absolute after:inset-0 focus-visible:after:ring-2 focus-visible:after:ring-ring/60 focus-visible:after:ring-inset">{a.name}</button>
                            <span className="block text-[13px] leading-5 text-faint">{a.role || "Função a definir"}</span>
                            {(a.model || a.effort) && <span className="mt-1 flex flex-wrap items-center gap-x-2 text-[13px] leading-5 text-muted-foreground md:hidden">{shortModel(a.model)}{a.effort && <span className="flex items-center gap-1.5"><EffortGauge effort={a.effort} />{EFFORTS[a.effort]}</span>}</span>}
                          </span>
                        </span>
                      </TableCell>
                      <TableCell className="py-3 align-top leading-5 whitespace-normal text-muted-foreground max-md:hidden">{skills.map((s) => s.name).join(", ") || <span className="text-faint">Nenhuma</span>}</TableCell>
                      <TableCell className="py-3 align-top whitespace-normal text-muted-foreground">
                        {links.length ? (
                          <span className="flex flex-col gap-1">
                            {links.map((l) => {
                              const Icon = LINK_ICONS[l.kind]
                              return <span key={l.label} className="flex items-start gap-2 leading-5"><Icon className="mt-0.5 size-4 shrink-0 text-faint" /><span>{l.label} {l.who.join(", ")}</span></span>
                            })}
                          </span>
                        ) : <span className="text-faint">Ninguém ainda</span>}
                      </TableCell>
                      <TableCell className="py-3 align-top whitespace-normal text-muted-foreground max-md:hidden">
                        {a.model ? <span className="block text-foreground">{a.model}</span> : <span className="block text-faint">A definir</span>}
                        {a.effort && <span className="mt-0.5 flex items-center gap-1.5 text-[13px]"><EffortGauge effort={a.effort} />{EFFORTS[a.effort]}</span>}
                      </TableCell>
                      <TableCell className="py-3 align-top whitespace-normal text-muted-foreground max-xl:hidden">
                        {next ? <><span className="block text-foreground">{relativeRun(next.at!, now)}</span><span className="block text-[13px] text-faint">{plan.skills.find((s) => s.id === next.r.skillId)?.name}</span></> : <span className="text-faint">Sem rotina</span>}
                      </TableCell>
                      <TableCell className="py-3 pr-4 align-top max-md:hidden"><StatusTag status={a.status} /></TableCell>
                    </TableRow>
                  )
                })}
              </TableBody>
            </Table>
          </div>
        </div>
      )}
    </>
  )
}
