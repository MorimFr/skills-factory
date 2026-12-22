import type { ReactNode } from "react"

import { WEEKDAYS } from "@/lib/schedule"
import { SKILL_STATUS_LABEL, STATUS_LABEL, memberColor, type Member, type Status } from "@/lib/types"
import { cn } from "@/lib/utils"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"

/** Inicial na cor de quem executa. Redonda para assistentes, quadrada para agentes. */
export function MemberMark({ member, size = "md" }: { member?: Member | null; size?: "sm" | "md" | "lg" | "xl" }) {
  const color = memberColor(member)
  const round = member?.world === "assistentes"
  return (
    <span
      aria-hidden
      className={cn(
        "grid shrink-0 place-items-center font-medium",
        size === "sm" && "size-5 text-[11px]",
        size === "md" && "size-7 text-[13px]",
        size === "lg" && "size-9 text-base",
        size === "xl" && "size-12 text-xl",
        round ? "rounded-full" : size === "sm" ? "rounded-[5px]" : "rounded-md"
      )}
      style={{ background: `color-mix(in oklab, ${color} 22%, var(--card))`, color }}
    >
      {member ? member.name.trim().charAt(0).toUpperCase() || "?" : "?"}
    </span>
  )
}

export const Dot = ({ color, className }: { color: string; className?: string }) => (
  <span aria-hidden className={cn("size-2 shrink-0 rounded-full", className)} style={{ background: color }} />
)

/** Três traços que vão se preenchendo: ideia, planejado, em uso. */
export function StatusTag({ status, skill, bare, className }: { status: Status; skill?: boolean; bare?: boolean; className?: string }) {
  const level = { ideia: 1, planejado: 2, "em-uso": 3 }[status]
  const label = (skill ? SKILL_STATUS_LABEL : STATUS_LABEL)[status]
  return (
    <span title={bare ? label : undefined} className={cn("inline-flex items-center gap-2 whitespace-nowrap text-[13px] text-muted-foreground", className)}>
      <span aria-hidden className="flex items-end gap-0.5">
        {[1, 2, 3].map((i) => (
          <span key={i} className={cn("h-2.5 w-0.5 rounded-full", i <= level ? "bg-foreground/80" : "bg-foreground/20")} />
        ))}
      </span>
      <span className={cn(bare && "sr-only")}>{label}</span>
    </span>
  )
}

export function StatusField({ value, onChange, skill }: { value: Status; onChange: (s: Status) => void; skill?: boolean }) {
  const labels = skill ? SKILL_STATUS_LABEL : STATUS_LABEL
  return <Segmented label="Estado" value={value} onChange={onChange} options={(Object.keys(labels) as Status[]).map((s) => ({ value: s, label: labels[s] }))} />
}

export function Segmented<T extends string>({ value, onChange, options, label, className }: {
  value: T
  onChange: (v: T) => void
  options: { value: T; label: ReactNode }[]
  label: string
  className?: string
}) {
  return (
    <ToggleGroup
      type="single"
      aria-label={label}
      value={value}
      onValueChange={(v) => v && onChange(v as T)}
      spacing={1}
      size="sm"
      className={cn("rounded-lg bg-foreground/5 p-1", className)}
    >
      {options.map((o) => (
        <ToggleGroupItem key={o.value} value={o.value} className="h-7 rounded-md px-3 text-muted-foreground">
          {o.label}
        </ToggleGroupItem>
      ))}
    </ToggleGroup>
  )
}

export function WeekdayPicker({ value, onChange, label }: { value: number[]; onChange: (d: number[]) => void; label: string }) {
  return (
    <ToggleGroup
      type="multiple"
      aria-label={label}
      value={value.map(String)}
      onValueChange={(v) => onChange(v.map(Number))}
      spacing={1}
      variant="outline"
      size="sm"
      className="w-full"
    >
      {WEEKDAYS.map((w) => (
        <ToggleGroupItem key={w.day} value={String(w.day)} aria-label={w.long} className="flex-1 px-0 text-muted-foreground">
          {w.short}
        </ToggleGroupItem>
      ))}
    </ToggleGroup>
  )
}

export function PageHeader({ title, meta, children }: { title: string; meta?: ReactNode; children?: ReactNode }) {
  return (
    <header className="flex min-h-16 shrink-0 flex-wrap items-center gap-x-4 gap-y-3 border-b px-4 py-3 md:px-6">
      <div className="mr-auto flex min-w-0 items-baseline gap-3">
        <h1 className="truncate text-xl font-medium">{title}</h1>
        {meta && <p className="truncate text-[13px] text-faint">{meta}</p>}
      </div>
      <div className="flex flex-wrap items-center gap-2">{children}</div>
    </header>
  )
}
