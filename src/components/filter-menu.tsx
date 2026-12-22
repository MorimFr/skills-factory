import { CheckIcon, ChevronDownIcon, FolderIcon, ListFilterIcon } from "lucide-react"
import type { ReactNode } from "react"

import type { World } from "@/lib/types"
import { filterLabel, useWholePlan, type Filter } from "@/lib/ui"
import { MemberMark } from "@/components/bits"
import { Button } from "@/components/ui/button"
import { DropdownMenu, DropdownMenuContent, DropdownMenuGroup, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"

/** Recorte por mundo, pasta ou uma pessoa só. */
export function FilterMenu({ value, onChange, all = "Todos" }: { value: Filter; onChange: (f: Filter) => void; all?: string }) {
  const plan = useWholePlan()
  const item = (filter: Filter, label: string, icon?: ReactNode, deep?: boolean) => (
    <DropdownMenuItem key={filter} onSelect={() => onChange(filter)} className={deep ? "pl-6" : undefined}>
      {icon}
      <span className="min-w-0 flex-1 truncate">{label}</span>
      {value === filter && <CheckIcon className="text-lume" />}
    </DropdownMenuItem>
  )
  const world = (w: World, label: string) => {
    const members = plan.members.filter((m) => m.world === w)
    if (!members.length) return null
    const groups = [...plan.folders.filter((f) => f.world === w), null]
    return (
      <>
        <DropdownMenuSeparator />
        <DropdownMenuGroup>
          <DropdownMenuLabel className="sr-only">{label}</DropdownMenuLabel>
          {item(`w:${w}`, `Só ${label.toLowerCase()}`)}
          {groups.map((f) => {
            const mine = members.filter((m) => m.folderId === (f?.id ?? null))
            return [f && mine.length > 0 && item(`f:${f.id}`, f.name, <FolderIcon />), ...mine.map((m) => item(`m:${m.id}`, m.name, <MemberMark member={m} size="sm" />, !!f))]
          })}
        </DropdownMenuGroup>
      </>
    )
  }
  const label = value === "all" ? all : filterLabel(value, plan)
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="outline" aria-label={`Mostrar: ${label}`} className="max-w-48">
          <ListFilterIcon data-icon="inline-start" />
          <span className="truncate">{label}</span>
          <ChevronDownIcon data-icon="inline-end" className="text-faint" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="max-h-[70dvh] w-56 overflow-y-auto thin-scroll">
        <DropdownMenuGroup>{item("all", all)}</DropdownMenuGroup>
        {world("assistentes", "Assistentes")}
        {world("agentes", "Agentes")}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
