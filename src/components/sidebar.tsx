import {
  BotIcon, CalendarClockIcon, CopyIcon, FolderIcon, FolderPlusIcon, MessageCircleIcon, MoreHorizontalIcon, PencilIcon, SearchIcon, SendIcon, SettingsIcon, ShapesIcon, Trash2Icon,
} from "lucide-react"
import { useState, type ReactNode } from "react"
import { toast } from "sonner"

import { uid, usePlan, type Scope } from "@/lib/store"
import { WORLD, type World } from "@/lib/types"
import { go, openFolder, useUI, useWholePlan, withUndo, type Section } from "@/lib/ui"
import { cn } from "@/lib/utils"
import { Button } from "@/components/ui/button"
import { DropdownMenu, DropdownMenuContent, DropdownMenuGroup, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { Input } from "@/components/ui/input"
import { Kbd } from "@/components/ui/kbd"

export const NAV: { id: Section; label: string; icon: typeof BotIcon }[] = [
  { id: "rotinas", label: "Rotinas", icon: CalendarClockIcon },
  { id: "assistentes", label: "Assistentes", icon: MessageCircleIcon },
  { id: "agentes", label: "Agentes", icon: BotIcon },
  { id: "skills", label: "Skills", icon: ShapesIcon },
]

export const Mark = ({ className }: { className?: string }) => (
  <svg viewBox="0 0 24 24" className={cn("size-6", className)} aria-hidden fill="none" strokeLinecap="round">
    {Array.from({ length: 12 }, (_, i) => (
      <path key={i} d={i % 3 === 0 ? "M12 2v3.2" : "M12 2v1.6"} transform={`rotate(${i * 30} 12 12)`} stroke="var(--foreground)" strokeOpacity={i % 3 === 0 ? 1 : 0.5} strokeWidth="1.4" />
    ))}
    <path d="M12 12l4-4.4" stroke="var(--lume)" strokeWidth="1.8" />
  </svg>
)

const row = "flex h-9 w-full items-center gap-2.5 rounded-md px-2.5 text-left text-sm outline-none transition-colors duration-150 hover:bg-foreground/5 focus-visible:ring-2 focus-visible:ring-ring/60"

function NavRow({ active, icon, label, end, onClick, className }: { active: boolean; icon?: ReactNode; label: string; end?: ReactNode; onClick: () => void; className?: string }) {
  return (
    <button type="button" onClick={onClick} aria-current={active ? "page" : undefined}
      className={cn(row, "text-muted-foreground [&_svg]:size-4 [&_svg]:shrink-0", active && "bg-foreground/8 text-foreground hover:bg-foreground/8", className)}>
      {icon}
      <span className="min-w-0 flex-1 truncate">{label}</span>
      {end}
    </button>
  )
}

const Count = ({ children }: { children: ReactNode }) => <span className="text-xs text-faint">{children}</span>

function NameInput({ initial, onDone }: { initial: string; onDone: (name: string | null) => void }) {
  const [name, setName] = useState(initial)
  const finish = () => onDone(name.trim() || null)
  return (
    <Input autoFocus aria-label="Nome da pasta" placeholder="Nome da pasta" value={name} maxLength={40} className="h-9"
      onChange={(e) => setName(e.target.value)} onFocus={(e) => e.target.select()} onBlur={finish}
      onKeyDown={(e) => {
        if (e.key === "Enter") finish()
        if (e.key === "Escape") onDone(null)
      }} />
  )
}

/** Pastas de um dos dois mundos. */
export function Folders({ world, onPick, all }: { world: World; onPick?: () => void; all?: boolean }) {
  const plan = useWholePlan()
  const active = useUI((s) => (s.section === world ? s.scope[world] : null))
  const [editing, setEditing] = useState<string | null>(null)
  const { saveFolder, removeFolder, duplicateFolder } = usePlan.getState()
  const pick = (s: Scope) => {
    openFolder(world, s)
    onPick?.()
  }
  const size = (id: string | null) => plan.members.filter((m) => m.world === world && m.folderId === id).length
  const folders = plan.folders.filter((f) => f.world === world)

  return (
    <div className={cn("flex flex-col gap-0.5", !all && "ml-[18px] border-l pl-2")}>
      {all && <NavRow active={active === "all"} icon={<FolderIcon />} label="Todas" onClick={() => pick("all")} />}
      {folders.map((f) =>
        editing === f.id ? (
          <NameInput key={f.id} initial={f.name} onDone={(name) => { if (name) saveFolder({ ...f, name }); setEditing(null) }} />
        ) : (
          <div key={f.id} className="group/folder relative">
            <NavRow active={active === f.id} icon={<FolderIcon />} label={f.name} onClick={() => pick(f.id)}
              end={<span className="transition-opacity group-focus-within/folder:opacity-0 group-hover/folder:opacity-0 max-md:mr-8"><Count>{size(f.id)}</Count></span>} />
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="ghost" size="icon-sm" aria-label={`Opções da pasta ${f.name}`}
                  className="absolute top-1 right-1 size-7 text-muted-foreground opacity-0 group-hover/folder:opacity-100 focus-visible:opacity-100 data-[state=open]:opacity-100 max-md:opacity-100">
                  <MoreHorizontalIcon />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="start" onCloseAutoFocus={(e) => e.preventDefault()}>
                <DropdownMenuGroup>
                  <DropdownMenuItem onSelect={() => setTimeout(() => setEditing(f.id))}><PencilIcon />Renomear</DropdownMenuItem>
                  <DropdownMenuItem onSelect={() => {
                    let id = ""
                    withUndo(`${f.name} duplicada`, () => { id = duplicateFolder(f.id) }, "Teste outro cenário sem mexer no original")
                    openFolder(world, id)
                  }}><CopyIcon />Duplicar como cenário</DropdownMenuItem>
                </DropdownMenuGroup>
                <DropdownMenuSeparator />
                <DropdownMenuGroup>
                  <DropdownMenuItem variant="destructive" onSelect={() => {
                    if (active === f.id) openFolder(world, "all")
                    withUndo(`Pasta ${f.name} apagada`, () => removeFolder(f.id), "O que estava nela foi para Sem pasta")
                  }}><Trash2Icon />Apagar pasta</DropdownMenuItem>
                </DropdownMenuGroup>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        )
      )}
      {folders.length > 0 && size(null) > 0 && <NavRow active={active === "none"} icon={<FolderIcon />} label="Sem pasta" onClick={() => pick("none")} end={<Count>{size(null)}</Count>} />}
      {editing === "new" ? (
        <NameInput initial="" onDone={(name) => {
          setEditing(null)
          if (!name) return
          const id = uid()
          saveFolder({ id, name, world })
          pick(id)
          toast(`Pasta ${name} criada`, { description: `${WORLD[world].many === "agentes" ? "Os agentes criados" : "Os assistentes criados"} com ela aberta já nascem aqui` })
        }} />
      ) : (
        <button type="button" onClick={() => setEditing("new")} className={cn(row, "text-faint hover:text-muted-foreground [&_svg]:size-4")}><FolderPlusIcon />Nova pasta</button>
      )}
    </div>
  )
}

export function Sidebar() {
  const section = useUI((s) => s.section)
  const scope = useUI((s) => s.scope)
  const setUI = useUI((s) => s.set)
  const plan = useWholePlan()
  const counts: Record<Section, number> = {
    rotinas: plan.routines.length,
    assistentes: plan.members.filter((m) => m.world === "assistentes").length,
    agentes: plan.members.filter((m) => m.world === "agentes").length,
    skills: plan.skills.length,
  }
  return (
    <aside className="hidden w-64 shrink-0 flex-col border-r bg-sidebar md:flex">
      <div className="flex h-16 items-center gap-2.5 px-5">
        <Mark />
        <span className="text-base font-medium">Skills Factory</span>
      </div>
      <div className="flex min-h-0 flex-1 flex-col gap-6 overflow-y-auto px-2.5 pb-4 thin-scroll">
        <button type="button" onClick={() => setUI({ command: true })} className={cn(row, "border bg-foreground/3 text-faint [&_svg]:size-4")}>
          <SearchIcon />
          <span className="flex-1">Buscar</span>
          <Kbd>Ctrl K</Kbd>
        </button>
        <nav aria-label="Seções" className="flex flex-col gap-0.5">
          {NAV.map(({ id, label, icon: Icon }) => {
            const world = id === "agentes" || id === "assistentes" ? id : null
            return (
              <div key={id} className={cn("flex flex-col gap-0.5", world && "pb-2")}>
                <NavRow active={section === id && (!world || scope[world] === "all")} icon={<Icon />} label={label} onClick={() => (world ? openFolder(world, "all") : go(id))}
                  end={counts[id] > 0 && <Count>{counts[id]}</Count>} className={section === id ? "text-foreground" : undefined} />
                {world && <Folders world={world} />}
              </div>
            )
          })}
        </nav>
      </div>
      <div className="border-t p-2.5">
        <NavRow active={false} icon={<SendIcon />} label="Levar para sua IA" onClick={() => setUI({ takeaway: { filter: "all" } })} />
        <NavRow active={false} icon={<SettingsIcon />} label="Ajustes" onClick={() => setUI({ settings: true })} />
      </div>
    </aside>
  )
}

export function MobileNav() {
  const section = useUI((s) => s.section)
  return (
    <nav aria-label="Seções" className="grid shrink-0 grid-cols-4 border-t bg-sidebar md:hidden">
      {NAV.map(({ id, label, icon: Icon }) => (
        <button key={id} type="button" onClick={() => go(id)} aria-current={section === id ? "page" : undefined}
          className={cn("flex h-14 flex-col items-center justify-center gap-1 text-xs text-faint", section === id && "text-foreground")}>
          <Icon className={cn("size-5", section === id && "text-lume")} />
          {label}
        </button>
      ))}
    </nav>
  )
}
