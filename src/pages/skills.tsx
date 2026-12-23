import { CalendarClockIcon, FolderInputIcon, MessageCircleIcon, PlusIcon, SearchIcon, ZapIcon } from "lucide-react"
import { useState } from "react"

import { describeRoutine } from "@/lib/schedule"
import { count } from "@/lib/transfer"
import type { Plan, Skill, Trigger } from "@/lib/types"
import { edit, useUI, useWholePlan } from "@/lib/ui"
import { MemberMark, PageHeader, Segmented, StatusTag } from "@/components/bits"
import { Button } from "@/components/ui/button"
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyTitle } from "@/components/ui/empty"
import { InputGroup, InputGroupAddon, InputGroupInput } from "@/components/ui/input-group"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"

type Show = "todas" | Trigger | "ninguem"

const lines = (s: Skill, plan: Plan) => {
  const times = [...new Set(plan.routines.filter((r) => r.skillId === s.id && !r.paused).map(describeRoutine))]
  return [
    ...(s.triggers.includes("horario") ? (times.length ? times : ["Horário a escolher"]).map((text) => ({ Icon: CalendarClockIcon, text })) : []),
    ...(s.triggers.includes("pedido") ? [{ Icon: MessageCircleIcon, text: s.onRequest.trim() ? `“${s.onRequest.trim()}”` : "Quando eu pedir" }] : []),
    ...(s.triggers.includes("evento") ? [{ Icon: ZapIcon, text: s.onEvent.trim() || "Quando algo acontecer" }] : []),
  ]
}

const importSkills = () => useUI.setState({ importing: true })

export function SkillsPage() {
  const plan = useWholePlan()
  const [query, setQuery] = useState("")
  const [show, setShow] = useState<Show>("todas")
  const q = query.trim().toLowerCase()
  const shown = plan.skills.filter((s) => {
    if (q && !`${s.name} ${s.description}`.toLowerCase().includes(q)) return false
    return show === "todas" || (show === "ninguem" ? !s.memberIds.length : s.triggers.includes(show))
  })

  return (
    <>
      <PageHeader title="Skills" meta={count(plan.skills.length, "skill na biblioteca", "skills na biblioteca")}>
        <Button variant="secondary" onClick={importSkills}><FolderInputIcon data-icon="inline-start" />Importar</Button>
        <Button onClick={() => edit({ type: "skill", id: null })}><PlusIcon data-icon="inline-start" />Nova skill</Button>
      </PageHeader>
      {!plan.skills.length ? (
        <Empty>
          <EmptyHeader>
            <EmptyTitle>A biblioteca está vazia</EmptyTitle>
            <EmptyDescription>Registre as skills que você já usa e as que pretende criar. A mesma skill serve a assistentes e agentes</EmptyDescription>
          </EmptyHeader>
          <EmptyContent className="flex-row justify-center">
            <Button variant="secondary" onClick={importSkills}>Importar do GitHub ou de um .zip</Button>
            <Button variant="ghost" onClick={() => edit({ type: "skill", id: null })}>Registrar skill</Button>
          </EmptyContent>
        </Empty>
      ) : (
        <div className="flex flex-col gap-4 px-4 py-4 md:px-6">
          <div className="flex flex-wrap items-center gap-3">
            <InputGroup className="w-full sm:w-64">
              <InputGroupAddon><SearchIcon /></InputGroupAddon>
              <InputGroupInput aria-label="Buscar skill" placeholder="Buscar skill" value={query} onChange={(e) => setQuery(e.target.value)} />
            </InputGroup>
            <div className="-mx-4 max-w-[100vw] overflow-x-auto px-4 [scrollbar-width:none] md:mx-0 md:px-0">
              <Segmented label="Mostrar" value={show} onChange={setShow}
                options={[{ value: "todas", label: "Todas" }, { value: "horario", label: "Em um horário" }, { value: "pedido", label: "Quando eu pedir" }, { value: "evento", label: "Quando algo acontecer" }, { value: "ninguem", label: "Sem ninguém" }]} />
            </div>
          </div>
          {shown.length ? (
            <div className="overflow-hidden rounded-xl border">
              <Table className="table-fixed">
                <TableHeader>
                  <TableRow className="hover:bg-transparent">
                    <TableHead className="pl-4 md:w-[34%]">Skill</TableHead>
                    <TableHead className="max-md:hidden">Quando é acionada</TableHead>
                    <TableHead className="w-[32%] md:w-40">Quem executa</TableHead>
                    <TableHead className="w-32 pr-4 max-md:hidden">Estado</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {shown.map((s) => {
                    const when = lines(s, plan)
                    const who = plan.members.filter((m) => s.memberIds.includes(m.id))
                    const triggers = when.length
                      ? when.map(({ Icon, text }) => <span key={text} className="flex items-start gap-2 leading-5"><Icon className="mt-0.5 size-4 shrink-0 text-faint" /><span className="min-w-0">{text}</span></span>)
                      : <span className="text-faint">Ainda não definido</span>
                    return (
                      <TableRow key={s.id} className="relative">
                        <TableCell className="py-3 pl-4 align-top whitespace-normal">
                          <button type="button" onClick={() => edit({ type: "skill", id: s.id })} className="text-left font-medium outline-none after:absolute after:inset-0 focus-visible:after:ring-2 focus-visible:after:ring-ring/60 focus-visible:after:ring-inset">{s.name}</button>
                          {s.description && <span className="mt-0.5 line-clamp-2 text-[13px] leading-5 text-faint">{s.description}</span>}
                          <span className="mt-1.5 flex flex-col gap-1 text-[13px] text-muted-foreground md:hidden">{triggers}</span>
                        </TableCell>
                        <TableCell className="py-3 align-top whitespace-normal text-muted-foreground max-md:hidden"><span className="flex flex-col gap-1">{triggers}</span></TableCell>
                        <TableCell className="py-3 align-top whitespace-normal">
                          {who.length ? <span className="flex flex-col gap-1.5">{who.map((m) => <span key={m.id} className="flex items-center gap-2 text-muted-foreground"><MemberMark member={m} size="sm" /><span className="truncate">{m.name}</span></span>)}</span> : <span className="text-faint">Ninguém ainda</span>}
                        </TableCell>
                        <TableCell className="py-3 pr-4 align-top max-md:hidden"><StatusTag skill status={s.status} /></TableCell>
                      </TableRow>
                    )
                  })}
                </TableBody>
              </Table>
            </div>
          ) : <p className="py-16 text-center text-muted-foreground">Nenhuma skill com esse filtro</p>}
        </div>
      )}
    </>
  )
}
