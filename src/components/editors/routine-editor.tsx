import { PlusIcon, XIcon } from "lucide-react"
import { useMemo, useState } from "react"

import { addDays, conflictsOn, describeRoutine, isTime, nextRun, relativeRun, toMinutes, toTime } from "@/lib/schedule"
import { uid, usePlan } from "@/lib/store"
import { WORLD, memberColor, type Cadence, type Routine } from "@/lib/types"
import { edit, useDirty, useNow, useWholePlan, withUndo } from "@/lib/ui"
import { cn } from "@/lib/utils"
import { Segmented, WeekdayPicker } from "@/components/bits"
import { Button } from "@/components/ui/button"
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { Switch } from "@/components/ui/switch"

import { PlainSelect } from "./fields"
import { EditorShell } from "./shell"

type Preset = { skillId?: string; memberId?: string | null; cadence?: Cadence }

export function RoutineEditor({ id, preset }: { id: string | null; preset?: Preset }) {
  const plan = useWholePlan()
  const now = useNow()
  const existing = plan.routines.find((r) => r.id === id)
  const [draft, setDraft] = useState<Routine>(
    () =>
      existing ?? {
        id: uid(), skillId: preset?.skillId ?? "", memberId: preset?.memberId ?? null,
        cadence: preset?.cadence ?? { kind: "weekly", days: [1, 2, 3, 4, 5] },
        times: [plan.profile.start], minutes: 15, note: "", paused: false,
      }
  )
  const dirty = useDirty(draft)
  const [tried, setTried] = useState(false)
  const patch = (p: Partial<Routine>) => setDraft((d) => ({ ...d, ...p }))
  const { saveRoutine, removeRoutine } = usePlan.getState()
  const { cadence } = draft
  const days = cadence.kind === "daily" ? [] : cadence.days
  const skill = plan.skills.find((s) => s.id === draft.skillId)

  const errors = {
    skill: !skill && "Escolha qual skill vai rodar",
    days: cadence.kind !== "daily" && !days.length && "Marque pelo menos um dia",
    times: (!draft.times.length || !draft.times.every(isTime)) && "Preencha o horário",
    minutes: !(draft.minutes >= 1 && draft.minutes <= 720) && "Use de 1 a 720 minutos",
  }
  const valid = !Object.values(errors).some(Boolean)

  const clash = useMemo(() => {
    if (!valid || !draft.memberId || draft.paused) return null
    const all = [...plan.routines.filter((r) => r.id !== draft.id), draft]
    for (let i = 0; i < 31; i++) {
      const hit = conflictsOn(all, addDays(now, i)).find((p) => p.some((o) => o.routine.id === draft.id))
      if (hit) return hit.find((o) => o.routine.id !== draft.id) ?? hit[0]
    }
    return null
  }, [draft, plan.routines, valid, now])

  const setKind = (kind: Cadence["kind"]) =>
    patch({ cadence: kind === "daily" ? { kind } : kind === "weekly" ? { kind, days: [1, 2, 3, 4, 5] } : { kind, days: [1] } })

  const able = plan.members.filter((m) => skill?.memberIds.includes(m.id))
  const members = [...able, ...plan.members.filter((m) => !able.includes(m))]
  const member = plan.members.find((m) => m.id === draft.memberId)
  const next = valid ? nextRun(draft, now) : null

  return (
    <EditorShell
      dirty={dirty}
      title={existing ? "Rotina" : "Nova rotina"}
      description="Qual skill roda, em que dias e com quem"
      deleteLabel="Apagar"
      onDelete={existing && (() => withUndo("Rotina apagada", () => removeRoutine(existing.id)))}
      onSave={() => {
        setTried(true)
        if (!valid) return false
        saveRoutine(draft)
        return true
      }}
    >
      <FieldGroup className="gap-6">
        <Field className="gap-2" data-invalid={(tried && !!errors.skill) || undefined}>
          <FieldLabel htmlFor="routine-skill">Skill</FieldLabel>
          {plan.skills.length ? (
            <PlainSelect id="routine-skill" value={draft.skillId || null} placeholder="Escolher skill" invalid={tried && !!errors.skill}
              options={plan.skills.map((s) => ({ value: s.id, label: s.name }))}
              onChange={(v) => patch({ skillId: v ?? "", memberId: draft.memberId ?? plan.skills.find((s) => s.id === v)?.memberIds[0] ?? null })} />
          ) : (
            <Button type="button" variant="outline" className="w-fit!" onClick={() => edit({ type: "skill", id: null })}>
              <PlusIcon data-icon="inline-start" />
              Criar a primeira skill
            </Button>
          )}
          {tried && errors.skill && <FieldError>{errors.skill}</FieldError>}
        </Field>
        <Field className="gap-2">
          <FieldLabel htmlFor="routine-member">Quem executa</FieldLabel>
          <PlainSelect id="routine-member" value={draft.memberId} none="Decidir depois" options={members.map((m) => ({ value: m.id, label: `${m.name}, ${WORLD[m.world].one}` }))} onChange={(memberId) => patch({ memberId })} />
          {member && skill && !skill.memberIds.includes(member.id) && (
            <FieldDescription className="text-[13px]">{member.name} ainda não tem esta skill. Ela será atribuída ao salvar</FieldDescription>
          )}
        </Field>
        <Field className="gap-3" data-invalid={(tried && !!errors.days) || undefined}>
          <FieldLabel>Repete</FieldLabel>
          <Segmented label="Repetição" value={cadence.kind} onChange={setKind} options={[{ value: "daily", label: "Todo dia" }, { value: "weekly", label: "Na semana" }, { value: "monthly", label: "No mês" }]} />
          {cadence.kind === "weekly" && <WeekdayPicker label="Dias da semana" value={days} onChange={(d) => patch({ cadence: { kind: "weekly", days: d } })} />}
          {cadence.kind === "monthly" && (
            <>
              <div role="group" aria-label="Dias do mês" className="grid grid-cols-7 gap-1">
                {Array.from({ length: 31 }, (_, i) => i + 1).map((d) => {
                  const on = days.includes(d)
                  return (
                    <button key={d} type="button" aria-pressed={on} onClick={() => patch({ cadence: { kind: "monthly", days: on ? days.filter((x) => x !== d) : [...days, d] } })}
                      className={cn("h-8 rounded-md text-[13px] text-muted-foreground outline-none transition-colors hover:bg-foreground/5 focus-visible:ring-2 focus-visible:ring-ring/60", on && "bg-primary font-medium text-primary-foreground hover:bg-primary")}>
                      {d}
                    </button>
                  )
                })}
              </div>
              {days.some((d) => d > 28) && <FieldDescription className="text-[13px]">Em meses mais curtos, roda no último dia</FieldDescription>}
            </>
          )}
          {tried && errors.days && <FieldError>{errors.days}</FieldError>}
        </Field>
        <div className="grid grid-cols-[1fr_120px] gap-4">
          <Field className="gap-2" data-invalid={(tried && !!errors.times) || undefined}>
            <FieldLabel htmlFor="routine-time-0">Horário</FieldLabel>
            <div className="flex flex-col gap-2">
              {draft.times.map((t, i) => (
                <div key={i} className="flex gap-1">
                  <Input id={`routine-time-${i}`} aria-label={`Horário ${i + 1}`} type="time" value={t} onChange={(e) => patch({ times: draft.times.map((x, j) => (j === i ? e.target.value : x)) })} />
                  {draft.times.length > 1 && (
                    <Button type="button" variant="ghost" size="icon" aria-label={`Remover horário ${t}`} onClick={() => patch({ times: draft.times.filter((_, j) => j !== i) })}><XIcon /></Button>
                  )}
                </div>
              ))}
              {draft.times.length < 6 && (
                <Button type="button" variant="ghost" size="sm" className="w-fit text-muted-foreground"
                  onClick={() => patch({ times: [...draft.times, toTime(Math.min(1425, toMinutes(draft.times.at(-1) || "09:00") + 240))] })}>
                  <PlusIcon data-icon="inline-start" />
                  Outro horário
                </Button>
              )}
            </div>
            {tried && errors.times && <FieldError>{errors.times}</FieldError>}
          </Field>
          <Field className="gap-2" data-invalid={(tried && !!errors.minutes) || undefined}>
            <FieldLabel htmlFor="routine-minutes">Duração (min)</FieldLabel>
            <Input id="routine-minutes" type="number" inputMode="numeric" min={1} max={720} step={5} value={draft.minutes || ""} onChange={(e) => patch({ minutes: Number(e.target.value) })} />
            {tried && errors.minutes && <FieldError>{errors.minutes}</FieldError>}
          </Field>
        </div>
        {clash && member && (
          <p role="status" className="rounded-lg border border-[color-mix(in_oklab,var(--agent-0)_35%,transparent)] px-3 py-2.5 text-[13px] leading-5 text-muted-foreground">
            {clash.routine.id === draft.id
              ? "Dois horários desta rotina se sobrepõem"
              : `${member.name} já faz ${plan.skills.find((s) => s.id === clash.routine.skillId)?.name} às ${clash.time}. Você pode salvar assim ou mudar o horário`}
          </p>
        )}
        <Field className="gap-2">
          <FieldLabel htmlFor="routine-note">Observação</FieldLabel>
          <Input id="routine-note" value={draft.note} placeholder="Ex.: pular em feriado" maxLength={200} onChange={(e) => patch({ note: e.target.value })} />
        </Field>
        <Field orientation="horizontal">
          <FieldLabel htmlFor="routine-paused">Pausada</FieldLabel>
          <Switch id="routine-paused" checked={draft.paused} onCheckedChange={(paused) => patch({ paused })} />
        </Field>
        {valid && (
          <div className="flex items-start gap-3 rounded-lg bg-foreground/4 px-4 py-3">
            <span aria-hidden className="mt-1.5 size-2 shrink-0 rounded-full" style={{ background: memberColor(member) }} />
            <p className="leading-5">
              {describeRoutine(draft)}
              <span className="block text-[13px] text-muted-foreground">{next ? `Próxima vez ${relativeRun(next, now)}` : "Pausada, não vai rodar"}</span>
            </p>
          </div>
        )}
      </FieldGroup>
    </EditorShell>
  )
}
