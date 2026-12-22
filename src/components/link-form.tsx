import { ArrowRightIcon, CornerLeftUpIcon, MessageCircleQuestionIcon, StampIcon, type LucideIcon } from "lucide-react"
import { useState } from "react"

import { linkProblem } from "@/lib/links"
import { usePlan } from "@/lib/store"
import { LINK_KINDS, type Link, type LinkKind } from "@/lib/types"
import { useWholePlan } from "@/lib/ui"
import { cn } from "@/lib/utils"
import { MemberMark } from "@/components/bits"
import { Button } from "@/components/ui/button"
import { Field, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"

export const LINK_ICONS: Record<LinkKind, LucideIcon> = { responde: CornerLeftUpIcon, entrega: ArrowRightIcon, consulta: MessageCircleQuestionIcon, revisa: StampIcon }

/** Escolha do tipo de ligação e do que passa por ela. */
export function LinkForm({ link, isNew, onDone, onSaved, onChange }: { link: Link; isNew: boolean; onDone: () => void; onSaved?: (l: Link) => void; onChange?: (l: Link) => void }) {
  const plan = useWholePlan()
  const [draft, set] = useState(link)
  const setDraft = (l: Link) => {
    set(l)
    onChange?.(l)
  }
  const { saveLink, removeLink } = usePlan.getState()
  const from = plan.members.find((m) => m.id === draft.from)
  const to = plan.members.find((m) => m.id === draft.to)
  const problem = linkProblem(plan.links, draft)
  const kind = LINK_KINDS[draft.kind]
  const replaces = draft.kind === "responde" ? plan.links.find((l) => l.kind === "responde" && l.from === draft.from && l.id !== draft.id) : undefined
  const save = () => {
    if (problem) return
    saveLink(draft)
    onSaved?.(draft)
    onDone()
  }
  return (
    <div className="flex flex-col gap-4">
      <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[15px] leading-6">
        <MemberMark member={from} size="sm" /><span className="font-medium">{from?.name}</span>
        <span className="text-muted-foreground">{kind.verb}</span>
        <MemberMark member={to} size="sm" /><span className="font-medium">{to?.name}</span>
        {isNew && (
          <Button type="button" variant="ghost" size="sm" className="ml-auto h-7 px-2 text-[13px] text-muted-foreground" onClick={() => setDraft({ ...draft, from: draft.to, to: draft.from })}>Inverter</Button>
        )}
      </p>
      <div role="radiogroup" aria-label="Tipo de ligação" className="flex flex-col gap-0.5">
        {(Object.keys(LINK_KINDS) as LinkKind[]).map((k) => {
          const Icon = LINK_ICONS[k]
          const on = draft.kind === k
          return (
            <button key={k} type="button" role="radio" aria-checked={on} onClick={() => setDraft({ ...draft, kind: k })}
              className={cn("flex items-center gap-3 rounded-md px-2.5 py-2 text-left outline-none transition-colors hover:bg-foreground/5 focus-visible:ring-2 focus-visible:ring-ring/60", on && "bg-foreground/8 hover:bg-foreground/8")}>
              <Icon className={cn("size-4 shrink-0", on ? "text-lume" : "text-faint")} />
              <span className="min-w-0"><span className="block leading-5">{LINK_KINDS[k].label}</span><span className="block text-[13px] leading-4.5 text-faint">{LINK_KINDS[k].hint}</span></span>
            </button>
          )
        })}
      </div>
      <Field className="gap-1.5">
        <FieldLabel htmlFor={`what-${link.id}`}>O que é passado</FieldLabel>
        <Input id={`what-${link.id}`} value={draft.what} placeholder={kind.what} maxLength={160} onChange={(e) => setDraft({ ...draft, what: e.target.value })} onKeyDown={(e) => e.key === "Enter" && (e.preventDefault(), save())} />
      </Field>
      <Field className="gap-1.5">
        <FieldLabel htmlFor={`when-${link.id}`}>Quando</FieldLabel>
        <Input id={`when-${link.id}`} value={draft.when} placeholder={kind.when} maxLength={120} onChange={(e) => setDraft({ ...draft, when: e.target.value })} onKeyDown={(e) => e.key === "Enter" && (e.preventDefault(), save())} />
      </Field>
      {(problem || replaces) && (
        <p role="status" className={cn("text-[13px] leading-5", problem ? "text-destructive" : "text-muted-foreground")}>
          {problem ?? `Substitui a ligação com ${plan.members.find((m) => m.id === replaces!.to)?.name}: cada agente responde a um só`}
        </p>
      )}
      <div className="flex justify-end gap-2">
        {!isNew && <Button type="button" variant="ghost" size="sm" className="mr-auto text-muted-foreground hover:text-destructive" onClick={() => { removeLink(draft.id); onDone() }}>Desfazer ligação</Button>}
        <Button type="button" variant="ghost" size="sm" onClick={onDone}>Cancelar</Button>
        <Button type="button" size="sm" disabled={!!problem} onClick={save}>{isNew ? "Ligar" : "Salvar"}</Button>
      </div>
    </div>
  )
}
