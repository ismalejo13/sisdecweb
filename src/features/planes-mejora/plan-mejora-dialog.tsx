import { useEffect, useState } from "react"
import { toast } from "sonner"
import { X, Save, Plus } from "lucide-react"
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
import { usePlan, useGuardarPlan, type AccionPlan } from "./api"

export function PlanMejoraDialog({
  open,
  onOpenChange,
  evaluacionId,
  empleadoNombre,
  esDesarrollo,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  evaluacionId: string
  empleadoNombre: string
  esDesarrollo: boolean
}) {
  const planQuery = usePlan(open ? evaluacionId : null)
  const guardar = useGuardarPlan(evaluacionId)
  const [analisis, setAnalisis] = useState("")
  const [acciones, setAcciones] = useState<AccionPlan[]>([{ accion: "", fecha: "", responsable: "" }])

  useEffect(() => {
    if (planQuery.data) {
      setAnalisis(planQuery.data.analisis)
      const a = planQuery.data.acciones as unknown as AccionPlan[]
      setAcciones(Array.isArray(a) && a.length ? a : [{ accion: "", fecha: "", responsable: "" }])
    }
  }, [planQuery.data])

  async function guardarPlan() {
    try {
      await guardar.mutateAsync({
        tipo: esDesarrollo ? "desarrollo" : "mejora",
        analisis,
        acciones: acciones.filter((a) => a.accion.trim()),
      })
      toast.success("Plan guardado")
      onOpenChange(false)
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Error al guardar el plan")
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>
            {esDesarrollo ? "Plan de desarrollo y reconocimiento" : "Plan de mejoramiento"}
          </DialogTitle>
          <DialogDescription>{empleadoNombre}</DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          <div>
            <label className="mb-1.5 block text-sm font-medium">
              {esDesarrollo ? "Fortalezas destacadas" : "Causas o factores del bajo desempeño"}
            </label>
            <Textarea rows={4} value={analisis} onChange={(e) => setAnalisis(e.target.value)} />
          </div>
          <div>
            <div className="mb-2 flex items-center justify-between">
              <label className="text-sm font-medium">Plan de acción</label>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => setAcciones((prev) => [...prev, { accion: "", fecha: "", responsable: "" }])}
              >
                <Plus className="size-3.5" /> Agregar acción
              </Button>
            </div>
            <div className="space-y-2">
              {acciones.map((a, i) => (
                <div key={i} className="grid grid-cols-[2fr_1fr_1fr_auto] gap-2">
                  <Input
                    placeholder="Acción / actividad"
                    value={a.accion}
                    onChange={(e) =>
                      setAcciones((prev) => prev.map((x, j) => (j === i ? { ...x, accion: e.target.value } : x)))
                    }
                  />
                  <Input
                    placeholder="Fecha compromiso"
                    value={a.fecha}
                    onChange={(e) =>
                      setAcciones((prev) => prev.map((x, j) => (j === i ? { ...x, fecha: e.target.value } : x)))
                    }
                  />
                  <Input
                    placeholder="Responsable"
                    value={a.responsable}
                    onChange={(e) =>
                      setAcciones((prev) => prev.map((x, j) => (j === i ? { ...x, responsable: e.target.value } : x)))
                    }
                  />
                  <Button type="button" variant="ghost" size="icon" onClick={() => setAcciones((prev) => prev.filter((_, j) => j !== i))}>
                    <X className="size-4" />
                  </Button>
                </div>
              ))}
            </div>
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cerrar
          </Button>
          <Button onClick={guardarPlan} disabled={guardar.isPending}>
            <Save className="size-4" /> {guardar.isPending ? "Guardando…" : "Guardar plan"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
