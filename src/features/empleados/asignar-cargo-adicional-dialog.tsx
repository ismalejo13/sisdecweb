import { useState } from "react"
import { toast } from "sonner"
import { Layers } from "lucide-react"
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
import { supabase } from "@/lib/supabase"
import { useQueryClient } from "@tanstack/react-query"

interface AsignarCargoAdicionalDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  empleadoId: string
  empleadoNombre: string
  cargoActualId: string | null
  empresaId: string
}

export function AsignarCargoAdicionalDialog({
  open,
  onOpenChange,
  empleadoId,
  empleadoNombre,
  cargoActualId,
  empresaId,
}: AsignarCargoAdicionalDialogProps) {
  const [cargoId, setCargoId] = useState("")
  const [autorizadoPor, setAutorizadoPor] = useState("")
  const [notas, setNotas] = useState("")
  const [guardando, setGuardando] = useState(false)

  const cargos = useCargosDeEmpresa(empresaId)
  const qc = useQueryClient()

  async function guardar() {
    if (!cargoId || !autorizadoPor.trim()) {
      toast.error("Selecciona un cargo y especifica quien autoriza.")
      return
    }
    setGuardando(true)
    try {
      const { error } = await supabase.from("empleado_cargos_adicionales").insert({
        empleado_id: empleadoId,
        empresa_id: empresaId,
        cargo_id: cargoId,
        autorizado_por: autorizadoPor.trim(),
        notas: notas.trim() || null,
      })
      if (error) throw error
      toast.success("Cargo adicional asignado correctamente.")
      qc.invalidateQueries({ queryKey: ["cargos-adicionales", empleadoId] })
      handleClose()
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Error al guardar")
    } finally {
      setGuardando(false)
    }
  }

  function handleClose() {
    if (guardando) return
    setCargoId("")
    setAutorizadoPor("")
    setNotas("")
    onOpenChange(false)
  }

  // Excluir el cargo que ya tiene el empleado
  const cargosDisponibles = (cargos.data ?? []).filter(
    (c) => c.id !== cargoActualId
  )

  return (
    <Dialog open={open} onOpenChange={handleClose}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Layers className="size-4 text-muted-foreground" />
            Asignar cargo adicional
          </DialogTitle>
          <DialogDescription>
            Asigna un segundo cargo a <strong>{empleadoNombre}</strong>. Al
            evaluar a este empleado, el evaluador podra elegir bajo que cargo
            realizar la evaluacion.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          {/* Cargo adicional */}
          <div className="space-y-1">
            <label className="text-sm font-medium text-foreground">
              Cargo adicional *
            </label>
            <Select value={cargoId} onValueChange={(val) => setCargoId(val || "")}>
              <SelectTrigger>
                <SelectValue placeholder="Selecciona el cargo adicional" />
              </SelectTrigger>
              <SelectContent>
                {cargosDisponibles.map((c) => (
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
              id="cargo-adicional-autorizado"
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
              id="cargo-adicional-notas"
              placeholder="Observaciones sobre la asignacion…"
              rows={3}
              value={notas}
              onChange={(e) => setNotas(e.target.value)}
            />
          </div>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={handleClose} disabled={guardando}>
            Cancelar
          </Button>
          <Button
            onClick={guardar}
            disabled={guardando || !cargoId || !autorizadoPor.trim()}
          >
            <Layers className="size-4" />
            {guardando ? "Guardando…" : "Asignar cargo"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
