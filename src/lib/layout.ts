import { leadOf } from "./links"
import type { Folder, Link, LinkKind, Member } from "./types"

/** Tamanho do cartão no quadro, deitado como um cartão de visita. */
export const NODE_W = 304
export const NODE_H = 208

/**
 * As posições são guardadas numa grade de 344 por 312 para cada cartão, a do primeiro
 * desenho, mais estreito. O quadro só estica a horizontal ao mostrar. Assim um plano antigo,
 * ou salvo por um aparelho com a página ainda antiga, abre com a mesma arrumação.
 */
const COL = 344
const ROW = 312
const STRETCH = 1.25
const FOLDER_GAP = 112

type Point = { x: number; y: number }
/** Da posição guardada para o quadro. */
export const onBoard = ({ x, y }: Point): Point => ({ x: x * STRETCH, y })
/** Do quadro para a posição guardada, já alinhada à grade fina. */
export const toStored = ({ x, y }: Point): Point => ({ x: Math.round(x / STRETCH / 8) * 8, y: Math.round(y / 8) * 8 })

/** Organiza cada pasta como uma árvore de quem responde a quem, uma pasta embaixo da outra. */
export function treeLayout(members: Member[], folders: Folder[], links: Link[]): Member[] {
  const agents = members.filter((m) => m.world === "agentes")
  const placed = new Map<string, Point>()
  let top = 0
  for (const folder of [...folders.filter((f) => f.world === "agentes").map((f) => f.id), null]) {
    const mine = agents.filter((a) => a.folderId === folder)
    if (!mine.length) continue
    const ids = new Set(mine.map((a) => a.id))
    const lead = (a: Member) => {
      const l = leadOf(links, a.id)
      return l && ids.has(l) ? l : null
    }
    let cursor = 0
    let depthMax = 0
    const place = (a: Member, depth: number): number => {
      depthMax = Math.max(depthMax, depth)
      const y = top + depth * ROW
      placed.set(a.id, { x: cursor, y })
      const kids = mine.filter((k) => lead(k) === a.id && !placed.has(k.id))
      if (!kids.length) {
        cursor += COL
        return cursor - COL
      }
      const xs = kids.map((k) => place(k, depth + 1))
      const x = (xs[0] + xs[xs.length - 1]) / 2
      placed.set(a.id, { x, y })
      return x
    }
    mine.filter((a) => !lead(a)).forEach((a) => place(a, 0))
    top += depthMax * ROW + NODE_H + FOLDER_GAP
  }
  return members.map((m) => ({ ...m, ...placed.get(m.id) }))
}

/** Primeiro espaço livre perto dos agentes da mesma pasta. */
export function freeSpot(members: Member[], folderId: string | null) {
  const agents = members.filter((m) => m.world === "agentes")
  const near = agents.filter((a) => a.folderId === folderId)
  const ox = near.length ? Math.min(...near.map((a) => a.x)) : 0
  const oy = near.length ? Math.min(...near.map((a) => a.y)) : agents.length ? Math.max(...agents.map((a) => a.y)) + NODE_H + FOLDER_GAP : 0
  for (let row = 0; row < 50; row++)
    for (let col = 0; col < 3; col++) {
      const x = ox + col * COL
      const y = oy + row * ROW
      if (!agents.some((a) => Math.abs(a.x - x) * STRETCH < NODE_W + 8 && Math.abs(a.y - y) < NODE_H + 8)) return { x, y }
    }
  return { x: ox, y: oy }
}

type Side = "top" | "bottom" | "left" | "right"
interface Box extends Point { id: string }
export interface Route { link: Link; d: string; mid: Point }

const NORMAL: Record<Side, [number, number]> = { top: [0, -1], bottom: [0, 1], left: [-1, 0], right: [1, 0] }

/** Traça as ligações entre cartões já em posição de quadro, distribuindo as pontas ao longo do lado de cada cartão para que não se cruzem à toa. */
export function routeLinks(boxes: Box[], links: Link[], hidden: LinkKind[]): Route[] {
  const box = new Map(boxes.map((b) => [b.id, b]))
  const ends = links.flatMap((link) => {
    const a = box.get(link.from), b = box.get(link.to)
    if (!a || !b || hidden.includes(link.kind)) return []
    const stacked = Math.abs(a.y - b.y) >= NODE_H + 24
    const from: Side = stacked ? (b.y > a.y ? "bottom" : "top") : b.x > a.x ? "right" : "left"
    const to: Side = stacked ? (b.y > a.y ? "top" : "bottom") : b.x > a.x ? "left" : "right"
    return [{ link, a, b, from, to }]
  })
  const ports = new Map<string, { link: Link; other: number }[]>()
  const add = (node: Box, side: Side, link: Link, other: Box) => {
    const key = `${node.id}:${side}`
    ports.set(key, [...(ports.get(key) ?? []), { link, other: side === "top" || side === "bottom" ? other.x : other.y }])
  }
  for (const e of ends) {
    add(e.a, e.from, e.link, e.b)
    add(e.b, e.to, e.link, e.a)
  }
  for (const list of ports.values()) list.sort((p, q) => p.other - q.other || p.link.id.localeCompare(q.link.id))
  const port = (node: Box, side: Side, link: Link) => {
    const list = ports.get(`${node.id}:${side}`)!
    const t = (list.findIndex((p) => p.link.id === link.id) + 1) / (list.length + 1)
    if (side === "top" || side === "bottom") return { x: node.x + NODE_W * t, y: side === "top" ? node.y : node.y + NODE_H }
    return { x: side === "left" ? node.x : node.x + NODE_W, y: node.y + NODE_H * t }
  }
  return ends.map(({ link, a, b, from, to }) => {
    const p = port(a, from, link), q = port(b, to, link)
    const reach = Math.max(24, Math.hypot(q.x - p.x, q.y - p.y) * 0.4)
    const c1 = { x: p.x + NORMAL[from][0] * reach, y: p.y + NORMAL[from][1] * reach }
    const c2 = { x: q.x + NORMAL[to][0] * reach, y: q.y + NORMAL[to][1] * reach }
    return {
      link,
      d: `M${p.x} ${p.y}C${c1.x} ${c1.y} ${c2.x} ${c2.y} ${q.x} ${q.y}`,
      mid: { x: (p.x + 3 * c1.x + 3 * c2.x + q.x) / 8, y: (p.y + 3 * c1.y + 3 * c2.y + q.y) / 8 },
    }
  })
}
