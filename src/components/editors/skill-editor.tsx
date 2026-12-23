import { CalendarPlusIcon } from "lucide-react"
import { useState } from "react"

import { describeRoutine } from "@/lib/schedule"
import { uid, usePlan } from "@/lib/store"
import { TRIGGERS, WORLD, type Skill, type Trigger } from "@/lib/types"
import { edit, useDirty, useWholePlan, withUndo } from "@/lib/ui"
import { cn } from "@/lib/utils"
import { MemberMark, Segmented, StatusField } from "@/components/bits"
import { SourceBlock } from "@/components/source"
import { Button } from "@/components/ui/button"
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { Switch } from "@/components/ui/switch"
import { Textarea } from "@/components/ui/textarea"

import { PickList } from "./fields"
import { EditorShell } from "./shell"

export function SkillEditor({ id }: { id: string | null }) {
  const plan = useWholePlan()
  const existing = plan.skills.find((s) => s.id === id)
  const [draft, setDraft] = useState<Skill>(
    () => existing ?? { id: uid(), name: "", description: "", body: "", triggers: [], onRequest: "", onEvent: "", status: "ideia", memberIds: [] }
  )
  const [tab, setTab] = useState<"ficha" | "texto">("ficha")
  const dirty = useDirty(draft)
  const [error, setError] = useState(false)
  const patch = (p: Partial<Skill>) => setDraft((d) => ({ ...d, ...p }))
  const { saveSkill, removeSkill } = usePlan.getState()
  const routines = plan.routines.filter((r) => r.skillId === draft.id)

  const save = () => {
    if (!draft.name.trim()) {
      setTab("ficha")
      setError(true)
      setTimeout(() => document.getElementById("skill-name")?.focus())
      return false
    }
    saveSkill({ ...draft, name: draft.name.trim() })
    return true
  }
  const toggle = (t: Trigger, on: boolean) => patch({ triggers: on ? [...draft.triggers, t] : draft.triggers.filter((x) => x !== t) })

  const inside: Record<Trigger, React.ReactNode> = {
    horario: (
      <div className="flex flex-col gap-2">
        {routines.map((r) => (
          <button key={r.id} type="button" onClick={() => save() && edit({ type: "routine", id: r.id })}
            className="flex min-h-10 w-full items-center gap-2.5 rounded-md bg-foreground/4 px-3 text-left outline-none transition-colors hover:bg-foreground/7 focus-visible:ring-2 focus-visible:ring-ring/60">
            <MemberMark size="sm" member={plan.members.find((m) => m.id === r.memberId)} />
            <span className="min-w-0 flex-1 truncate">{describeRoutine(r)}</span>
            {r.paused && <span className="text-xs text-faint">Pausada</span>}
          </button>
        ))}
        <Button type="button" variant="outline" size="sm" className="w-fit" onClick={() => save() && edit({ type: "routine", id: null, preset: { skillId: draft.id, memberId: draft.memberIds[0] ?? null } })}>
          <CalendarPlusIcon data-icon="inline-start" />
          {routines.length ? "Outro horário" : "Escolher horário"}
        </Button>
      </div>
    ),
    pedido: <Input aria-label="O que você diz" value={draft.onRequest} placeholder="Ex.: prepara minha reunião" maxLength={160} onChange={(e) => patch({ onRequest: e.target.value })} />,
    evento: <Input aria-label="O que acontece" value={draft.onEvent} placeholder="Ex.: chega um contrato novo" maxLength={160} onChange={(e) => patch({ onEvent: e.target.value })} />,
  }

  return (
    <EditorShell
      dirty={dirty}
      title={existing ? existing.name : "Nova skill"}
      description={draft.source ? `Importada de ${draft.source.repo}` : "Fica na biblioteca e serve tanto a assistentes quanto a agentes"}
      deleteLabel="Apagar"
      onDelete={existing && (() => withUndo(`${existing.name} apagada`, () => removeSkill(existing.id), routines.length ? "As rotinas dela saíram junto" : undefined))}
      onSave={save}
    >
      <Segmented label="Parte da skill" value={tab} onChange={setTab} className="mb-6" options={[{ value: "ficha", label: "Ficha" }, { value: "texto", label: "Texto da skill" }]} />
      {tab === "texto" ? (
        <FieldGroup className="gap-6">
          {draft.source && <SourceBlock skill={draft} source={draft.source} onRenew={setDraft} />}
          <Field className="gap-2">
            <FieldLabel htmlFor="skill-body">SKILL.md</FieldLabel>
            <Textarea id="skill-body" value={draft.body} spellCheck={false} placeholder={"---\nname: nome-da-skill\ndescription: O que faz e quando usar\n---\n\n# Passo a passo"} onChange={(e) => patch({ body: e.target.value })} className="min-h-[420px] font-mono text-[13px]! leading-5" />
            {!draft.source && <FieldDescription className="text-[13px]">Cole aqui o texto completo, se já tiver. É ele que facilita exportar mais para a frente</FieldDescription>}
          </Field>
        </FieldGroup>
      ) : (
        <FieldGroup className="gap-6">
          <Field data-invalid={error || undefined} className="gap-2">
            <FieldLabel htmlFor="skill-name">Nome</FieldLabel>
            <Input id="skill-name" autoFocus={!existing} value={draft.name} aria-invalid={error || undefined} placeholder="Ex.: Triagem do e-mail" maxLength={80} onChange={(e) => { patch({ name: e.target.value }); setError(false) }} />
            {error && <FieldError>Dê um nome à skill</FieldError>}
          </Field>
          <Field className="gap-2">
            <FieldLabel htmlFor="skill-description">O que ela faz</FieldLabel>
            <Textarea id="skill-description" rows={3} value={draft.description} placeholder="Ex.: separa o que precisa de resposta e rascunha o texto" onChange={(e) => patch({ description: e.target.value })} />
          </Field>
          <Field className="gap-2">
            <FieldLabel>Como é acionada</FieldLabel>
            <div className="divide-y rounded-lg border">
              {(Object.keys(TRIGGERS) as Trigger[]).map((t) => {
                const on = draft.triggers.includes(t)
                return (
                  <div key={t} className="px-4 py-3">
                    <div className="flex items-center gap-4">
                      <label htmlFor={`trigger-${t}`} className="min-w-0 flex-1 cursor-pointer"><span className={cn("block leading-5", !on && "text-muted-foreground")}>{TRIGGERS[t].label}</span><span className="block text-[13px] leading-5 text-faint">{TRIGGERS[t].hint}</span></label>
                      <Switch id={`trigger-${t}`} checked={on} onCheckedChange={(v) => toggle(t, v)} />
                    </div>
                    {on && <div className="pt-3 pb-1">{inside[t]}</div>}
                    {!on && t === "horario" && routines.length > 0 && <p className="pt-2 text-[13px] text-muted-foreground">Ao salvar, os horários dela ficam pausados</p>}
                  </div>
                )
              })}
            </div>
            <FieldDescription className="text-[13px]">Use uma ou mais formas, como preferir</FieldDescription>
          </Field>
          <Field className="gap-2">
            <FieldLabel>Quem executa</FieldLabel>
            <PickList label="Quem executa" empty="Ninguém desenhado ainda" items={plan.members.map((m) => ({ id: m.id, name: `${m.name}, ${WORLD[m.world].one}`, lead: <MemberMark member={m} size="sm" /> }))} value={draft.memberIds} onChange={(memberIds) => patch({ memberIds })} />
          </Field>
          <Field className="gap-2">
            <FieldLabel>Estado</FieldLabel>
            <StatusField skill value={draft.status} onChange={(status) => patch({ status })} />
          </Field>
        </FieldGroup>
      )}
    </EditorShell>
  )
}
