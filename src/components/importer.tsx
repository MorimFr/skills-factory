import { CheckIcon, ChevronDownIcon, FileArchiveIcon, SearchIcon } from "lucide-react"
import { useEffect, useEffectEvent, useRef, useState, type FormEvent } from "react"
import { toast } from "sonner"

import { parseLink, searchGitHub } from "@/lib/github"
import { match, renew, SourceError, type Found, type Listing } from "@/lib/skill-md"
import { planOf, planStored, uid, usePlan } from "@/lib/store"
import { count } from "@/lib/transfer"
import type { Skill, Status } from "@/lib/types"
import { go, useUI, useWholePlan, withUndo } from "@/lib/ui"
import { cn } from "@/lib/utils"
import { searchZip } from "@/lib/zip"
import { StatusField } from "@/components/bits"
import { Diff, LeftOut, SkillText } from "@/components/source"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Field, FieldDescription, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { InputGroup, InputGroupAddon, InputGroupInput } from "@/components/ui/input-group"

const close = () => useUI.setState({ importing: false })
const fold = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase()

export function Importer() {
  const [link, setLink] = useState("")
  const [listing, setListing] = useState<Listing | null>(null)
  const [work, setWork] = useState<{ done: number; total: number } | null>(null)
  const [problem, setProblem] = useState("")
  const [dragging, setDragging] = useState(false)
  const running = useRef<AbortController>(null)
  const picker = useRef<HTMLInputElement>(null)
  useEffect(() => () => running.current?.abort(), [])

  const search = async (run: (signal: AbortSignal, onProgress: (done: number, total: number) => void) => Promise<Listing>) => {
    running.current?.abort()
    const control = (running.current = new AbortController())
    setProblem("")
    setListing(null)
    setWork({ done: 0, total: 0 })
    try {
      const next = await run(control.signal, (done, total) => !control.signal.aborted && setWork({ done, total }))
      if (control.signal.aborted) return
      if (next.found.length) setListing(next)
      else setProblem(next.total ? "Os arquivos SKILL.md daqui são grandes demais para importar" : next.partial ? "O repositório é grande demais para o GitHub mostrar inteiro. Baixe o .zip e solte aqui" : "Não achei nenhum SKILL.md nesse endereço")
    } catch (e) {
      if (control.signal.aborted) return
      if (!(e instanceof SourceError)) console.error(e)
      setProblem(e instanceof SourceError ? e.message : "Algo falhou ao ler as skills. Tente de novo")
    }
    setWork(null)
  }
  const submit = (e: FormEvent) => {
    e.preventDefault()
    const address = parseLink(link)
    if (address) void search((signal, onProgress) => searchGitHub(address, signal, onProgress))
    else setProblem(link.trim() ? "Isso não parece um link do GitHub. Exemplo: github.com/dono/repositorio" : "Cole o link de um repositório")
  }
  const open = (file?: File) => file && void search((_, onProgress) => searchZip(file, onProgress))

  // Vale soltar em qualquer lugar: fora da área certa, o navegador abriria o arquivo e sairia do app.
  const onDrag = useEffectEvent((e: DragEvent) => {
    if (!e.dataTransfer?.types.includes("Files")) return
    e.preventDefault()
    setDragging(e.type === "dragover")
    if (e.type === "drop") open(e.dataTransfer.files[0])
  })
  useEffect(() => {
    const on = (e: DragEvent) => onDrag(e)
    const events = ["dragover", "dragleave", "drop"] as const
    events.forEach((n) => addEventListener(n, on))
    return () => events.forEach((n) => removeEventListener(n, on))
  }, [])

  return (
    <Dialog open onOpenChange={(o) => !o && close()}>
      <DialogContent className="flex max-h-[88dvh] flex-col gap-5 bg-popover sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle className="font-medium">Importar skills</DialogTitle>
          <DialogDescription>{listing ? "Marque o que entra na biblioteca" : "Do GitHub ou de um .zip. Você vê a lista e escolhe antes de qualquer coisa entrar"}</DialogDescription>
        </DialogHeader>
        {listing ? <Choose key={listing.found[0].source.repo} listing={listing} onBack={() => setListing(null)} /> : (
          <>
            <form onSubmit={submit} noValidate>
              <Field className="gap-2">
                <FieldLabel htmlFor="import-link">Link do GitHub</FieldLabel>
                <div className="flex gap-2">
                  <Input id="import-link" autoFocus value={link} disabled={!!work} inputMode="url" autoComplete="off" autoCapitalize="none" spellCheck={false} placeholder="github.com/dono/repositorio" onChange={(e) => { setLink(e.target.value); setProblem("") }} />
                  <Button type="submit" disabled={!!work}>Buscar</Button>
                </div>
                <FieldDescription className="text-[13px]">Vale o link de um repositório público, de uma pasta ou de um SKILL.md</FieldDescription>
              </Field>
            </form>
            <p role="status" className={cn("-mt-2 text-[13px] leading-5 empty:hidden", problem ? "text-destructive" : "text-muted-foreground")}>
              {problem || (work && (work.total ? `Lendo ${work.done} de ${count(work.total, "skill", "skills")}` : "Procurando skills"))}
            </p>
            <div className={cn("flex flex-wrap items-center gap-x-4 gap-y-3 rounded-lg border border-dashed border-foreground/20 px-4 py-4 transition-colors", dragging && "border-foreground/60 bg-foreground/5")}>
              <div className="min-w-56 flex-1">
                <p>{dragging ? "Solte o .zip" : "Repositório privado? Solte aqui o .zip"}</p>
                <p className="mt-0.5 text-[13px] leading-5 text-faint">No GitHub: Code, Download ZIP. Ele é lido neste aparelho, sem precisar abrir o repositório</p>
              </div>
              <input ref={picker} type="file" accept=".zip,.skill,application/zip" hidden aria-label="Arquivo .zip" onChange={(e) => { open(e.target.files?.[0]); e.target.value = "" }} />
              <Button type="button" variant="outline" size="sm" disabled={!!work} onClick={() => picker.current?.click()}><FileArchiveIcon data-icon="inline-start" />Escolher .zip</Button>
            </div>
          </>
        )}
      </DialogContent>
    </Dialog>
  )
}

