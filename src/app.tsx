import { FolderIcon, MoreHorizontalIcon, SearchIcon, SendIcon, SettingsIcon } from "lucide-react"
import { useState } from "react"

import { usePlan } from "@/lib/store"
import { useSync } from "@/lib/sync"
import { useUI, useWholePlan } from "@/lib/ui"
import { CommandMenu } from "@/components/command-menu"
import { Importer } from "@/components/importer"
import { MemberEditor } from "@/components/editors/member-editor"
import { RoutineEditor } from "@/components/editors/routine-editor"
import { SkillEditor } from "@/components/editors/skill-editor"
import { Conflict, SyncNotice } from "@/components/server"
import { Folders, Mark, MobileNav, Sidebar } from "@/components/sidebar"
import { Settings } from "@/components/settings"
import { Takeaway } from "@/components/takeaway"
import { Button } from "@/components/ui/button"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet"
import { Toaster } from "@/components/ui/sonner"
import { Welcome } from "@/components/welcome"
import { AgentsPage } from "@/pages/agents"
import { AssistantsPage } from "@/pages/assistants"
import { RoutinesPage, useCalendarKeys } from "@/pages/routines"
import { SkillsPage } from "@/pages/skills"

function MobileTop() {
  const [open, setOpen] = useState(false)
  const { section, scope } = useUI()
  const plan = useWholePlan()
  const world = section === "assistentes" || section === "agentes" ? section : null
  const label = world && (plan.folders.find((f) => f.id === scope[world])?.name ?? "Pastas")
  return (
    <div className="flex h-14 shrink-0 items-center gap-1 border-b bg-sidebar pr-2 pl-4 md:hidden">
      <Mark />
      <span className="mr-auto pl-1.5 font-medium">Skills Factory</span>
      {world && <Button variant="ghost" size="sm" onClick={() => setOpen(true)}><FolderIcon data-icon="inline-start" /><span className="max-w-28 truncate">{label}</span></Button>}
      <Button variant="ghost" size="icon" aria-label="Buscar" onClick={() => useUI.setState({ command: true })}><SearchIcon /></Button>
      <DropdownMenu>
        <DropdownMenuTrigger asChild><Button variant="ghost" size="icon" aria-label="Mais"><MoreHorizontalIcon /></Button></DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuItem onSelect={() => useUI.setState({ takeaway: { filter: "all" } })}><SendIcon />Levar para sua IA</DropdownMenuItem>
          <DropdownMenuItem onSelect={() => useUI.setState({ settings: true })}><SettingsIcon />Ajustes</DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      {world && (
        <Sheet open={open} onOpenChange={setOpen}>
          <SheetContent side="left" className="gap-0 bg-popover px-2.5">
            <SheetHeader className="px-2.5"><SheetTitle className="font-medium">Pastas de {world}</SheetTitle><SheetDescription className="sr-only">Escolha a pasta aberta</SheetDescription></SheetHeader>
            <Folders world={world} all onPick={() => setOpen(false)} />
          </SheetContent>
        </Sheet>
      )}
    </div>
  )
}

export function App() {
  const phase = useSync((s) => s.phase)
  return phase === "abrindo" ? null : <Planner />
}

function Planner() {
  const section = useUI((s) => s.section)
  const editor = useUI((s) => s.editor)
  const takeaway = useUI((s) => s.takeaway)
  const settings = useUI((s) => s.settings)
  const importing = useUI((s) => s.importing)
  const blank = usePlan((s) => !s.members.length && !s.skills.length && !s.folders.length)
  useCalendarKeys()

  return (
    <div className="flex h-full max-md:flex-col">
      <Sidebar />
      <MobileTop />
      <main className="flex min-h-0 min-w-0 flex-1 flex-col overflow-y-auto thin-scroll">
        <SyncNotice />
        {blank ? <Welcome /> : section === "rotinas" ? <RoutinesPage /> : section === "assistentes" ? <AssistantsPage /> : section === "agentes" ? <AgentsPage /> : <SkillsPage />}
      </main>
      <MobileNav />
      {editor?.type === "member" && <MemberEditor key={editor.id ?? "new"} id={editor.id} world={editor.world} />}
      {editor?.type === "skill" && <SkillEditor key={editor.id ?? "new"} id={editor.id} />}
      {editor?.type === "routine" && <RoutineEditor key={editor.id ?? "new"} id={editor.id} preset={editor.preset} />}
      {takeaway && <Takeaway initial={takeaway.filter} />}
      {settings && <Settings />}
      {importing && <Importer />}
      <CommandMenu />
      <Conflict />
      <Toaster position="top-center" offset={{ top: 12 }} mobileOffset={{ top: 8 }} />
    </div>
  )
}
