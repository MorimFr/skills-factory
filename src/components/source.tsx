import { ExternalLinkIcon, RefreshCwIcon } from "lucide-react"
import { useEffect, useRef, useState } from "react"

import { fileUrl, latest } from "@/lib/github"
import { diffLines, hashText, MAX_FILES, renew, SourceError, standing } from "@/lib/skill-md"
import type { Skill, Source } from "@/lib/types"
import { cn } from "@/lib/utils"
import { Button } from "@/components/ui/button"

const box = "max-h-80 overflow-auto rounded-lg border bg-background py-3 font-mono text-[13px] leading-5 outline-none select-text focus-visible:ring-2 focus-visible:ring-ring/60 thin-scroll"

/** Texto de terceiros: aparece como texto puro, nunca como página. */
export const SkillText = ({ text }: { text: string }) => <pre tabIndex={0} aria-label="Texto da skill" className={cn(box, "px-3 whitespace-pre-wrap text-muted-foreground")}>{text}</pre>

export function Diff({ before, after }: { before: string; after: string }) {
  return (
    <div tabIndex={0} role="group" aria-label="O que muda no texto" className={box}>
      {diffLines(before, after).map((l, i) =>
        l.kind === "salto" ? <div key={i} aria-hidden className="mx-3 my-2 border-t border-dashed" /> : (
          <div key={i} className={cn("flex gap-2 px-3 text-faint", l.kind === "entra" && "bg-foreground/8 text-foreground")}>
            <span aria-hidden className="w-2 shrink-0 select-none">{l.kind === "entra" ? "+" : l.kind === "sai" ? "−" : ""}</span>
            {l.kind === "entra" ? <ins className="min-w-0 break-words whitespace-pre-wrap no-underline">{l.text}</ins> : l.kind === "sai" ? <del className="min-w-0 break-words whitespace-pre-wrap">{l.text}</del> : <span className="min-w-0 break-words whitespace-pre-wrap">{l.text}</span>}
          </div>
        )
      )}
    </div>
  )
}

/** O que existe na pasta da skill e não entra no plano. */
export function LeftOut({ source }: { source: Source }) {
  const { files, kind } = source
  if (!files.length) return null
  return (
    <details className="text-[13px] leading-5 text-muted-foreground">
      <summary className="w-fit cursor-pointer rounded-sm outline-none transition-colors hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/60">
        {files.length === 1 ? "1 outro arquivo da pasta não é importado" : `${files.length >= MAX_FILES ? `${MAX_FILES} ou mais` : files.length} outros arquivos da pasta não são importados`}
      </summary>
      <ul className="mt-2 flex max-h-40 flex-col gap-1 overflow-y-auto thin-scroll">
        {files.map((f) => (
          <li key={f} className="break-all">
            {kind === "github" ? <a href={fileUrl(source, f)} target="_blank" rel="noreferrer" className="underline decoration-foreground/25 underline-offset-4 hover:text-foreground">{f}</a> : f}
          </li>
        ))}
      </ul>
    </details>
  )
}

/** Origem de uma skill importada e a conferência com o GitHub. Nada muda no plano até a pessoa salvar a ficha. */
export function SourceBlock({ skill, source, onRenew }: { skill: Skill; source: Source; onRenew: (s: Skill) => void }) {
  const [state, setState] = useState<"parado" | "conferindo" | { problem: string } | { body: string; commit: string }>("parado")
  const running = useRef<AbortController>(null)
  useEffect(() => () => running.current?.abort(), [])

  const check = async () => {
    const control = (running.current = new AbortController())
    setState("conferindo")
    try {
      setState(await latest(source, control.signal))
    } catch (e) {
      if (!control.signal.aborted) setState({ problem: e instanceof SourceError ? e.message : "Não deu para conferir agora" })
    }
  }
  const fresh = typeof state === "object" && "body" in state ? state : null
  const now = fresh && standing(skill, fresh.body)
  const version = source.commit.slice(0, 7)

  return (
    <section aria-label="Origem" className="flex flex-col gap-3 rounded-lg border px-4 py-3">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <div className="mr-auto min-w-0">
          {source.kind === "github" ? (
            <a href={fileUrl(source)} target="_blank" rel="noreferrer" className="flex items-center gap-1.5 rounded-sm underline decoration-foreground/25 underline-offset-4 outline-none hover:decoration-foreground/60 focus-visible:ring-2 focus-visible:ring-ring/60">
              <span className="truncate">{source.repo}</span><ExternalLinkIcon aria-label="Abre no GitHub" className="size-3.5 shrink-0 text-faint" />
            </a>
          ) : <span className="block truncate">{source.repo}</span>}
          <span className="block text-[13px] leading-5 text-faint">{source.kind === "zip" ? "De um .zip" : source.ref ? `Branch ${source.ref}` : "Branch principal"}{version && `, versão ${version}`}</span>
        </div>
        {source.kind === "github" && (
          <Button type="button" variant="outline" size="sm" onClick={check} disabled={state === "conferindo"}>
            <RefreshCwIcon data-icon="inline-start" />{state === "conferindo" ? "Conferindo" : "Ver se mudou"}
          </Button>
        )}
      </div>
      {source.kind === "zip" && <p className="text-[13px] leading-5 text-muted-foreground">Para atualizar, importe um .zip novo do mesmo repositório</p>}
      <div role="status" className="flex flex-col gap-3 text-[13px] leading-5 text-muted-foreground empty:hidden">
        {typeof state === "object" && "problem" in state && <p>{state.problem}. O texto daqui continua inteiro</p>}
        {now === "igual" && <p>O texto está igual ao do GitHub</p>}
        {now === "editada" && <p>Nada mudou no GitHub. A diferença são as suas edições</p>}
        {fresh && (now === "mudou" || now === "ambas") && (
          <>
            <p><span className="text-foreground">Há uma versão nova no GitHub.</span> {now === "ambas" ? "Você editou o texto aqui, e trocar apaga as suas edições" : "Veja o que muda"}</p>
            <Diff before={skill.body} after={fresh.body} />
            <Button type="button" variant="secondary" size="sm" className="w-fit" onClick={() => onRenew(renew(skill, { body: fresh.body, source: { ...source, commit: fresh.commit, hash: hashText(fresh.body) } }))}>Usar a versão nova</Button>
          </>
        )}
      </div>
      <LeftOut source={source} />
    </section>
  )
}
