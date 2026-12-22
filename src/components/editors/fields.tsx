import { useState, type ReactNode } from "react"

import type { World } from "@/lib/types"
import { useWholePlan } from "@/lib/ui"
import { Checkbox } from "@/components/ui/checkbox"
import { Input } from "@/components/ui/input"
import { Select, SelectContent, SelectGroup, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"

const NONE = "__none"

export function PlainSelect({ id, value, options, none, onChange, invalid, placeholder }: {
  id: string
  value: string | null
  options: { value: string; label: string }[]
  /** Texto da opção vazia. Sem ele, a escolha é obrigatória. */
  none?: string
  onChange: (v: string | null) => void
  invalid?: boolean
  placeholder?: string
}) {
  return (
    <Select value={value ?? (none ? NONE : "")} onValueChange={(v) => v && onChange(v === NONE ? null : v)}>
      <SelectTrigger id={id} className="w-full" aria-invalid={invalid || undefined}>
        <SelectValue placeholder={placeholder} />
      </SelectTrigger>
      <SelectContent position="popper">
        <SelectGroup>
          {none && <SelectItem value={NONE}>{none}</SelectItem>}
          {options.map((o) => (
            <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>
          ))}
        </SelectGroup>
      </SelectContent>
    </Select>
  )
}

export function FolderSelect({ id, world, value, onChange }: { id: string; world: World; value: string | null; onChange: (v: string | null) => void }) {
  const { folders } = useWholePlan()
  return <PlainSelect id={id} value={value} none="Sem pasta" options={folders.filter((f) => f.world === world).map((f) => ({ value: f.id, label: f.name }))} onChange={onChange} />
}

/** Lista de marcar com busca quando fica longa. */
export function PickList({ items, value, onChange, label, empty }: {
  items: { id: string; name: string; lead?: ReactNode }[]
  value: string[]
  onChange: (v: string[]) => void
  label: string
  empty: string
}) {
  const [query, setQuery] = useState("")
  // Os marcados ao abrir vêm primeiro; a ordem não pula enquanto a pessoa escolhe.
  const [first] = useState(value)
  if (!items.length) return <p className="text-[13px] text-faint">{empty}</p>
  const shown = [...items.filter((i) => first.includes(i.id)), ...items.filter((i) => !first.includes(i.id))].filter((i) => i.name.toLowerCase().includes(query.toLowerCase()))
  return (
    <div role="group" aria-label={label} className="overflow-hidden rounded-lg border">
      {items.length > 7 && (
        <Input aria-label="Filtrar" placeholder="Filtrar" value={query} onChange={(e) => setQuery(e.target.value)} className="h-9 rounded-none border-0 border-b shadow-none focus-visible:ring-0" />
      )}
      <div className="max-h-48 overflow-y-auto p-1 thin-scroll">
        {shown.map((i) => (
          <label key={i.id} className="flex min-h-9 cursor-pointer items-center gap-2.5 rounded-md px-2 text-sm transition-colors hover:bg-foreground/5">
            <Checkbox checked={value.includes(i.id)} onCheckedChange={(c) => onChange(c ? [...value, i.id] : value.filter((x) => x !== i.id))} />
            {i.lead}
            <span className="min-w-0 truncate">{i.name}</span>
          </label>
        ))}
        {!shown.length && <p className="px-2 py-2 text-[13px] text-faint">Nada com esse nome</p>}
      </div>
    </div>
  )
}
