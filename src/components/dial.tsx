import { useGSAP } from "@gsap/react"
import gsap from "gsap"
import { useMemo, useRef, type ReactNode } from "react"

import { toMinutes, type Occurrence } from "@/lib/schedule"
import { memberColor, type Member, type Profile } from "@/lib/types"
import { reducedMotion } from "@/lib/ui"

gsap.registerPlugin(useGSAP)

const C = 240
/** Meio-dia no alto, meia-noite embaixo: manhã sobe pela esquerda, noite desce pela direita. */
const angle = (minute: number) => minute / 4 + 180
const point = (minute: number, r: number) => {
  const a = ((angle(minute) - 90) * Math.PI) / 180
  return [C + r * Math.cos(a), C + r * Math.sin(a)] as const
}
const arc = (from: number, to: number, r: number) => {
  const [x1, y1] = point(from, r)
  const [x2, y2] = point(to, r)
  return `M${x1.toFixed(2)} ${y1.toFixed(2)}A${r} ${r} 0 ${to - from > 720 ? 1 : 0} 1 ${x2.toFixed(2)} ${y2.toFixed(2)}`
}

const OUTER = 214
const INNER = 104

interface Props {
  occurrences: Occurrence[]
  members: Member[]
  profile: Profile
  /** Minuto atual, só quando o dia mostrado é hoje. */
  now: number | null
  dayKey: string
  active: string | null
  onActive: (key: string | null) => void
  onOpen: (o: Occurrence) => void
  labelOf: (o: Occurrence) => string
  children: ReactNode
}

