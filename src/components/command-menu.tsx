import { CalendarPlusIcon, FolderInputIcon, PlusIcon, SendIcon, SettingsIcon } from "lucide-react"
import { useEffect } from "react"

import { edit, go, useUI, useWholePlan } from "@/lib/ui"
import { MemberMark } from "@/components/bits"
import { NAV } from "@/components/sidebar"
import { CommandDialog, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command"

export function CommandMenu() {
  const open = useUI((s) => s.command)
  const plan = useWholePlan()
  useEffect(() => {
    const on = (e: KeyboardEvent) => {
      if (e.key.toLowerCase() !== "k" || !(e.metaKey || e.ctrlKey)) return
      e.preventDefault()
      const s = useUI.getState()
      if (!s.editor && !s.takeaway && !s.settings && !s.importing) s.set({ command: !s.command })
    }
    addEventListener("keydown", on)
    return () => removeEventListener("keydown", on)
  }, [])
  const run = (f: () => void) => () => {
    useUI.setState({ command: false })
    f()
  }
  return (
    <CommandDialog open={open} onOpenChange={(command) => useUI.setState({ command })} title="Buscar" description="Encontre assistentes, agentes, skills e ações">
      <CommandInput placeholder="Assistente, agente, skill ou ação" />
      <CommandList>
        <CommandEmpty>Nada encontrado</CommandEmpty>
        <CommandGroup heading="Criar">
          <CommandItem onSelect={run(() => edit({ type: "member", id: null, world: "assistentes" }))}><PlusIcon />Novo assistente</CommandItem>
          <CommandItem onSelect={run(() => edit({ type: "member", id: null, world: "agentes" }))}><PlusIcon />Novo agente</CommandItem>
          <CommandItem onSelect={run(() => edit({ type: "skill", id: null }))}><PlusIcon />Nova skill</CommandItem>
          <CommandItem onSelect={run(() => useUI.setState({ importing: true }))}><FolderInputIcon />Importar skills</CommandItem>
          <CommandItem onSelect={run(() => edit({ type: "routine", id: null }))}><CalendarPlusIcon />Nova rotina</CommandItem>
        </CommandGroup>
        <CommandGroup heading="Ir para">
          {NAV.map(({ id, label, icon: Icon }) => <CommandItem key={id} onSelect={run(() => go(id))}><Icon />{label}</CommandItem>)}
          <CommandItem onSelect={run(() => useUI.setState({ takeaway: { filter: "all" } }))}><SendIcon />Levar para sua IA</CommandItem>
          <CommandItem onSelect={run(() => useUI.setState({ settings: true }))}><SettingsIcon />Ajustes</CommandItem>
        </CommandGroup>
        {(["assistentes", "agentes"] as const).map((world) => {
          const list = plan.members.filter((m) => m.world === world)
          return list.length > 0 && (
            <CommandGroup key={world} heading={world === "agentes" ? "Agentes" : "Assistentes"}>
              {list.map((m) => <CommandItem key={m.id} value={`${world} ${m.name} ${m.role} ${m.id}`} onSelect={run(() => edit({ type: "member", id: m.id, world }))}><MemberMark member={m} size="sm" />{m.name}<span className="truncate text-faint">{m.role}</span></CommandItem>)}
            </CommandGroup>
          )
        })}
        {plan.skills.length > 0 && (
          <CommandGroup heading="Skills">
            {plan.skills.map((s) => <CommandItem key={s.id} value={`skill ${s.name} ${s.id}`} onSelect={run(() => edit({ type: "skill", id: s.id }))}>{s.name}</CommandItem>)}
          </CommandGroup>
        )}
      </CommandList>
    </CommandDialog>
  )
}
