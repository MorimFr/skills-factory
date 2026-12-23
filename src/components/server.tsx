import { solveConflict, useSync } from "@/lib/sync"
import { count } from "@/lib/transfer"
import type { Plan } from "@/lib/types"
import { useWholePlan } from "@/lib/ui"
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog"

/** Aparece só quando o que está na tela ainda não chegou ao servidor. Fica embaixo para não empurrar a tela, e o quadro com ela, quando a conexão oscila. */
export function SyncNotice() {
  const { offline, problem } = useSync()
  if (!offline && !problem) return null
  return (
    <p role="status" className="sticky bottom-0 z-20 order-last shrink-0 border-t bg-muted px-5 py-2.5 text-[13px] leading-5 text-muted-foreground">
      <span className="text-foreground">{problem ?? "Sem conexão com o servidor"}.</span> O que você mudar fica neste aparelho até dar para enviar
    </p>
  )
}

const summary = (p: Plan) => `${count(p.members.length, "assistente ou agente", "assistentes e agentes")}, ${count(p.skills.length, "skill", "skills")} e ${count(p.routines.length, "rotina", "rotinas")}`

export function Conflict() {
  const conflict = useSync((s) => s.conflict)
  const mine = useWholePlan()
  if (!conflict) return null
  return (
    <AlertDialog open>
      <AlertDialogContent className="bg-popover" onEscapeKeyDown={(e) => e.preventDefault()}>
        <AlertDialogHeader>
          <AlertDialogTitle className="text-base font-medium">O plano também mudou em outro aparelho</AlertDialogTitle>
          <AlertDialogDescription>Escolha qual continua. O que ficar de fora se perde</AlertDialogDescription>
        </AlertDialogHeader>
        <dl className="grid gap-3 text-sm">
          <div><dt className="text-muted-foreground">Neste aparelho</dt><dd>{summary(mine)}</dd></div>
          <div><dt className="text-muted-foreground">No outro</dt><dd>{summary(conflict.plan)}</dd></div>
        </dl>
        <AlertDialogFooter>
          <AlertDialogCancel onClick={() => solveConflict("outro")}>Usar o do outro</AlertDialogCancel>
          <AlertDialogAction onClick={() => solveConflict("este")}>Manter o deste</AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}
