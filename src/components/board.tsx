import gsap from "gsap"
import { GripVerticalIcon, MaximizeIcon, MinusIcon, NetworkIcon, PlusIcon } from "lucide-react"
import { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type FocusEvent, type PointerEvent as RPointerEvent } from "react"

import { NODE_H, NODE_W, onBoard, routeLinks, toStored } from "@/lib/layout"
import { describeRoutine, nextRun, relativeRun } from "@/lib/schedule"
import { inScope, uid, usePlan } from "@/lib/store"
import { count, linkNote } from "@/lib/transfer"
import { LINK_KINDS, type Link, type LinkKind, type Member, type Plan, type Skill } from "@/lib/types"
import { edit, openFolder, reducedMotion, useNow, useUI, useWholePlan, withUndo } from "@/lib/ui"
import { cn } from "@/lib/utils"
import { AgentCard, SKILL_TYPE, type CardActions, type CardInfo } from "@/components/agent-card"
import { MemberMark } from "@/components/bits"
import { LINK_ICONS, LinkForm } from "@/components/link-form"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog"
import { Popover, PopoverAnchor, PopoverContent } from "@/components/ui/popover"

const KINDS = Object.keys(LINK_KINDS) as LinkKind[]
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v))
type Point = { x: number; y: number }
type View = Point & { k: number }
type Pos = Record<string, Point>
/** Como um gesto terminou: soltou, o soltar se perdeu (menu, troca de janela) ou um segundo dedo fez dele uma pinça. */
type End = "solto" | "perdido" | "pinca"

/** Centro e abertura dos contatos: um só move o quadro, dois também aproximam. */
const grip = (contacts: Map<number, Point>) => {
  const [a, b = a] = contacts.values()
  return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, spread: Math.hypot(a.x - b.x, a.y - b.y) }
}

/** Cada tipo tem um traço próprio, para ler o quadro sem depender de cor. */
const STROKE: Record<LinkKind, { width: number; dash?: string; opacity: number; arrow: boolean }> = {
  responde: { width: 1.25, opacity: 0.34, arrow: false },
  entrega: { width: 1.75, opacity: 0.75, arrow: true },
  consulta: { width: 1.75, dash: "6 5", opacity: 0.65, arrow: true },
  revisa: { width: 2.25, dash: "0.1 6", opacity: 0.8, arrow: true },
}

const Stroke = ({ kind }: { kind: LinkKind }) => (
  <svg width="28" height="8" aria-hidden className="shrink-0">
    <path d={STROKE[kind].arrow ? "M1 4H20" : "M1 4H27"} stroke="currentColor" strokeWidth={STROKE[kind].width} strokeDasharray={STROKE[kind].dash} strokeLinecap="round" />
    {STROKE[kind].arrow && <path d="M21 0.8L27 4L21 7.2Z" fill="currentColor" />}
  </svg>
)

