import { toMinutes } from "@/lib/schedule"
import type { Profile } from "@/lib/types"
import { cn } from "@/lib/utils"

export interface Block {
  key: string
  start: number
  minutes: number
  color: string
  label: string
  strong?: boolean
}

/** Régua de 24 horas: o mesmo trilho de minutos do mostrador, desenrolado. */
export function DayRuler({ blocks, profile, className }: { blocks: Block[]; profile: Profile; className?: string }) {
  const pct = (m: number) => `${(m / 1440) * 100}%`
  const start = toMinutes(profile.start)
  const span = Math.max(0, toMinutes(profile.end) - start)
  return (
    <div className={cn("select-none", className)} role="img" aria-label={blocks.length ? blocks.map((b) => b.label).join("; ") : "Nenhuma rotina neste dia"}>
      <div className="relative h-9 overflow-hidden rounded-md bg-foreground/4">
        <div className="absolute inset-y-0 bg-foreground/5" style={{ left: pct(start), width: pct(span) }} />
        {blocks.map((b) => (
          <div
            key={b.key}
            title={b.label}
            className="absolute rounded-[3px]"
            style={{
              left: pct(b.start),
              width: `max(${pct(b.minutes)}, 5px)`,
              top: b.strong ? 4 : 9,
              bottom: b.strong ? 4 : 9,
              background: b.color,
              opacity: b.strong === false ? 0.5 : 1,
            }}
          />
        ))}
      </div>
      <svg viewBox="0 0 960 8" preserveAspectRatio="none" className="mt-1 block h-2 w-full text-foreground/30" aria-hidden>
        {Array.from({ length: 97 }, (_, i) => (
          <line key={i} x1={i * 10} x2={i * 10} y1="0" y2={i % 12 === 0 ? 8 : i % 4 === 0 ? 5 : 3} stroke="currentColor" vectorEffect="non-scaling-stroke" />
        ))}
      </svg>
      <div className="relative mt-1 h-4 text-xs text-faint" aria-hidden>
        {[0, 6, 12, 18, 24].map((h) => (
          <span key={h} className="absolute" style={{ left: pct(h * 60), transform: `translateX(${h === 0 ? 0 : h === 24 ? -100 : -50}%)` }}>
            {String(h).padStart(2, "0")}h
          </span>
        ))}
      </div>
    </div>
  )
}
