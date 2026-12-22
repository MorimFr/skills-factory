import { CheckIcon, CopyIcon } from "lucide-react"
import { useMemo, useState } from "react"
import { toast } from "sonner"

import { memberSheet, planSheet } from "@/lib/transfer"
import { filterLabel, matches, useUI, useWholePlan, type Filter } from "@/lib/ui"
import { PlainSelect } from "@/components/editors/fields"
import { FilterMenu } from "@/components/filter-menu"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"

const QUESTIONS: Record<string, { label: string; text: string }> = {
  rotina: { label: "Que rotina ajudaria mais", text: "Com base no plano abaixo, que rotina deixaria tudo mais útil para mim? Diga a skill, o horário e quem executa, e explique por quê. Aponte também horários cheios ou vazios demais." },
  skill: { label: "Que skill criar agora", text: "Com base no plano abaixo, que skill nova eu deveria criar primeiro? Diga o que ela faz, como deve ser acionada (em um horário, quando eu pedir ou quando algo acontecer) e quem deveria executá-la." },
  quem: { label: "Quem deve executar cada skill", text: "Com base no plano abaixo, confira se cada skill está com quem faz mais sentido. Se alguma deveria mudar de mãos, ou se falta alguém para executá-la, diga quem e por quê." },
  equipe: { label: "Se a comunicação está boa", text: "Com base no plano abaixo, analise como os agentes se comunicam. Falta alguma entrega, consulta ou revisão? Há algum passo que ninguém confere?" },
}

/** O plano vira um texto para discutir com a IA que a pessoa já usa. */
export function Takeaway({ initial }: { initial: Filter }) {
  const plan = useWholePlan()
  const [filter, setFilter] = useState(initial)
  const [question, setQuestion] = useState<string | null>(initial.startsWith("m:") ? null : "rotina")
  const [copied, setCopied] = useState(false)
  const text = useMemo(() => {
    const one = plan.members.find((m) => filter === `m:${m.id}`)
    const sheet = one ? memberSheet(one, plan) : planSheet(filter === "all" ? "Meu plano" : filterLabel(filter, plan), plan.members.filter((m) => matches(filter, m)), plan)
    return question ? `${QUESTIONS[question].text}\n\n---\n\n${sheet}` : sheet
  }, [plan, filter, question])

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text)
      setCopied(true)
      setTimeout(() => setCopied(false), 1800)
    } catch {
      toast("O navegador não deixou copiar", { description: "Selecione o texto e use Ctrl C" })
    }
  }
  return (
    <Dialog open onOpenChange={(o) => !o && useUI.setState({ takeaway: null })}>
      <DialogContent className="flex max-h-[85dvh] flex-col gap-5 bg-popover sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle className="font-medium">Levar para sua IA</DialogTitle>
          <DialogDescription>Copie o plano como texto, com uma pergunta pronta, e converse com o modelo que você preferir</DialogDescription>
        </DialogHeader>
        <div className="flex flex-wrap items-center gap-3">
          <FilterMenu value={filter} onChange={setFilter} all="Plano inteiro" />
          <div className="min-w-56 flex-1"><PlainSelect id="takeaway-question" value={question} none="Só o plano, sem pergunta" options={Object.entries(QUESTIONS).map(([value, q]) => ({ value, label: q.label }))} onChange={setQuestion} /></div>
        </div>
        <pre tabIndex={0} aria-label="Texto para copiar" className="min-h-40 flex-1 overflow-auto rounded-lg border bg-background p-4 font-sans text-[13px] leading-5 whitespace-pre-wrap text-muted-foreground outline-none select-text focus-visible:ring-2 focus-visible:ring-ring/60 thin-scroll">{text}</pre>
        <Button className="w-fit" onClick={copy}>{copied ? <CheckIcon data-icon="inline-start" /> : <CopyIcon data-icon="inline-start" />}{copied ? "Copiado" : "Copiar"}</Button>
      </DialogContent>
    </Dialog>
  )
}
