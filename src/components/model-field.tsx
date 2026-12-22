import { CheckIcon, ChevronDownIcon, XIcon } from "lucide-react"
import { useState } from "react"

import { effortLevel, effortsFor, keepEffort, MODELS } from "@/lib/models"
import { EFFORTS, type Effort } from "@/lib/types"
import { cn } from "@/lib/utils"
import { Segmented } from "@/components/bits"
import { Button } from "@/components/ui/button"
import { Command, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command"
import { Field, FieldDescription, FieldLabel } from "@/components/ui/field"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"

/** Medidor de meia-volta: o ponteiro sobe do leve ao intenso. */
export function EffortGauge({ effort, className }: { effort: Effort; className?: string }) {
  const a = Math.PI * (1 - effortLevel(effort))
  return (
    <svg viewBox="0 0 16 11" aria-hidden className={cn("h-[11px] w-4 shrink-0", className)} fill="none" stroke="currentColor" strokeLinecap="round">
      <path d="M1.5 9.5A6.5 6.5 0 0 1 14.5 9.5" strokeWidth="1.3" opacity="0.4" />
      <path d={`M8 9.5L${(8 + 5 * Math.cos(a)).toFixed(2)} ${(9.5 - 5 * Math.sin(a)).toFixed(2)}`} strokeWidth="1.6" />
    </svg>
  )
}

interface Value { model: string; effort: Effort | "" }

export function ModelField({ model, effort, onChange }: Value & { onChange: (v: Value) => void }) {
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState("")
  const typed = query.trim()
  const listed = MODELS.some((g) => g.models.some((m) => m.name.toLowerCase() === typed.toLowerCase()))
  const pick = (next: string) => {
    onChange({ model: next, effort: keepEffort(next, effort) })
    setOpen(false)
  }
  const levels = effortsFor(model)
  return (
    <>
      <Field className="gap-2">
        <FieldLabel htmlFor="member-model">Modelo</FieldLabel>
        <div className="flex gap-1">
          <Popover open={open} onOpenChange={(o) => { setOpen(o); setQuery("") }}>
            <PopoverTrigger asChild>
              <Button id="member-model" type="button" variant="outline" role="combobox" aria-expanded={open} className="min-w-0 flex-1 justify-between px-3 font-normal">
                <span className={cn("truncate", !model && "text-muted-foreground")}>{model || "Ainda não decidi"}</span>
                <ChevronDownIcon className="text-faint" />
              </Button>
            </PopoverTrigger>
            <PopoverContent align="start" className="w-(--radix-popover-trigger-width) min-w-64 p-0">
              <Command>
                <CommandInput placeholder="Escolha ou escreva outro" value={query} onValueChange={setQuery} maxLength={60} />
                <CommandList className="max-h-64 thin-scroll">
                  {MODELS.map((g) => (
                    <CommandGroup key={g.maker} heading={g.maker}>
                      {g.models.map((m) => (
                        <CommandItem key={m.name} value={m.name} keywords={[g.maker]} onSelect={() => pick(m.name)}>
                          <span className="flex-1">{m.name}</span>
                          {m.name === model && <CheckIcon className="text-lume" />}
                        </CommandItem>
                      ))}
                    </CommandGroup>
                  ))}
                  {typed && !listed && <CommandGroup forceMount><CommandItem forceMount value={`usar ${typed}`} onSelect={() => pick(typed)}>Usar “{typed}”</CommandItem></CommandGroup>}
                </CommandList>
              </Command>
            </PopoverContent>
          </Popover>
          {model && <Button type="button" variant="ghost" size="icon" aria-label="Tirar modelo" onClick={() => onChange({ model: "", effort })}><XIcon /></Button>}
        </div>
      </Field>
      <Field className="gap-2">
        <FieldLabel>Nível de esforço</FieldLabel>
        <Segmented<Effort | "auto"> label="Nível de esforço" value={effort || "auto"} onChange={(v) => onChange({ model, effort: v === "auto" ? "" : v })} className="h-auto w-full flex-wrap *:flex-1 *:px-2"
          options={[{ value: "auto", label: "Padrão" }, ...levels.map((e) => ({ value: e, label: EFFORTS[e] }))]} />
        <FieldDescription className="text-[13px]">{effort ? `Nas plataformas aparece como ${effort}` : "Padrão deixa a plataforma decidir"}</FieldDescription>
      </Field>
    </>
  )
}
