import { Trash2Icon } from "lucide-react"
import { useState, type FormEvent, type ReactNode } from "react"

import { useUI } from "@/lib/ui"
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog"
import { Button } from "@/components/ui/button"
import { Sheet, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from "@/components/ui/sheet"

export function EditorShell({ title, description, onSave, onDelete, deleteLabel, dirty, children, extra }: {
  title: string
  description: string
  /** Devolve falso quando algo falta e o painel deve continuar aberto. */
  onSave: () => boolean
  onDelete?: () => void
  deleteLabel?: string
  /** Há mudanças que se perderiam ao fechar. */
  dirty: boolean
  children: ReactNode
  extra?: ReactNode
}) {
  const close = () => useUI.setState({ editor: null })
  const [asking, setAsking] = useState(false)
  const submit = (e: FormEvent) => {
    e.preventDefault()
    e.stopPropagation()
    if (onSave()) close()
  }
  return (
    <Sheet open onOpenChange={(o) => !o && (dirty ? setAsking(true) : close())}>
      <SheetContent tabIndex={-1} onOpenAutoFocus={(e) => { if (onDelete) { e.preventDefault(); (e.currentTarget as HTMLElement).focus() } }} className="w-full outline-none gap-0 bg-popover duration-300 data-[state=open]:duration-300 sm:max-w-[480px]">
        <form onSubmit={submit} noValidate className="flex min-h-0 flex-1 flex-col">
          <SheetHeader className="border-b px-6 py-4 pr-12">
            <SheetTitle className="truncate text-lg font-medium">{title}</SheetTitle>
            <SheetDescription className="text-[13px]">{description}</SheetDescription>
          </SheetHeader>
          <div className="min-h-0 flex-1 overflow-y-auto px-6 py-6 thin-scroll">{children}</div>
          <SheetFooter className="flex-row items-center gap-2 border-t px-6 py-4">
            {onDelete && (
              <Button type="button" variant="ghost" className="mr-auto text-muted-foreground hover:text-destructive" onClick={() => { onDelete(); close() }}>
                <Trash2Icon data-icon="inline-start" />
                {deleteLabel}
              </Button>
            )}
            <div className="ml-auto flex gap-2">
              {extra}
              <Button type="submit">Salvar</Button>
            </div>
          </SheetFooter>
        </form>
        <AlertDialog open={asking} onOpenChange={setAsking}>
          <AlertDialogContent size="sm" className="bg-popover">
            <AlertDialogHeader>
              <AlertDialogTitle className="text-base font-medium">Sair sem salvar?</AlertDialogTitle>
              <AlertDialogDescription>O que você mudou aqui será perdido</AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>Continuar</AlertDialogCancel>
              <AlertDialogAction variant="destructive" onClick={close}>Descartar</AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </SheetContent>
    </Sheet>
  )
}
