import { CalendarClockIcon, Link2Icon } from "lucide-react"
import { memo, type PointerEvent, type RefObject } from "react"

import { NODE_H, NODE_W } from "@/lib/layout"
import { shortModel } from "@/lib/models"
import { count } from "@/lib/transfer"
import { EFFORTS, type Member, type Skill } from "@/lib/types"
import { cn } from "@/lib/utils"
import { MemberMark, StatusTag } from "@/components/bits"
import { EffortGauge } from "@/components/model-field"

export const SKILL_TYPE = "application/x-skill"

export interface CardActions {
  drag: (e: PointerEvent, a: Member) => void
  open: (a: Member) => void
  nudge: (a: Member, dx: number, dy: number) => void
  link: (e: PointerEvent, a: Member) => void
  linkByKey: (a: Member) => void
  hover: (id: string | null) => void
  skillOver: (id: string | null) => void
  give: (skillId: string, a: Member) => void
}

/** O que o cartão mostra além do próprio agente. */
export interface CardInfo { skills: Skill[]; next: string | null }

interface Props {
  agent: Member
  info: CardInfo
  x: number
  y: number
  lifted: boolean
  /** Uma skill ou ligação vai cair aqui. */
  target: boolean
  /** A ligação em andamento sai daqui. */
  source: boolean
  aiming: boolean
  /** Sempre o mesmo objeto, para o cartão só ser refeito quando algo nele muda. */
  act: RefObject<CardActions>
}

const ARROWS: Record<string, [number, number]> = { ArrowLeft: [-16, 0], ArrowRight: [16, 0], ArrowUp: [0, -16], ArrowDown: [0, 16] }

export const AgentCard = memo(function AgentCard({ agent: a, info: { skills, next }, x, y, lifted, target, source, aiming, act }: Props) {
  return (
    <article data-agent={a.id} style={{ width: NODE_W, height: NODE_H, transform: `translate(${x}px,${y}px)` }}
      className={cn("absolute top-0 left-0 rounded-xl border border-foreground/10 bg-popover transition-[border-color,background-color,box-shadow] duration-150 hover:border-foreground/20", lifted && "z-10 border-foreground/20 shadow-xl shadow-black/40 will-change-transform", (target || source) && "border-lume hover:border-lume", target && "bg-secondary", aiming && !source && "hover:border-lume")}
      onPointerEnter={() => act.current.hover(a.id)} onPointerLeave={() => act.current.hover(null)}
      onDragOver={(e) => { if (e.dataTransfer.types.includes(SKILL_TYPE)) { e.preventDefault(); act.current.skillOver(a.id) } }}
      onDragLeave={(e) => !e.currentTarget.contains(e.relatedTarget as Node) && act.current.skillOver(null)}
      onDrop={(e) => { e.preventDefault(); act.current.skillOver(null); act.current.give(e.dataTransfer.getData(SKILL_TYPE), a) }}>
      <button type="button" onPointerDown={(e) => act.current.drag(e, a)} onClick={() => act.current.open(a)}
        onKeyDown={(e) => {
          const d = ARROWS[e.key]
          if (d) { e.preventDefault(); act.current.nudge(a, ...d) }
        }}
        aria-label={`${a.name}, ${count(skills.length, "skill", "skills")}. Enter abre, setas movem`}
        className={cn("flex size-full touch-none flex-col rounded-xl text-left outline-none focus-visible:ring-2 focus-visible:ring-ring", aiming ? "cursor-crosshair" : "cursor-grab active:cursor-grabbing")}>
        <span className="flex w-full items-center gap-3 px-4 pt-4 pb-3">
          <MemberMark member={a} size="lg" />
          <span className="min-w-0 flex-1 pr-8">
            <span className="block truncate text-base leading-5 font-medium">{a.name}</span>
            <span className="block truncate text-[13px] leading-4.5 text-faint">{a.role || "Função a definir"}</span>
          </span>
        </span>
        <span className="flex w-full flex-1 flex-col px-4 leading-5">
          {skills.slice(0, skills.length > 3 ? 2 : 3).map((s) => <span key={s.id} className="truncate text-muted-foreground">{s.name}</span>)}
          {skills.length > 3 && <span className="text-faint">mais {skills.length - 2}</span>}
          {!skills.length && <span className="text-faint">Solte uma skill aqui</span>}
        </span>
        <span className="flex w-full items-center gap-3 px-4 pt-2 pb-2.5 text-[13px] leading-5">
          {a.model || a.effort ? (
            <>
              <span className="min-w-0 flex-1 truncate text-foreground/90" title={a.model || undefined}>{shortModel(a.model) || "Modelo a definir"}</span>
              {a.effort && <span className="flex shrink-0 items-center gap-1.5 text-muted-foreground" title={`Esforço ${EFFORTS[a.effort].toLowerCase()}`}><EffortGauge effort={a.effort} />{EFFORTS[a.effort]}</span>}
            </>
          ) : <span className="text-faint">Modelo a definir</span>}
        </span>
        <span className="flex h-10 w-full items-center gap-2 border-t px-4 text-[13px] text-muted-foreground">
          <CalendarClockIcon className="size-3.5 shrink-0 text-faint" />
          <span className={cn("min-w-0 flex-1 truncate", !next && "text-faint")}>{next ?? "Sem rotina"}</span>
          <StatusTag status={a.status} bare />
        </span>
      </button>
      <button type="button" onPointerDown={(e) => act.current.link(e, a)} onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && (e.preventDefault(), act.current.linkByKey(a))}
        title="Ligar a outro agente" aria-label={`Ligar ${a.name} a outro agente`}
        className={cn("absolute top-3 right-3 grid size-8 cursor-crosshair touch-none place-items-center rounded-md text-faint outline-none transition-colors hover:bg-foreground/8 hover:text-lume focus-visible:ring-2 focus-visible:ring-ring", source && "text-lume")}>
        <Link2Icon className="size-4" />
      </button>
    </article>
  )
})
