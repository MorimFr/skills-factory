import { CheckIcon, PlusIcon, SendIcon } from "lucide-react"
import { useMemo, useState } from "react"

import { freeSpot } from "@/lib/layout"
import { occurrencesOn } from "@/lib/schedule"
import { uid, usePlan } from "@/lib/store"
import { linkNote } from "@/lib/transfer"
import { COLORS, LINK_KINDS, WORLD, type Link, type Member, type World } from "@/lib/types"
import { currentFolder, useUI, useDirty, useWholePlan, withUndo } from "@/lib/ui"
import { StatusField } from "@/components/bits"
import { LINK_ICONS, LinkForm } from "@/components/link-form"
import { ModelField } from "@/components/model-field"
import { DayRuler } from "@/components/ruler"
import { Button } from "@/components/ui/button"
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"

import { FolderSelect, PickList, PlainSelect } from "./fields"
import { EditorShell } from "./shell"

const TEXT: Record<World, { description: string; name: string; role: string; rolePh: string; mission: string; missionPh: string }> = {
  assistentes: {
    description: "Fala direto com você. Aqui é só o desenho dele, nada é criado de verdade",
    name: "Ex.: Bento", role: "No que ele ajuda", rolePh: "Ex.: agenda, prioridades e recados", mission: "Jeito de agir", missionPh: "Como deve falar com você e o que nunca deve fazer",
  },
  agentes: {
    description: "Tem uma função em um time. Aqui é só o desenho dele, nada é criado de verdade",
    name: "Ex.: Tomás", role: "Função", rolePh: "Ex.: pesquisa temas e fontes", mission: "Missão", missionPh: "O que ele deve garantir e o que nunca deve fazer",
  },
}

export function MemberEditor({ id, world }: { id: string | null; world: World }) {
  const plan = useWholePlan()
  const existing = plan.members.find((m) => m.id === id)
  const text = TEXT[world]
  const [draft, setDraft] = useState<Member>(
    () =>
      existing ?? {
        id: uid(), world, name: "", role: "", mission: "", platform: "", model: "", effort: "", status: "ideia", folderId: currentFolder(world),
        color: COLORS.map((_, c) => [c, plan.members.filter((m) => m.color === c).length]).sort((a, b) => a[1] - b[1])[0][0],
        ...freeSpot(plan.members, currentFolder(world)),
      }
  )
  const [skills, setSkills] = useState(() => plan.skills.filter((s) => s.memberIds.includes(draft.id)).map((s) => s.id))
  const dirty = useDirty([draft, skills])
  const [error, setError] = useState(false)
  const patch = (p: Partial<Member>) => setDraft((d) => ({ ...d, ...p }))
  const { saveMember, removeMember } = usePlan.getState()
  const date = useUI((s) => s.date)
  const blocks = useMemo(
    () =>
      occurrencesOn(plan.routines.filter((r) => r.memberId === draft.id), date).map((o) => ({
        key: o.key, start: o.start, minutes: o.routine.minutes, color: COLORS[draft.color % COLORS.length], label: `${o.time} ${plan.skills.find((s) => s.id === o.routine.skillId)?.name}`,
      })),
    [plan, draft.id, draft.color, date]
  )

  const save = () => {
    if (!draft.name.trim()) {
      setError(true)
      document.getElementById("member-name")?.focus()
      return false
    }
    const spot = !existing && draft.folderId !== currentFolder(world) ? freeSpot(plan.members, draft.folderId) : {}
    saveMember({ ...draft, name: draft.name.trim(), ...spot }, skills)
    return true
  }

  return (
    <EditorShell
      dirty={dirty}
      title={existing ? existing.name : WORLD[world].new}
      description={text.description}
      deleteLabel="Apagar"
      onDelete={existing && (() => withUndo(`${existing.name} apagado`, () => removeMember(existing.id), "As skills continuam na biblioteca"))}
      extra={existing && (
        <Button type="button" variant="secondary" onClick={() => save() && useUI.setState({ editor: null, takeaway: { filter: `m:${existing.id}` } })}>
          <SendIcon data-icon="inline-start" />
          Levar ficha
        </Button>
      )}
      onSave={save}
    >
      <FieldGroup className="gap-6">
        <Field data-invalid={error || undefined} className="gap-2">
          <FieldLabel htmlFor="member-name">Nome</FieldLabel>
          <Input id="member-name" autoFocus={!existing} value={draft.name} aria-invalid={error || undefined} placeholder={text.name} maxLength={60} onChange={(e) => { patch({ name: e.target.value }); setError(false) }} />
          {error && <FieldError>Dê um nome para reconhecer no plano</FieldError>}
        </Field>
        <Field className="gap-2">
          <FieldLabel htmlFor="member-role">{text.role}</FieldLabel>
          <Input id="member-role" value={draft.role} placeholder={text.rolePh} maxLength={120} onChange={(e) => patch({ role: e.target.value })} />
        </Field>
        <Field className="gap-2">
          <FieldLabel htmlFor="member-platform">Plataforma</FieldLabel>
          <Input id="member-platform" list="platforms" value={draft.platform} placeholder="Ainda não decidi" maxLength={60} onChange={(e) => patch({ platform: e.target.value })} />
          <datalist id="platforms">{["Claude", "Claude Duet", "dot do ChatGPT", "Paperclip", "OpenBot", "GrokBot"].map((p) => <option key={p} value={p} />)}</datalist>
          <FieldDescription className="text-[13px]">Campo livre: escreva qualquer uma</FieldDescription>
        </Field>
        {world === "agentes" && <ModelField model={draft.model} effort={draft.effort} onChange={patch} />}
        <Field className="gap-2">
          <FieldLabel htmlFor="member-mission">{text.mission}</FieldLabel>
          <Textarea id="member-mission" rows={3} value={draft.mission} placeholder={text.missionPh} onChange={(e) => patch({ mission: e.target.value })} />
        </Field>
        <Field className="gap-2">
          <FieldLabel>Skills da biblioteca</FieldLabel>
          <PickList empty="A biblioteca está vazia. Salve e crie a primeira em Skills" label="Skills" items={plan.skills.map((s) => ({ id: s.id, name: s.name }))} value={skills} onChange={setSkills} />
        </Field>
        {world === "agentes" && existing && <Links member={existing} />}
        <Field className="gap-2">
          <FieldLabel htmlFor="member-folder">Pasta</FieldLabel>
          <FolderSelect id="member-folder" world={world} value={draft.folderId} onChange={(folderId) => patch({ folderId })} />
        </Field>
        <Field className="gap-2">
          <FieldLabel>Estado</FieldLabel>
          <StatusField value={draft.status} onChange={(status) => patch({ status })} />
        </Field>
        <Field className="gap-2">
          <FieldLabel>Cor no mostrador</FieldLabel>
          <div role="radiogroup" aria-label="Cor no mostrador" className="flex gap-2">
            {COLORS.map((c, i) => (
              <button key={c} type="button" role="radio" aria-checked={draft.color === i} aria-label={`Cor ${i + 1}`} onClick={() => patch({ color: i })}
                className="grid size-8 place-items-center rounded-md text-background outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-popover" style={{ background: c }}>
                {draft.color === i && <CheckIcon className="size-4 [stroke-width:2.5]" />}
              </button>
            ))}
          </div>
        </Field>
        {blocks.length > 0 && (
          <Field className="gap-2">
            <FieldLabel>O dia dele</FieldLabel>
            <DayRuler blocks={blocks} profile={plan.profile} />
          </Field>
        )}
      </FieldGroup>
    </EditorShell>
  )
}