const TAGS = { igual: "Já na biblioteca", editada: "Já na biblioteca, com edições suas", mudou: "Na biblioteca, há versão nova", ambas: "Na biblioteca, há versão nova e edições suas" }
const ORDER = { mudou: 0, ambas: 0, nova: 1, igual: 2, editada: 2 }

function Choose({ listing, onBack }: { listing: Listing; onBack: () => void }) {
  const library = useWholePlan().skills
  // Primeiro o que pede decisão, por último o que já está em dia.
  const rows = listing.found.map((found) => ({ found, id: found.source.path, ...match(found, library) })).sort((a, b) => ORDER[a.state] - ORDER[b.state])
  const fresh = rows.filter((r) => r.state === "nova")
  const [picked, setPicked] = useState<string[]>(() => (rows.length === 1 && fresh.length ? [fresh[0].id] : []))
  const [open, setOpen] = useState<string | null>(null)
  const [query, setQuery] = useState("")
  const [status, setStatus] = useState<Status>("planejado")
  const q = fold(query.trim())
  const shown = rows.filter((r) => !q || fold(`${r.found.name} ${r.found.description} ${r.id}`).includes(q))
  const markable = shown.filter((r) => r.state === "nova").map((r) => r.id)
  const allMarked = markable.length > 0 && markable.every((id) => picked.includes(id))
  const chosen = rows.filter((r) => picked.includes(r.id))
  const adding = chosen.filter((r) => !r.skill).length
  const renewing = chosen.length - adding
  const { repo, commit } = listing.found[0].source
  const copies = rows.reduce((n, r) => n + r.found.copies.length, 0)
  const missing = listing.total - rows.length - copies

  const confirm = () => {
    const before = planOf(usePlan.getState())
    const list = chosen.map(({ found, skill }): Skill => skill ? renew(skill, found) : {
      id: uid(), name: found.name, description: found.description, body: found.body, triggers: [], onRequest: "", onEvent: "", status, memberIds: [], source: found.source,
    })
    const message = [adding && count(adding, "skill importada", "skills importadas"), renewing && (adding ? count(renewing, "atualizada", "atualizadas") : count(renewing, "skill atualizada", "skills atualizadas"))].filter(Boolean).join(" e ")
    withUndo(message, () => usePlan.getState().importSkills(list), adding ? "Agora escolha quem executa cada uma e quando" : undefined)
    if (!planStored()) {
      usePlan.getState().replace(before)
      return void toast("Não coube no espaço que o navegador reserva para o app", { description: "Nada foi importado. Marque menos skills" })
    }
    close()
    go("skills")
  }

  return (
    <>
      <div className="flex items-center gap-4">
        <p className="mr-auto min-w-0 truncate">{repo}<span className="text-faint">{commit && `, versão ${commit.slice(0, 7)}`}</span></p>
        <Button type="button" variant="ghost" size="sm" className="text-muted-foreground" onClick={onBack}>Trocar origem</Button>
      </div>
      {(missing > 0 || listing.partial) && (
        <p className="text-[13px] leading-5 text-muted-foreground">
          {listing.partial ? "O repositório é grande demais para o GitHub mostrar inteiro, e pode faltar alguma skill. Pelo .zip aparecem todas" : `${count(missing, "skill ficou de fora", "skills ficaram de fora")} da lista. Para ver outras, use o link de uma pasta`}
        </p>
      )}
      <div className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-lg border">
        {rows.length > 1 && (
          <div className="flex items-center gap-2 border-b pr-2">
            {rows.length > 7 ? (
              <InputGroup className="h-10 border-0 bg-transparent! shadow-none has-[[data-slot=input-group-control]:focus-visible]:ring-0">
                <InputGroupAddon><SearchIcon /></InputGroupAddon>
                <InputGroupInput aria-label="Filtrar skills" placeholder={`Filtrar ${rows.length} skills`} value={query} onChange={(e) => setQuery(e.target.value)} />
              </InputGroup>
            )
              : <span className="flex h-10 flex-1 items-center px-3 text-[13px] text-faint">{count(rows.length, "skill encontrada", "skills encontradas")}</span>}
            {markable.length > 0 && <Button type="button" variant="ghost" size="sm" onClick={() => setPicked(allMarked ? picked.filter((id) => !markable.includes(id)) : [...new Set([...picked, ...markable])])}>{allMarked ? "Desmarcar" : q ? "Marcar estas" : "Marcar todas"}</Button>}
          </div>
        )}
        <ul className="min-h-24 flex-1 divide-y overflow-y-auto thin-scroll">
          {shown.map(({ found, id, skill, state }) => (
            <Row key={id} found={found} skill={skill} state={state} open={open === id} onOpen={() => setOpen(open === id ? null : id)}
              checked={picked.includes(id)} onCheck={(on) => setPicked(on ? [...picked, id] : picked.filter((x) => x !== id))} />
          ))}
          {!shown.length && <li className="px-3 py-8 text-center text-[13px] text-faint">Nenhuma skill com esse filtro</li>}
        </ul>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-3">
        {fresh.length > 0 ? (
          <div className="flex flex-wrap items-center gap-x-3 gap-y-2"><span className="text-[13px] text-muted-foreground">Entram como</span><StatusField skill value={status} onChange={setStatus} /></div>
        ) : <span />}
        <Button className="max-sm:w-full" disabled={!chosen.length} onClick={confirm}>
          {!chosen.length ? (fresh.length ? "Importar" : "Atualizar") : !renewing ? `Importar ${count(adding, "skill", "skills")}` : adding ? `Importar ${adding} e atualizar ${renewing}` : `Atualizar ${count(renewing, "skill", "skills")}`}
        </Button>
      </div>
    </>
  )
}

