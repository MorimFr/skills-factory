import { CheckIcon, CopyIcon, DownloadIcon, UploadIcon } from "lucide-react"
import { useRef, useState } from "react"
import { toast } from "sonner"

import { fromBackup, toBackup } from "@/lib/backup"
import { examplePlan } from "@/lib/example"
import { isTime } from "@/lib/schedule"
import { storageWorks, usePlan } from "@/lib/store"
import { hosted } from "@/lib/sync"
import { count } from "@/lib/transfer"
import { emptyPlan, type Plan } from "@/lib/types"
import { resetView, useUI, useWholePlan, withUndo } from "@/lib/ui"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Field, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"

/** Dentro de outra página o navegador bloqueia downloads; ali valem copiar e colar. */
const embedded = window.self !== window.top
const summary = (p: Plan) =>
  `${count(p.members.length, "assistente ou agente", "assistentes e agentes")}, ${count(p.skills.length, "skill", "skills")} e ${count(p.routines.length, "rotina", "rotinas")}`

export function Settings() {
  const plan = useWholePlan()
  const { replace, saveProfile } = usePlan.getState()
  const [copied, setCopied] = useState(false)
  const [pasting, setPasting] = useState(false)
  const file = useRef<HTMLInputElement>(null)
  const close = () => useUI.setState({ settings: false })
  const filled = plan.members.length + plan.skills.length + plan.folders.length > 0

  const swap = (message: string, next: Plan, description?: string) => {
    withUndo(message, () => replace(next), description)
    resetView()
    close()
  }
  const restore = (text: string) => {
    try {
      const next = fromBackup(text)
      swap("Cópia restaurada", next, summary(next))
    } catch (e) {
      toast("Não deu para restaurar", { description: e instanceof Error ? e.message : undefined })
    }
  }
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(toBackup(plan))
      setCopied(true)
      setTimeout(() => setCopied(false), 1800)
    } catch {
      toast("O navegador não deixou copiar")
    }
  }
  const download = () => {
    const url = URL.createObjectURL(new Blob([toBackup(plan)], { type: "application/json" }))
    const d = new Date()
    const day = [d.getFullYear(), d.getMonth() + 1, d.getDate()].map((n) => String(n).padStart(2, "0")).join("-")
    Object.assign(document.createElement("a"), { href: url, download: `skills-factory-${day}.json` }).click()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
  }
  const time = (key: "start" | "end", label: string) => (
    <Field className="gap-2">
      <FieldLabel htmlFor={`profile-${key}`}>{label}</FieldLabel>
      <Input id={`profile-${key}`} type="time" value={plan.profile[key]} onChange={(e) => isTime(e.target.value) && saveProfile({ ...plan.profile, [key]: e.target.value })} />
    </Field>
  )

  return (
    <Dialog open onOpenChange={(o) => !o && close()}>
      <DialogContent className="flex max-h-[85dvh] flex-col gap-7 overflow-y-auto bg-popover thin-scroll sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="font-medium">Ajustes</DialogTitle>
          <DialogDescription className="sr-only">Expediente e dados do plano</DialogDescription>
        </DialogHeader>
        <section className="flex flex-col gap-3">
          <div>
            <h3 className="font-medium">Expediente</h3>
            <p className="mt-0.5 text-[13px] leading-5 text-muted-foreground">Aparece marcado no mostrador e nas réguas do dia</p>
          </div>
          <div className="grid grid-cols-2 gap-3">{time("start", "Começa")}{time("end", "Termina")}</div>
        </section>
        <section className="flex flex-col gap-3">
          <div>
            <h3 className="font-medium">Cópia de segurança</h3>
            <p className="mt-0.5 text-[13px] leading-5 text-muted-foreground">
              {hosted ? "O plano fica guardado no seu servidor e abre em todos os seus aparelhos. Baixe uma cópia para levar a outra instalação" : storageWorks ? "O plano fica guardado só neste navegador. Leve uma cópia para outro computador ou para não perder nada" : "Este navegador não está guardando os dados. Copie o plano antes de fechar a página"}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            {!embedded && <Button variant="secondary" onClick={download} disabled={!filled}><DownloadIcon data-icon="inline-start" />Baixar</Button>}
            <Button variant="secondary" onClick={copy} disabled={!filled}>{copied ? <CheckIcon data-icon="inline-start" /> : <CopyIcon data-icon="inline-start" />}{copied ? "Copiado" : "Copiar"}</Button>
            <Button variant="ghost" onClick={() => setPasting(!pasting)} aria-expanded={pasting}><UploadIcon data-icon="inline-start" />Restaurar</Button>
          </div>
          {pasting && (
            <div className="flex flex-col gap-3 rounded-lg border p-3">
              <input ref={file} type="file" accept="application/json,.json" hidden aria-label="Arquivo da cópia" onChange={async (e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) restore(await f.text()) }} />
              <Button variant="outline" size="sm" className="w-fit" onClick={() => file.current?.click()}>Escolher arquivo</Button>
              <Textarea aria-label="Cole a cópia aqui" placeholder="Ou cole a cópia aqui" rows={2} className="max-h-32 text-[13px]" value="" onChange={() => {}} onPaste={(e) => { e.preventDefault(); restore(e.clipboardData.getData("text")) }} />
            </div>
          )}
        </section>
        <section className="flex flex-wrap gap-2 border-t pt-5">
          <Button variant="ghost" size="sm" className="text-muted-foreground" onClick={() => swap("Exemplo aberto", examplePlan(), "Nomes e rotinas inventados")}>Abrir o exemplo</Button>
          <Button variant="ghost" size="sm" className="text-muted-foreground hover:text-destructive" disabled={!filled} onClick={() => swap("Plano apagado", { ...emptyPlan(), profile: plan.profile })}>Apagar tudo</Button>
        </section>
      </DialogContent>
    </Dialog>
  )
}
