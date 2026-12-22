import { EFFORTS, type Effort } from "./types"

export interface Model {
  name: string
  /** Níveis aceitos, segundo a documentação oficial. Ausente quando ela não diz. */
  efforts?: Effort[]
}

/**
 * Atalhos para o campo de modelo, que aceita qualquer texto. Conferidos em 22/12/2026:
 * platform.claude.com/docs/en/build-with-claude/effort
 * developers.openai.com/api/docs/guides/reasoning
 * ai.google.dev/gemini-api/docs/interactions/whats-new-gemini-3.5
 * docs.x.ai/docs/release-notes
 */
export const MODELS: { maker: string; models: Model[] }[] = [
  {
    maker: "Anthropic",
    models: ["Claude Fable 5.2", "Claude Opus 5.6", "Claude Sonnet 5.6", "Claude Haiku 5.5"].map((name) => ({ name, efforts: ["low", "medium", "high", "xhigh", "max"] })),
  },
  {
    maker: "OpenAI",
    models: [{ name: "GPT-6.3 Astra", efforts: ["low", "medium", "high", "xhigh", "max"] }, { name: "GPT-6.2 Sol" }, { name: "GPT-6.1 Terra" }, { name: "GPT-6 Luna" }],
  },
  {
    maker: "Google",
    models: [
      { name: "Gemini 3.5 Flash", efforts: ["minimal", "low", "medium", "high"] },
      { name: "Gemini 3.1 Pro", efforts: ["low", "medium", "high"] },
      { name: "Gemini 3.1 Flash-Lite", efforts: ["minimal", "low", "medium", "high"] },
    ],
  },
  { maker: "xAI", models: [{ name: "Grok 4.7", efforts: ["low", "medium", "high", "xhigh"] }] },
]

const COMMON: Effort[] = ["low", "medium", "high", "xhigh", "max"]
const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase()

/** Níveis a oferecer. Para um modelo fora da lista, a escala mais comum. */
export const effortsFor = (model: string): Effort[] => MODELS.flatMap((g) => g.models).find((m) => same(m.name, model))?.efforts ?? COMMON

/** O nível escolhido continua valendo só se o novo modelo o aceitar. */
export const keepEffort = (model: string, effort: Effort | ""): Effort | "" => (effort && effortsFor(model).includes(effort) ? effort : "")

/** No cartão o espaço é curto: "Claude Opus 5.6" vira "Opus 5.6". */
export const shortModel = (model: string) => model.trim().replace(/^claude\s+(?=\S)/i, "")

const LEVELS = Object.keys(EFFORTS) as Effort[]
/** De 0 (mais leve) a 1 (mais intenso), na escala completa. */
export const effortLevel = (e: Effort) => LEVELS.indexOf(e) / (LEVELS.length - 1)