function Row({ found, skill, state, open, onOpen, checked, onCheck }: ReturnType<typeof match> & { found: Found; open: boolean; onOpen: () => void; checked: boolean; onCheck: (on: boolean) => void }) {
  const id = `import-${found.source.path}`
  const changed = state === "mudou" || state === "ambas"
  const fixed = state === "igual" || state === "editada"
  const text = (
    <>
      <span className="font-medium">{found.name}</span>
      {state !== "nova" && <span className={cn("ml-2 text-[13px]", changed ? "text-foreground" : "text-faint")}>{TAGS[state]}</span>}
      {found.description && <span className="mt-0.5 line-clamp-2 text-[13px] leading-5 text-muted-foreground">{found.description}</span>}
      <span className="mt-0.5 block text-[13px] leading-5 break-all text-faint">{found.source.path}{found.copies.length > 0 && `, igual em mais ${count(found.copies.length, "pasta", "pastas")}`}</span>
    </>
  )
  return (
    <li>
      <div className="flex items-start gap-3 py-3 pr-2 pl-3">
        <span className="grid h-5 place-items-center">{fixed ? <CheckIcon aria-hidden className="size-4 text-faint" /> : <Checkbox id={id} checked={checked} onCheckedChange={(c) => onCheck(c === true)} />}</span>
        {fixed ? <div className="min-w-0 flex-1 leading-5">{text}</div> : <label htmlFor={id} className="min-w-0 flex-1 cursor-pointer leading-5">{text}</label>}
        <Button type="button" variant="ghost" size="icon-sm" className="-my-1.5 text-muted-foreground" aria-expanded={open} aria-label={`${changed ? "Ver o que muda em" : "Ver o texto de"} ${found.name}`} onClick={onOpen}>
          <ChevronDownIcon className={cn("transition-transform", open && "rotate-180")} />
        </Button>
      </div>
      {open && (
        <div className="flex flex-col gap-3 px-3 pb-4">
          {state === "ambas" && <p className="text-[13px] leading-5 text-muted-foreground">Você editou o texto desta skill. Atualizar apaga as suas edições</p>}
          {skill && changed ? <Diff before={skill.body} after={found.body} /> : <SkillText text={found.body} />}
          <LeftOut source={found.source} />
        </div>
      )}
    </li>
  )
}
