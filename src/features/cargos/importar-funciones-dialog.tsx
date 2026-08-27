import { useState, useCallback } from "react"
import { toast } from "sonner"
import { Upload, ArrowUp, ArrowDown, Trash2, Plus } from "lucide-react"
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog"
import { Button } from "@/components/ui/button"
import { Textarea } from "@/components/ui/textarea"
import { Badge } from "@/components/ui/badge"
import { supabase } from "@/lib/supabase"
import { parsearFunciones } from "./parse-funciones"

interface ImportarFuncionesDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  cargoId: string
  onSuccess?: () => void
}

export function ImportarFuncionesDialog({
  open,
  onOpenChange,
  cargoId,
  onSuccess,
}: ImportarFuncionesDialogProps) {
  const [texto, setTexto] = useState("")
  const [funciones, setFunciones] = useState<string[]>([])
  const [guardando, setGuardando] = useState(false)

  // Parsear en tiempo real al cambiar el texto
  const handleTextoChange = useCallback((val: string) => {
    setTexto(val)
    const parsed = parsearFunciones(val)
    setFunciones(parsed)
  }, [])

  function mover(idx: number, direccion: "up" | "down") {
    setFunciones((prev) => {
      const arr = [...prev]
      const destino = direccion === "up" ? idx - 1 : idx + 1
      if (destino < 0 || destino >= arr.length) return prev
      ;[arr[idx], arr[destino]] = [arr[destino], arr[idx]]
      return arr
    })
  }

  function eliminar(idx: number) {
    setFunciones((prev) => prev.filter((_, i) => i !== idx))
  }

  async function guardar() {
    if (!funciones.length) return
    setGuardando(true)
    try {
      const rows = funciones.map((desc, i) => ({
        cargo_id: cargoId,
        numero: i + 1,
        descripcion: desc,
      }))
      const { error } = await supabase.from("funciones").insert(rows)
      if (error) throw error
      toast.success(`${funciones.length} funciones importadas correctamente`)
      setTexto("")
      setFunciones([])
      onOpenChange(false)
      onSuccess?.()
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Error al guardar")
    } finally {
      setGuardando(false)
    }
  }

  function handleClose() {
    if (guardando) return
    setTexto("")
    setFunciones([])
    onOpenChange(false)
  }

  return (
    <Dialog open={open} onOpenChange={handleClose}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Upload className="size-4 text-muted-foreground" />
            Importar funciones
          </DialogTitle>
          <DialogDescription>
            Pega el texto con las funciones. El sistema detecta
            automáticamente si están separadas por líneas, numeración
            (1., 2), guiones o punto y coma.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          {/* Área de pegado */}
          <Textarea
            id="importar-funciones-texto"
            placeholder={`Ejemplos de formatos soportados:\n\n1. Gestionar ventas\n2. Atender clientes\n\no también:\n\nGestionar ventas; Atender clientes; Elaborar reportes`}
            rows={7}
            value={texto}
            onChange={(e) => handleTextoChange(e.target.value)}
          />

          {/* Vista previa */}
          {funciones.length > 0 && (
            <div className="space-y-2">
              <div className="flex items-center gap-2">
                <span className="text-sm font-medium text-foreground">
                  Vista previa
                </span>
                <Badge variant="secondary">{funciones.length} funciones</Badge>
              </div>
              <div className="max-h-64 space-y-1.5 overflow-y-auto rounded-lg border border-border p-2">
                {funciones.map((f, i) => (
                  <div
                    key={i}
                    className="flex items-start gap-2 rounded-md border border-border bg-card px-3 py-2"
                  >
                    <span className="mt-0.5 min-w-[1.5rem] text-xs font-mono text-muted-foreground">
                      {i + 1}.
                    </span>
                    <span className="flex-1 text-sm text-foreground">{f}</span>
                    <div className="flex shrink-0 items-center gap-0.5">
                      <Button
                        variant="ghost"
                        size="icon-xs"
                        onClick={() => mover(i, "up")}
                        disabled={i === 0}
                        aria-label="Subir función"
                      >
                        <ArrowUp className="size-3.5" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon-xs"
                        onClick={() => mover(i, "down")}
                        disabled={i === funciones.length - 1}
                        aria-label="Bajar función"
                      >
                        <ArrowDown className="size-3.5" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon-xs"
                        className="text-destructive hover:text-destructive"
                        onClick={() => eliminar(i)}
                        aria-label="Eliminar función"
                      >
                        <Trash2 className="size-3.5" />
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {texto && funciones.length === 0 && (
            <p className="text-sm text-muted-foreground">
              No se detectaron funciones. Intenta separar el texto con
              saltos de línea, números (1., 2.) o punto y coma.
            </p>
          )}
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={handleClose} disabled={guardando}>
            Cancelar
          </Button>
          <Button
            onClick={guardar}
            disabled={funciones.length === 0 || guardando}
          >
            <Plus className="size-4" />
            {guardando
              ? "Guardando…"
              : `Importar ${funciones.length > 0 ? funciones.length : ""} funciones`}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
