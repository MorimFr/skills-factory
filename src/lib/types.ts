export type World = "assistentes" | "agentes"

/** Estágio do desenho, marcado à mão: a ferramenta não conversa com nenhuma plataforma. */
export type Status = "ideia" | "planejado" | "em-uso"

export interface Folder {
  id: string
  name: string
  world: World
}

/** Representação de um assistente pessoal ou de um agente. Nada é criado fora daqui. */
export interface Member {
  id: string
  world: World
  name: string
  /** Assistente: no que ajuda. Agente: função no time. */
  role: string
  mission: string
  platform: string
  /** Modelo e nível de esforço, só para agentes. Vazio quando ainda não foi decidido. */
  model: string
  effort: Effort | ""
  status: Status
  folderId: string | null
  color: number
  /** Posição no quadro, só para agentes. */
  x: number
  y: number
}

/** Do mais leve ao mais intenso. As plataformas usam os nomes em inglês. */
export const EFFORTS = {
  minimal: "Mínimo",
  low: "Baixo",
  medium: "Médio",
  high: "Alto",
  xhigh: "Muito alto",
  max: "Máximo",
} as const
export type Effort = keyof typeof EFFORTS

export type LinkKind = "responde" | "entrega" | "consulta" | "revisa"

export interface Link {
  id: string
  from: string
  to: string
  kind: LinkKind
  /** O que é passado. */
  what: string
  when: string
}

export type Trigger = "horario" | "pedido" | "evento"

export interface Skill {
  id: string
  name: string
  description: string
  /** Texto completo da skill, o SKILL.md. */
  body: string
  triggers: Trigger[]
  onRequest: string
  onEvent: string
  status: Status
  memberIds: string[]
  /** Só nas importadas. */
  source?: Source
}

/** De onde veio o texto de uma skill importada. O texto fica inteiro no plano, mesmo que a origem suma. */
export interface Source {
  kind: "github" | "zip"
  /** No GitHub, dono/repositório. No .zip, o nome da pasta principal. */
  repo: string
  /** Branch ou etiqueta do link. Vazio acompanha a branch principal. */
  ref: string
  /** Caminho do SKILL.md dentro do repositório. */
  path: string
  commit: string
  /** Impressão do texto como veio, para saber se ele mudou aqui ou lá. */
  hash: string
  /** Os outros arquivos da pasta, que não são importados. */
  files: string[]
}

export type Cadence =
  | { kind: "daily" }
  /** 0 = domingo … 6 = sábado, como em Date.getDay(). */
  | { kind: "weekly"; days: number[] }
  /** 1 a 31. Em meses mais curtos, vale o último dia do mês. */
  | { kind: "monthly"; days: number[] }

export interface Routine {
  id: string
  skillId: string
  memberId: string | null
  cadence: Cadence
  /** "HH:MM" */
  times: string[]
  minutes: number
  note: string
  paused: boolean
}

export interface Profile {
  start: string
  end: string
}

export interface Plan {
  folders: Folder[]
  members: Member[]
  links: Link[]
  skills: Skill[]
  routines: Routine[]
  profile: Profile
}

export const STATUS_LABEL: Record<Status, string> = { ideia: "Ideia", planejado: "Planejado", "em-uso": "Em uso" }
export const SKILL_STATUS_LABEL: Record<Status, string> = { ...STATUS_LABEL, planejado: "Planejada" }

export const WORLD: Record<World, { one: string; many: string; new: string }> = {
  assistentes: { one: "assistente", many: "assistentes", new: "Novo assistente" },
  agentes: { one: "agente", many: "agentes", new: "Novo agente" },
}

export const LINK_KINDS: Record<LinkKind, { label: string; verb: string; reverse: string; hint: string; what: string; when: string }> = {
  responde: { label: "Responde a", verb: "responde a", reverse: "Coordena", hint: "Define a hierarquia", what: "Ex.: andamento e bloqueios", when: "Ex.: toda sexta" },
  entrega: { label: "Entrega para", verb: "entrega para", reverse: "Recebe de", hint: "Passa o resultado adiante", what: "Ex.: resumo em texto", when: "Ex.: ao terminar a pesquisa" },
  consulta: { label: "Consulta", verb: "consulta", reverse: "É consultado por", hint: "Pede uma informação e segue o próprio trabalho", what: "Ex.: fonte que faltou", when: "Ex.: quando surgir dúvida" },
  revisa: { label: "Revisa", verb: "revisa", reverse: "É revisado por", hint: "Aprova ou devolve o que o outro fez", what: "Ex.: rascunho completo", when: "Ex.: antes de publicar" },
}

export const TRIGGERS: Record<Trigger, { label: string; hint: string }> = {
  horario: { label: "Em um horário", hint: "Roda sozinha, em dias e horas marcados" },
  pedido: { label: "Quando eu pedir", hint: "Fica à espera de uma frase sua" },
  evento: { label: "Quando algo acontecer", hint: "Reage a um acontecimento" },
}

export const COLORS = [0, 1, 2, 3, 4, 5, 6, 7].map((i) => `var(--agent-${i})`)

export const memberColor = (m?: Pick<Member, "color"> | null) => (m ? COLORS[m.color % COLORS.length] : "var(--agent-none)")

export const emptyPlan = (): Plan => ({
  folders: [], members: [], links: [], skills: [], routines: [], profile: { start: "09:00", end: "18:00" },
})
