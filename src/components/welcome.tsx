import { examplePlan } from "@/lib/example"
import { toTime } from "@/lib/schedule"
import { usePlan } from "@/lib/store"
import { emptyPlan } from "@/lib/types"
import { edit, go, useNow, useUI, withUndo } from "@/lib/ui"
import { Dial } from "@/components/dial"
import { Button } from "@/components/ui/button"

const noop = () => {}
const { profile } = emptyPlan()
const quiet = "rounded-sm text-muted-foreground underline decoration-foreground/25 underline-offset-4 outline-none transition-colors hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/60"

export function Welcome() {
  const now = useNow()
  const minute = now.getHours() * 60 + now.getMinutes()
  return (
    <div className="grid min-h-full items-center gap-10 px-6 py-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:gap-16 lg:px-12">
      <div className="max-w-xl lg:justify-self-end">
        <h1 className="text-3xl leading-[1.12] font-medium text-balance md:text-4xl">Planeje quem faz o quê, e a que horas</h1>
        <p className="mt-4 max-w-[52ch] text-base leading-6.5 text-muted-foreground">Desenhe seus assistentes pessoais e seus times de agentes, escolha as skills de cada um e veja o dia, a semana e o mês em um lugar só. Nada é criado fora daqui.</p>
        <div className="mt-8 flex flex-wrap gap-3">
          <Button size="lg" onClick={() => { go("assistentes"); edit({ type: "member", id: null, world: "assistentes" }) }}>Desenhar um assistente</Button>
          <Button size="lg" variant="secondary" onClick={() => { go("agentes"); edit({ type: "member", id: null, world: "agentes" }) }}>Desenhar um agente</Button>
        </div>
        <div className="mt-6 flex flex-wrap gap-x-6 gap-y-3">
          <button type="button" onClick={() => withUndo("Exemplo aberto", () => usePlan.getState().replace(examplePlan()), "Para começar do zero, use Ajustes")}
            className={quiet}>
            Abrir o plano de exemplo
          </button>
          <button type="button" onClick={() => useUI.setState({ importing: true })} className={quiet}>
            Importar skills que já tenho
          </button>
        </div>
      </div>
      <div className="w-full max-w-[520px] max-lg:mx-auto">
        <Dial occurrences={[]} members={[]} profile={profile} now={minute} dayKey="welcome" active={null} onActive={noop} onOpen={noop} labelOf={() => ""}>
          <span className="text-3xl leading-none font-medium sm:text-4xl">{toTime(minute)}</span>
          <span className="mt-1 text-[13px] text-muted-foreground">Nenhuma rotina ainda</span>
        </Dial>
      </div>
    </div>
  )
}
