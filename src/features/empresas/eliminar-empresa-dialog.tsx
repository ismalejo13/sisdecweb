import { useState, useEffect } from "react"
import { toast } from "sonner"
import { TriangleAlert } from "lucide-react"
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { useEliminarEmpresa } from "./api"
import type { EmpresaConEstadisticas } from "./types"

export function EliminarEmpresaDialog({
  empresa,
  open,
  onOpenChange,
}: {
  empresa: EmpresaConEstadisticas
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  const eliminar = useEliminarEmpresa()
  const [confirmacion, setConfirmacion] = useState("")

  useEffect(() => {
    if (open) setConfirmacion("")
  }, [open])

  const coincide = confirmacion.trim().toLowerCase() === empresa.nombre.trim().toLowerCase()

  async function confirmar() {
    if (!coincide) return
    try {
      await eliminar.mutateAsync(empresa.id)
      toast.success("Empresa eliminada")
      onOpenChange(false)
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Error al eliminar la empresa")
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-destructive">
            <TriangleAlert className="size-5" /> Eliminar empresa
          </DialogTitle>
          <DialogDescription>
            <strong>{empresa.nombre}</strong> desaparece de este panel y sus
            links dejan de funcionar para empleados y evaluadores. Sus datos
            (empleados, evaluaciones, informes) se conservan en la base por
            si hace falta recuperarlos más adelante — no se borran de
            verdad.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-2">
          <label htmlFor="confirmacion-eliminar" className="text-sm font-medium text-foreground">
            Escribe el nombre de la empresa para confirmar
          </label>
          <Input
            id="confirmacion-eliminar"
            name="confirmacion"
            value={confirmacion}
            onChange={(e) => setConfirmacion(e.target.value)}
            placeholder={empresa.nombre}
          />
        </div>
        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
            Cancelar
          </Button>
          <Button
            variant="destructive"
            disabled={!coincide || eliminar.isPending}
            onClick={confirmar}
          >
            {eliminar.isPending ? "Eliminando…" : "Eliminar empresa"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