export function Board() {
  const plan = useWholePlan()
  const scope = useUI((s) => s.scope.agentes)
  const now = useNow()
  const box = useRef<HTMLDivElement>(null)
  const layer = useRef<HTMLDivElement>(null)
  /** Fora do estado do React: mover o quadro não refaz os cartões. */
  const view = useRef<View>({ x: 0, y: 0, k: 1 })
  const [scale, setScale] = useState(1)
  /** Posições provisórias durante o arraste e a organização automática. */
  const [live, setLive] = useState<Pos>({})
  const [aim, setAim] = useState<{ from: string; x: number; y: number; to: string | null; click: boolean } | null>(null)
  const [open, setOpen] = useState<{ link: Link; isNew: boolean } | null>(null)
  const [hover, setHover] = useState<string | null>(null)
  const [hidden, setHidden] = useState<LinkKind[]>([])
  const [dropOn, setDropOn] = useState<string | null>(null)
  const [fresh, setFresh] = useState<string | null>(null)
  const spark = useRef<SVGCircleElement>(null)
  const { moveMember, assign, arrange } = usePlan.getState()
  const agents = useMemo(() => plan.members.filter((m) => inScope(m, "agentes", scope)), [plan.members, scope])
  const { skills, folders } = plan
  const at = (a: Member) => live[a.id] ?? onBoard(a)

  const settled = useRef<ReturnType<typeof setTimeout>>(undefined)
  const show = useCallback((v: View) => {
    const el = layer.current
    if (!el) return
    view.current = v
    el.style.transform = `translate(${v.x}px,${v.y}px) scale(${v.k})`
    setScale(v.k)
    // Em movimento, a placa de vídeo desloca o desenho pronto. Parado, o texto volta a ser desenhado nítido.
    el.style.willChange = "transform"
    clearTimeout(settled.current)
    settled.current = setTimeout(() => { el.style.willChange = "" }, 200)
  }, [])

  const fit = useCallback((list: Member[]) => {
    const r = box.current?.getBoundingClientRect()
    if (!r || !list.length) return
    const p = list.map(onBoard)
    const x0 = Math.min(...p.map((a) => a.x)) - 28, y0 = Math.min(...p.map((a) => a.y)) - 52
    const w = Math.max(...p.map((a) => a.x)) + NODE_W + 28 - x0, h = Math.max(...p.map((a) => a.y)) + NODE_H + 28 - y0
    const narrow = r.width < 640
    const top = 24, bottom = narrow ? 120 : 76, side = 16
    const k = clamp(Math.min((r.width - side * 2) / w, (r.height - top - bottom) / h), narrow ? 0.64 : 0.4, 1)
    // Em telas estreitas o quadro abre alinhado ao começo, e não encolhido até sumir.
    show({ k, x: w * k > r.width ? side - x0 * k : (r.width - w * k) / 2 - x0 * k, y: Math.max(top, top + (r.height - top - bottom - h * k) / 2) - y0 * k })
  }, [show])

  const latest = useRef(agents)
  latest.current = agents
  useLayoutEffect(() => fit(latest.current), [fit, scope])
  const total = agents.length
  const known = useRef(total)
  useEffect(() => {
    if (total > known.current) fit(latest.current)
    known.current = total
  }, [total, fit])

  /** Aproxima em torno de um ponto da tela, ou do meio do quadro. */
  const zoom = useCallback((factor: number, cx?: number, cy?: number) => {
    const r = box.current!.getBoundingClientRect(), v = view.current
    const px = cx === undefined ? r.width / 2 : cx - r.left, py = cy === undefined ? r.height / 2 : cy - r.top
    const k = clamp(v.k * factor, 0.35, 1.6)
    show({ k, x: px - ((px - v.x) / v.k) * k, y: py - ((py - v.y) / v.k) * k })
  }, [show])

  /** Mouse no fundo e todos os dedos no quadro, com a última posição de cada um. */
  const contacts = useRef(new Map<number, Point>())
  const panning = useRef(false)
  /** Encerra o arraste de um cartão ou de uma ligação. */
  const release = useRef<((why: End) => void) | null>(null)

  // Cada movimento soma só o que andou desde o anterior. Assim dois dedos, ou o zoom no
  // meio do caminho, nunca puxam o quadro de volta para onde ele estava ao começar.
  useEffect(() => {
    const all = contacts.current
    const move = (e: PointerEvent) => {
      if (!all.has(e.pointerId)) return
      if (!e.buttons) return lift(e)
      const from = grip(all)
      all.set(e.pointerId, { x: e.clientX, y: e.clientY })
      if (!panning.current) return
      const to = grip(all), v = view.current
      show({ ...v, x: v.x + to.x - from.x, y: v.y + to.y - from.y })
      if (from.spread && to.spread) zoom(to.spread / from.spread, to.x, to.y)
    }
    const lift = (e: PointerEvent) => {
      all.delete(e.pointerId)
      if (!all.size) panning.current = false
    }
    addEventListener("pointermove", move, true)
    addEventListener("pointerup", lift, true)
    addEventListener("pointercancel", lift, true)
    return () => {
      removeEventListener("pointermove", move, true)
      removeEventListener("pointerup", lift, true)
      removeEventListener("pointercancel", lift, true)
    }
  }, [show, zoom])

  useEffect(() => {
    const el = box.current!
    const wheel = (e: WheelEvent) => {
      e.preventDefault()
      // O touchpad continua mandando rolagem depois que os dedos saem. Quem segura o quadro ou um cartão manda.
      if (contacts.current.size || release.current) return
      if (e.ctrlKey || e.metaKey) zoom(Math.exp(-e.deltaY * 0.01), e.clientX, e.clientY)
      else show({ ...view.current, x: view.current.x - e.deltaX, y: view.current.y - e.deltaY })
    }
    el.addEventListener("wheel", wheel, { passive: false })
    return () => el.removeEventListener("wheel", wheel)
  }, [show, zoom])

  useEffect(() => {
    if (!aim) return
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setAim(null)
    addEventListener("keydown", esc)
    return () => removeEventListener("keydown", esc)
  }, [aim])

  // A ligação recém-criada é percorrida uma vez, no sentido em que a informação anda.
  useEffect(() => {
    if (!fresh) return
    const path = box.current?.querySelector<SVGPathElement>(`[data-link="${fresh}"]`)
    const dot = spark.current
    if (!path || !dot || reducedMotion()) return setFresh(null)
    const length = path.getTotalLength(), t = { v: 0 }
    const paint = () => {
      const p = path.getPointAtLength(t.v * length)
      gsap.set(dot, { attr: { cx: p.x, cy: p.y } })
    }
    const tl = gsap.timeline({ onComplete: () => setFresh(null) })
    tl.set(dot, { opacity: 1 }).to(t, { v: 1, duration: 0.9, ease: "power2.inOut", onUpdate: paint }).to(dot, { opacity: 0, duration: 0.2 })
    return () => { tl.kill() }
  }, [fresh])

  const toWorld = (cx: number, cy: number) => {
    const r = box.current!.getBoundingClientRect(), v = view.current
    return { x: (cx - r.left - v.x) / v.k, y: (cy - r.top - v.y) / v.k }
  }

  const track = (e: RPointerEvent, move: (dx: number, dy: number, ev: PointerEvent) => void, end: (why: End, ev?: PointerEvent) => void) => {
    const { clientX, clientY, pointerId } = e
    const onMove = (ev: PointerEvent) => {
      if (ev.pointerId !== pointerId) return
      if (ev.buttons) move(ev.clientX - clientX, ev.clientY - clientY, ev)
      else stop("perdido")
    }
    const onEnd = (ev: PointerEvent) => ev.pointerId === pointerId && stop(ev.type === "pointerup" ? "solto" : "perdido", ev)
    const stop = (why: End, ev?: PointerEvent) => {
      removeEventListener("pointermove", onMove)
      removeEventListener("pointerup", onEnd)
      removeEventListener("pointercancel", onEnd)
      release.current = null
      end(why, ev)
    }
    release.current?.("perdido")
    release.current = stop
    addEventListener("pointermove", onMove)
    addEventListener("pointerup", onEnd)
    addEventListener("pointercancel", onEnd)
  }

  const dragged = useRef(false)
  /** Os painéis abertos a partir do quadro são filhos dele no React, mas não na tela. */
  const inside = (e: RPointerEvent) => box.current!.contains(e.target as Node)

  /** Chega antes de qualquer cartão: o segundo dedo transforma em pinça o que o primeiro fazia. */
  const touch = (e: RPointerEvent) => {
    if (e.pointerType !== "touch" || !inside(e)) return
    contacts.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
    if (contacts.current.size < 2) return
    e.stopPropagation()
    release.current?.("pinca")
    dragged.current = true
    panning.current = true
  }

  const pan = (e: RPointerEvent) => {
    if (e.button > 1 || !inside(e) || (e.target as HTMLElement).closest("[data-agent],button")) return
    if (aim) return setAim(null)
    contacts.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
    panning.current = true
  }

  const tween = useRef<gsap.core.Tween>(null)
  useEffect(() => () => { tween.current?.kill() }, [])
  /** Leva os cartões de onde aparecem até onde já foram guardados. */
  const glide = (from: Pos, to: Pos, duration: number) => {
    tween.current?.kill()
    if (reducedMotion()) return setLive({})
    const t = { v: 0 }
    const paint = () => setLive(Object.fromEntries(Object.keys(to).map((id) => [id, { x: gsap.utils.interpolate(from[id].x, to[id].x, t.v), y: gsap.utils.interpolate(from[id].y, to[id].y, t.v) }])))
    paint()
    tween.current = gsap.to(t, { v: 1, duration, ease: "power3.out", onUpdate: paint, onComplete: () => setLive({}) })
  }

  const dragNode = (e: RPointerEvent, a: Member) => {
    dragged.current = false
    if (e.button !== 0 || aim) return
    if (tween.current?.isActive()) {
      tween.current.kill()
      setLive({})
    }
    const from = onBoard(a)
    let pos = from
    track(
      e,
      (dx, dy) => {
        if (!dragged.current && Math.hypot(dx, dy) < 5) return
        dragged.current = true
        pos = { x: from.x + dx / view.current.k, y: from.y + dy / view.current.k }
        setLive({ [a.id]: pos })
      },
      (why) => {
        if (!dragged.current) return
        if (why === "pinca") return setLive({})
        // O cartão segue a mão ponto a ponto e só se alinha à grade ao soltar.
        const end = toStored(pos)
        moveMember(a.id, end.x, end.y)
        glide({ [a.id]: pos }, { [a.id]: onBoard(end) }, 0.18)
      }
    )
  }

  const nodeAt = (ev: PointerEvent) =>
    document.elementsFromPoint(ev.clientX, ev.clientY).map((n) => n.closest<HTMLElement>("[data-agent]")).find(Boolean)?.dataset.agent ?? null

  const connect = (from: string, to: string) => {
    setAim(null)
    if (from !== to) setOpen({ link: { id: uid(), from, to, kind: "entrega", what: "", when: "" }, isNew: true })
  }

  /** Arrastar liga direto. Um clique só deixa a linha presa ao cursor até escolher o outro agente. */
  const startLink = (e: RPointerEvent, a: Member) => {
    if (e.button !== 0) return
    e.stopPropagation()
    e.preventDefault()
    let moved = false
    track(
      e,
      (dx, dy, ev) => {
        if (!moved && Math.hypot(dx, dy) < 5) return
        moved = true
        const over = nodeAt(ev)
        setAim({ from: a.id, ...toWorld(ev.clientX, ev.clientY), to: over === a.id ? null : over, click: false })
      },
      (why, ev) => {
        if (why !== "solto" || !ev) return setAim(null)
        if (!moved) return setAim({ from: a.id, ...toWorld(ev.clientX, ev.clientY), to: null, click: true })
        const to = nodeAt(ev)
        if (!to || to === a.id) return setAim(null)
        connect(a.id, to)
      }
    )
  }

  const tidy = () => {
    const from: Pos = Object.fromEntries(agents.map((a) => [a.id, at(a)]))
    withUndo("Quadro organizado", arrange)
    const to = usePlan.getState().members.filter((m) => from[m.id])
    fit(to)
    glide(from, Object.fromEntries(to.map((a) => [a.id, onBoard(a)])), 0.45)
  }

  const give = (skillId: string, a: Member) => {
    const s = skills.find((k) => k.id === skillId)
    if (!s || s.memberIds.includes(a.id)) return
    withUndo(`${a.name} agora tem ${s.name}`, () => assign(s.id, a.id))
  }

  /** Quem recebe o foco pelo teclado aparece inteiro, mesmo que esteja fora da vista. */
  const reveal = (e: FocusEvent) => {
    if (!layer.current!.contains(e.target) || !e.target.matches(":focus-visible")) return
    const r = (e.target.closest("[data-agent]") ?? e.target).getBoundingClientRect(), b = box.current!.getBoundingClientRect()
    const push = (start: number, end: number, min: number, max: number) => (start < min ? min - start : end > max ? Math.max(max - end, min - start) : 0)
    const dx = push(r.left, r.right, b.left + 16, b.right - 16), dy = push(r.top, r.bottom, b.top + 16, b.bottom - 76)
    if (dx || dy) show({ ...view.current, x: view.current.x + dx, y: view.current.y + dy })
  }

  const info = useMemo(() => new Map(agents.map((a): [string, CardInfo] => {
    const next = plan.routines.filter((r) => r.memberId === a.id).map((r) => nextRun(r, now)).filter((d) => d !== null).sort((x, y) => +x - +y)[0]
    return [a.id, { skills: skills.filter((s) => s.memberIds.includes(a.id)), next: next ? relativeRun(next, now) : null }]
  // Mover um cartão troca a lista de agentes, mas não muda quem está nela nem o que cada um faz.
  })), [agents.map((a) => a.id).join(), skills, plan.routines, now])

  const act = useRef<CardActions>(null!)
  act.current = {
    drag: dragNode,
    open: (a) => (aim ? connect(aim.from, a.id) : !dragged.current && edit({ type: "member", id: a.id, world: "agentes" })),
    nudge: (a, dx, dy) => moveMember(a.id, a.x + dx, a.y + dy),
    link: startLink,
    linkByKey: (a) => setAim({ from: a.id, x: at(a).x + NODE_W + 40, y: at(a).y + 28, to: null, click: true }),
    hover: setHover,
    skillOver: setDropOn,
    give,
  }

  const frames = folders.flatMap((f) => {
    const mine = agents.filter((a) => a.folderId === f.id).map(at)
    if (!mine.length) return []
    const x = Math.min(...mine.map((a) => a.x)) - 28, y = Math.min(...mine.map((a) => a.y)) - 52
    return [{ f, x, y, w: Math.max(...mine.map((a) => a.x)) + NODE_W + 28 - x, h: Math.max(...mine.map((a) => a.y)) + NODE_H + 28 - y }]
  })

  const shown = open ? [...plan.links.filter((l) => l.id !== open.link.id), open.link] : plan.links
  const routes = routeLinks(agents.map((a) => ({ id: a.id, ...at(a) })), shown, hidden.filter((k) => k !== open?.link.kind))
  const mid = routes.find((r) => r.link.id === open?.link.id)?.mid
  const source = aim && agents.find((a) => a.id === aim.from)
  const focus = open ? null : hover
  const name = (id: string) => plan.members.find((m) => m.id === id)?.name
  const outside = scope === "all" ? 0 : plan.links.filter((l) => agents.some((a) => a.id === l.from) !== agents.some((a) => a.id === l.to)).length
  const narrow = innerWidth < 768
  const form = open && (
    <LinkForm key={open.link.id} {...open} onDone={() => setOpen(null)} onChange={(link) => setOpen({ ...open, link })} onSaved={(l) => { setHidden((h) => h.filter((k) => k !== l.kind)); if (open.isNew) setFresh(l.id) }} />
  )

  return (
    <div className="flex min-h-0 flex-1">
      <div ref={box} onPointerDownCapture={touch} onPointerDown={pan} onFocus={reveal} onPointerMove={(e) => aim?.click && setAim({ ...aim, ...toWorld(e.clientX, e.clientY) })}
        className={cn("relative min-w-0 flex-1 touch-none overflow-clip select-none", aim ? "cursor-crosshair" : "cursor-grab active:cursor-grabbing")}>
        <div ref={layer} className="absolute top-0 left-0 origin-top-left">
          {frames.map(({ f, x, y, w, h }) => (
            <div key={f.id} className="absolute rounded-2xl border bg-foreground/2" style={{ left: x, top: y, width: w, height: h }}>
              <button type="button" onClick={() => openFolder("agentes", f.id)} className="absolute top-2.5 left-5 rounded-sm px-1 text-base text-muted-foreground outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring">{f.name}</button>
            </div>
          ))}
          <svg className="absolute overflow-visible" width="1" height="1" aria-hidden>
            <defs>
              {["foreground", "lume"].map((c) => (
                <marker key={c} id={`tip-${c}`} viewBox="0 0 10 10" refX="9" refY="5" markerWidth="10" markerHeight="10" markerUnits="userSpaceOnUse" orient="auto"><path d="M1 1L9.5 5L1 9Z" fill={`var(--${c})`} /></marker>
              ))}
            </defs>
            {routes.map(({ link, d }) => {
              const s = STROKE[link.kind]
              const on = open?.link.id === link.id
              const dim = open ? !on : focus && link.from !== focus && link.to !== focus
              const color = on ? "lume" : "foreground"
              return (
                <path key={link.id} data-link={link.id} d={d} fill="none" stroke={`var(--${color})`} strokeWidth={s.width} strokeDasharray={s.dash} strokeLinecap="round" markerEnd={s.arrow ? `url(#tip-${color})` : undefined}
                  style={{ opacity: on ? 1 : dim ? 0.14 : focus ? Math.min(1, s.opacity + 0.25) : s.opacity, transition: "opacity 160ms var(--ease)" }} />
              )
            })}
            {aim && source && <path d={`M${at(source).x + NODE_W - 24} ${at(source).y + 28}L${aim.x} ${aim.y}`} stroke="var(--lume)" strokeWidth={2} strokeLinecap="round" />}
            <circle ref={spark} r={5} fill="var(--lume)" opacity={0} />
          </svg>

          {agents.map((a) => (
            <AgentCard key={a.id} agent={a} info={info.get(a.id)!} {...at(a)} act={act} aiming={!!aim?.click} lifted={!!live[a.id]} source={aim?.from === a.id} target={dropOn === a.id || aim?.to === a.id} />
          ))}

          {routes.map(({ link, mid }) => {
            const Icon = LINK_ICONS[link.kind]
            const text = `${name(link.from)} ${LINK_KINDS[link.kind].verb} ${name(link.to)}`
            const on = open?.link.id === link.id
            const dim = open ? !on : focus && link.from !== focus && link.to !== focus
            return (
              <button key={link.id} type="button" onClick={() => setOpen({ link, isNew: false })} title={linkNote(link) ? `${text}: ${linkNote(link)}` : text} aria-label={`${text}. Abrir ligação`}
                style={{ left: mid.x, top: mid.y }}
                className={cn("absolute flex h-7 -translate-1/2 items-center gap-1.5 rounded-full border bg-popover px-2 text-[13px] whitespace-nowrap text-muted-foreground outline-none transition-[opacity,color,border-color] duration-150 hover:border-foreground/25 hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring", on && "border-lume text-foreground hover:border-lume", dim && "opacity-25")}>
                <Icon className={cn("size-3.5", on && "text-lume")} />
                {link.kind !== "responde" && LINK_KINDS[link.kind].label.replace(" para", "")}
              </button>
            )
          })}

          <Popover open={!!open && !narrow} onOpenChange={(o) => !o && setOpen(null)}>
            <PopoverAnchor asChild>
              <span className="pointer-events-none absolute size-px" style={{ left: mid?.x ?? 0, top: mid?.y ?? 0 }} />
            </PopoverAnchor>
            {form && !narrow && (
              <PopoverContent side="right" align="center" sideOffset={56} collisionPadding={12} className="max-h-[calc(100dvh-24px)] w-[340px] max-w-[calc(100vw-24px)] overflow-y-auto p-4 thin-scroll">
                {form}
              </PopoverContent>
            )}
          </Popover>
        </div>

        {outside > 0 && !aim && (
          <Button variant="secondary" size="sm" className="absolute top-3 left-3" onClick={() => openFolder("agentes", "all")}>{count(outside, "ligação com outra pasta", "ligações com outras pastas")}</Button>
        )}
        {aim && source && (
          <p role="status" className="pointer-events-none absolute top-4 left-1/2 -translate-x-1/2 rounded-lg border bg-popover px-3 py-2 text-[13px] whitespace-nowrap">
            {aim.click ? `Escolha quem se comunica com ${source.name}` : `Solte em quem se comunica com ${source.name}`}<span className="ml-3 text-faint pointer-coarse:hidden">Esc cancela</span>
          </p>
        )}

        {narrow && open && (
          <Dialog open onOpenChange={(o) => !o && setOpen(null)}>
            <DialogContent showCloseButton={false} aria-describedby={undefined} className="max-h-[calc(100dvh-24px)] overflow-y-auto bg-popover p-4">
              <DialogTitle className="sr-only">Ligação entre agentes</DialogTitle>
              {form}
            </DialogContent>
          </Dialog>
        )}
        <div className="absolute inset-x-3 bottom-3 flex flex-wrap items-end justify-between gap-2 md:inset-x-4 md:bottom-4">
          <div className="flex items-center gap-1 rounded-lg border bg-popover p-1">
            <Button variant="ghost" size="icon-sm" aria-label="Afastar" title="Afastar" onClick={() => zoom(1 / 1.2)}><MinusIcon /></Button>
            <span className="w-11 text-center text-[13px] text-muted-foreground max-sm:hidden">{Math.round(scale * 100)}%</span>
            <Button variant="ghost" size="icon-sm" aria-label="Aproximar" title="Aproximar" onClick={() => zoom(1.2)}><PlusIcon /></Button>
            <Button variant="ghost" size="icon-sm" aria-label="Enquadrar tudo" title="Enquadrar tudo" onClick={() => fit(agents)}><MaximizeIcon /></Button>
            <Button variant="ghost" size="sm" onClick={tidy}><NetworkIcon data-icon="inline-start" />Organizar</Button>
          </div>
          <div role="group" aria-label="Tipos de ligação visíveis" className="flex max-w-full items-center gap-0.5 overflow-x-auto rounded-lg border bg-popover p-1 [scrollbar-width:none]">
            {KINDS.map((k) => {
              const off = hidden.includes(k)
              return (
                <button key={k} type="button" aria-pressed={!off} title={LINK_KINDS[k].hint} onClick={() => setHidden(off ? hidden.filter((x) => x !== k) : [...hidden, k])}
                  className={cn("flex h-8 shrink-0 items-center gap-2 rounded-md px-2.5 text-[13px] text-muted-foreground outline-none transition-[opacity,background-color] hover:bg-foreground/5 focus-visible:ring-2 focus-visible:ring-ring/60", off && "line-through opacity-45")}>
                  <Stroke kind={k} />
                  {LINK_KINDS[k].label}
                </button>
              )
            })}
          </div>
        </div>
      </div>
      <SkillTray plan={plan} />
    </div>
  )
}