function Links({ member }: { member: Member }) {
  const plan = useWholePlan()
  const [open, setOpen] = useState<Link | null>(null)
  const [picking, setPicking] = useState(false)
  const mine = plan.links.filter((l) => l.from === member.id || l.to === member.id)
  const name = (id: string) => plan.members.find((m) => m.id === id)?.name
  const isNew = !!open && !plan.links.some((l) => l.id === open.id)
  return (
    <Field className="gap-2">
      <FieldLabel>Comunicação</FieldLabel>
      {open ? (
        <div className="rounded-lg border p-4"><LinkForm key={open.id} link={open} isNew={isNew} onDone={() => setOpen(null)} /></div>
      ) : (
        <>
          {mine.length > 0 && (
            <ul className="divide-y rounded-lg border">
              {mine.map((l) => {
                const Icon = LINK_ICONS[l.kind]
                const out = l.from === member.id
                return (
                  <li key={l.id}>
                    <button type="button" onClick={() => setOpen(l)} className="flex min-h-11 w-full items-start gap-3 px-3 py-2.5 text-left outline-none transition-colors hover:bg-foreground/5 focus-visible:ring-2 focus-visible:ring-ring/60">
                      <Icon className="mt-0.5 size-4 shrink-0 text-faint" />
                      <span className="min-w-0"><span className="block leading-5">{out ? LINK_KINDS[l.kind].label : LINK_KINDS[l.kind].reverse} {name(out ? l.to : l.from)}</span>{linkNote(l) && <span className="block text-[13px] leading-5 text-faint">{linkNote(l)}</span>}</span>
                    </button>
                  </li>
                )
              })}
            </ul>
          )}
          {picking ? (
            <PlainSelect id="link-with" value={null} placeholder="Com qual agente" options={plan.members.filter((m) => m.world === "agentes" && m.id !== member.id).map((m) => ({ value: m.id, label: m.name }))}
              onChange={(to) => { setPicking(false); if (to) setOpen({ id: uid(), from: member.id, to, kind: "entrega", what: "", when: "" }) }} />
          ) : (
            <Button type="button" variant="outline" size="sm" className="w-fit!" onClick={() => setPicking(true)}><PlusIcon data-icon="inline-start" />Ligar a outro agente</Button>
          )}
        </>
      )}
    </Field>
  )
}