/** Mostrador de 24 horas. Cada anel é um assistente ou agente e cada arco, uma execução. */
export function Dial({ occurrences, members, profile, now, dayKey, active, onActive, onOpen, labelOf, children }: Props) {
  const root = useRef<SVGSVGElement>(null)
  const swept = useRef(false)

  // Agentes ocupam os anéis de fora, assistentes os de dentro, com um respiro entre os dois mundos.
  const rings = useMemo(() => {
    const rank = (id: string | null) => {
      const i = members.findIndex((m) => m.id === id)
      return i < 0 ? 2000 : members[i].world === "agentes" ? i : 1000 + i
    }
    const ids = [...new Set(occurrences.map((o) => o.routine.memberId))].sort((a, b) => rank(a) - rank(b))
    const split = ids.findIndex((id, i) => i > 0 && rank(ids[i - 1]) < 1000 && rank(id) >= 1000)
    const slots = ids.length - 1 + (split > 0 ? 0.7 : 0)
    const step = Math.min(19, (OUTER - 24 - INNER - 6) / Math.max(1, slots))
    return { step, radius: new Map(ids.map((id, i) => [id, OUTER - 24 - (i + (split > 0 && i >= split ? 0.7 : 0)) * step])) }
  }, [occurrences, members])
  const { step } = rings
  const width = Math.min(9, Math.max(4, step - 4))
  const radius = (id: string | null) => rings.radius.get(id)!

  // O ponteiro percorre o dia uma vez e os arcos acendem quando ele passa.
  useGSAP(
    () => {
      if (reducedMotion()) return
      const arcs = gsap.utils.toArray<SVGElement>("[data-arc]")
      const first = !swept.current
      swept.current = true
      const sweep = first && now !== null ? 1.1 : 0.35
      if (first && now !== null)
        gsap.from("[data-hand]", { rotation: angle(0), svgOrigin: `${C} ${C}`, duration: sweep, ease: "power3.out" })
      arcs.forEach((el) =>
        gsap.from(el, { opacity: 0, duration: 0.3, delay: (Number(el.dataset.arc) / 1440) * sweep, ease: "power2.out", clearProps: "opacity" })
      )
    },
    { scope: root, dependencies: [dayKey], revertOnUpdate: true }
  )

  const s = toMinutes(profile.start)
  const e = toMinutes(profile.end)

  return (
    <div className="relative mx-auto aspect-square w-full max-w-[560px]">
      <svg ref={root} viewBox="0 0 480 480" className="size-full" role="group" aria-label="Mostrador de 24 horas com as rotinas do dia">
        <circle cx={C} cy={C} r={OUTER + 24} fill="var(--card)" stroke="var(--border)" />
        <circle cx={C} cy={C} r={INNER - 14} fill="var(--background)" stroke="var(--border)" />

        {Array.from({ length: 288 }, (_, i) => {
          const m = i * 5
          const hour = m % 60 === 0
          const quarter = m % 15 === 0
          const [x1, y1] = point(m, OUTER + 2)
          const [x2, y2] = point(m, OUTER - (hour ? 7 : quarter ? 3 : 1))
          const inside = m >= s && m <= e
          return (
            <line key={m} x1={x1} y1={y1} x2={x2} y2={y2} stroke="var(--foreground)" strokeWidth={hour ? 1.4 : 0.8}
              opacity={(hour ? 0.75 : quarter ? 0.45 : 0.22) * (inside ? 1 : 0.6)} />
          )
        })}
        {Array.from({ length: 12 }, (_, i) => i * 2).map((h) => {
          const [x, y] = point(h * 60, OUTER + 13)
          return (
            <text key={h} x={x} y={y} textAnchor="middle" dominantBaseline="central" fontSize={h % 6 === 0 ? 13 : 11}
              fontWeight={h % 6 === 0 ? 500 : 400} fill={h % 6 === 0 ? "var(--foreground)" : "var(--faint)"}>
              {h}
            </text>
          )
        })}

        {e > s && <path d={arc(s, e, INNER - 7)} fill="none" stroke="var(--foreground)" strokeOpacity={0.28} strokeWidth={2} strokeLinecap="round" />}

        {[...rings.radius].map(([id, r]) => (
          <circle key={id ?? "none"} cx={C} cy={C} r={r} fill="none" stroke="var(--foreground)" strokeOpacity={0.07} />
        ))}

        {now !== null && (
          <g data-hand transform={`rotate(${angle(now)} ${C} ${C})`} style={{ pointerEvents: "none" }}>
            <line x1={C} x2={C} y1={C - INNER + 14} y2={C - OUTER + 8} stroke="var(--lume)" strokeWidth={1.75} strokeLinecap="round" />
            <circle cx={C} cy={C - INNER + 14} r={3.5} fill="var(--lume)" />
          </g>
        )}

        {occurrences.map((o) => {
          const member = members.find((m) => m.id === o.routine.memberId)
          const r = radius(o.routine.memberId)
          const len = Math.max(o.routine.minutes, 9)
          const dim = active !== null && active !== o.key
          return (
            <g key={o.key} data-arc={o.start} role="button" tabIndex={0} aria-label={labelOf(o)} className="cursor-pointer outline-none [&:focus-visible>path:last-child]:stroke-lume"
              onPointerEnter={() => onActive(o.key)} onPointerLeave={() => onActive(null)} onFocus={() => onActive(o.key)} onBlur={() => onActive(null)}
              onClick={() => onOpen(o)} onKeyDown={(ev) => (ev.key === "Enter" || ev.key === " ") && (ev.preventDefault(), onOpen(o))}>
              <path d={arc(o.start - 6, o.start + len + 6, r)} fill="none" stroke="transparent" strokeWidth={Math.max(step, 14)} />
              <path d={arc(o.start, o.start + len, r)} fill="none" stroke={memberColor(member)} strokeLinecap="round" strokeWidth={active === o.key ? width + 3 : width}
                style={{ opacity: dim ? 0.35 : 1, transition: "opacity 160ms var(--ease), stroke-width 160ms var(--ease)" }} />
            </g>
          )
        })}
      </svg>
      <div className="pointer-events-none absolute inset-0 grid place-items-center">
        <div className="flex aspect-square w-[35%] flex-col items-center justify-center gap-1 text-center">{children}</div>
      </div>
    </div>
  )
}