const SkillTray = memo(function SkillTray({ plan }: { plan: Plan }) {
  const when = (s: Skill) => {
    const r = s.triggers.includes("horario") && plan.routines.find((x) => x.skillId === s.id)
    return r ? describeRoutine(r) : s.triggers.includes("pedido") ? "Quando eu pedir" : s.triggers.includes("evento") ? "Quando algo acontecer" : "Acionamento a definir"
  }
  const group = (title: string, items: Skill[]) =>
    items.length > 0 && (
      <section>
        <h3 className="px-2 pb-1.5 text-[13px] text-faint">{title}</h3>
        <ul className="flex flex-col">
          {items.map((s) => (
            <li key={s.id}>
              <button type="button" draggable onDragStart={(e) => { e.dataTransfer.setData(SKILL_TYPE, s.id); e.dataTransfer.effectAllowed = "copy" }} onClick={() => edit({ type: "skill", id: s.id })}
                className="group/s flex w-full cursor-grab items-center gap-2 rounded-lg py-1.5 pr-2 pl-1 text-left outline-none transition-colors hover:bg-foreground/5 focus-visible:ring-2 focus-visible:ring-ring/60 active:cursor-grabbing">
                <GripVerticalIcon className="size-4 shrink-0 text-faint opacity-40 group-hover/s:opacity-100" />
                <span className="min-w-0 flex-1"><span className="block truncate leading-5">{s.name}</span><span className="block truncate text-xs leading-4 text-faint">{when(s)}</span></span>
                <span className="flex gap-0.5">{s.memberIds.slice(0, 3).map((id) => <MemberMark key={id} size="sm" member={plan.members.find((m) => m.id === id)} />)}</span>
              </button>
            </li>
          ))}
        </ul>
      </section>
    )
  return (
    <aside aria-label="Biblioteca de skills" className="hidden w-60 shrink-0 flex-col border-l lg:flex">
      <div className="flex h-13 items-center justify-between pr-3 pl-4">
        <h2 className="font-medium">Biblioteca</h2>
        <Button variant="ghost" size="sm" onClick={() => edit({ type: "skill", id: null })}><PlusIcon data-icon="inline-start" />Skill</Button>
      </div>
      <div className="flex min-h-0 flex-1 flex-col gap-5 overflow-y-auto px-2 pb-4 thin-scroll">
        <p className="px-2 text-[13px] leading-5 text-faint">Arraste uma skill até o agente que vai executá-la</p>
        {group("Sem ninguém", plan.skills.filter((s) => !s.memberIds.length))}
        {group("Em uso por alguém", plan.skills.filter((s) => s.memberIds.length))}
      </div>
    </aside>
  )
})
