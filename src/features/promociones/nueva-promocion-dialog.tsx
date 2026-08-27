import { useState } from "react"
import { toast } from "sonner"
import { TrendingUp } from "lucide-react"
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
import { Textarea } from "@/components/ui/textarea"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { useCargosDeEmpresa } from "@/features/cargos/api"
import { useCrearAutorizacionPromocion } from "./api"

interface NuevaPromocionDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  empresaId: string
  empleados: { id: string; nombre: string; cargo_id: string | null }[]
}

export function NuevaPromocionDialog({
  open,
  onOpenChange,
  empresaId,
  empleados,
}: NuevaPromocionDialogProps) {
  const [empleadoId, setEmpleadoId] = useState("")
  const [cargoDestinoId, setCargoDestinoId] = useState("")
  const [autorizadoPor, setAutorizadoPor] = useState("")
  const [notas, setNotas] = useState("")

  const cargos = useCargosDeEmpresa(empresaId)
  const crear = useCrearAutorizacionPromocion(empresaId)

  const empleadoSeleccionado = empleados.find((e) => e.id === empleadoId)

  async function guardar() {
    if (!empleadoId || !cargoDestinoId || !autorizadoPor.trim()) {
      toast.error("Completa todos los campos obligatorios.")
      return
    }
    try {
      await crear.mutateAsync({
        empresa_id: empresaId,
        empleado_id: empleadoId,
        cargo_origen_id: empleadoSeleccionado?.cargo_id ?? null,
        cargo_destino_id: cargoDestinoId,
        autorizado_por: autorizadoPor.trim(),
        notas: notas.trim() || null,
      })
      toast.success("Autorizacion de promocion creada correctamente.")
      setEmpleadoId("")
      setCargoDestinoId("")
      setAutorizadoPor("")
      setNotas("")
      onOpenChange(false)
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Error al guardar")
    }
  }

  function handleClose() {
    if (crear.isPending) return
    setEmpleadoId("")
    setCargoDestinoId("")
    setAutorizadoPor("")
    setNotas("")
    onOpenChange(false)
  }

  return (
    <Dialog open={open} onOpenChange={handleClose}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <TrendingUp className="size-4 text-muted-foreground" />
            Nueva autorizacion de promocion
          </DialogTitle>
          <DialogDescription>
            El empleado seleccionado sera evaluado con las funciones del
            cargo destino, ademas de las del cargo actual.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          {/* Empleado */}
          <div className="space-y-1">
            <label className="text-sm font-medium text-foreground">
              Empleado *
            </label>
            <Select value={empleadoId} onValueChange={(val) => setEmpleadoId(val || "")}>
              <SelectTrigger>
                <SelectValue placeholder="Selecciona un empleado" />
              </SelectTrigger>
              <SelectContent>
                {empleados.map((e) => (
                  <SelectItem key={e.id} value={e.id}>
                    {e.nombre}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {/* Cargo destino */}
          <div className="space-y-1">
            <label className="text-sm font-medium text-foreground">
              Cargo destino (al que se lo promoveria) *
            </label>
            <Select value={cargoDestinoId} onValueChange={(val) => setCargoDestinoId(val || "")}>
              <SelectTrigger>
                <SelectValue placeholder="Selecciona el cargo superior" />
              </SelectTrigger>
              <SelectContent>
                {(cargos.data ?? [])
                  .filter((c) => c.id !== empleadoSeleccionado?.cargo_id)
                  .map((c) => (
                    <SelectItem key={c.id} value={c.id}>
                      {c.nombre}
                      {c.departamento && (
                        <span className="ml-1 text-xs text-muted-foreground">
                          — {c.departamento}
                        </span>
                      )}
                    </SelectItem>
                  ))}
              </SelectContent>
            </Select>
          </div>

          {/* Autorizado por */}
          <div className="space-y-1">
            <label className="text-sm font-medium text-foreground">
              Autorizado por *
            </label>
            <Input
              id="promocion-autorizado-por"
              placeholder="Nombre del responsable que autoriza"
              value={autorizadoPor}
              onChange={(e) => setAutorizadoPor(e.target.value)}
            />
          </div>

          {/* Notas */}
          <div className="space-y-1">
            <label className="text-sm font-medium text-foreground">
              Notas (opcional)
            </label>
            <Textarea
              id="promocion-notas"
              placeholder="Observaciones sobre la promocion…"
              rows={3}
              value={notas}
              onChange={(e) => setNotas(e.target.value)}
            />
          </div>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={handleClose} disabled={crear.isPending}>
            Cancelar
          </Button>
          <Button
            onClick={guardar}
            disabled={crear.isPending || !empleadoId || !cargoDestinoId || !autorizadoPor.trim()}
          >
            <TrendingUp className="size-4" />
            {crear.isPending ? "Guardando…" : "Autorizar promocion"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
