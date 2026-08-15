import { useEffect, useMemo, useState } from "react"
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { usePlan, useGuardarPlan, type AccionPlan } from "./api"

export type PersonaResponsable = { id: string; nombre: string; esJefe: boolean }

export function PlanMejoraDialog({
  open,
  onOpenChange,
  evaluacionId,
  empleadoNombre,
  esDesarrollo,
  companeros = [],
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  evaluacionId: string
  empleadoNombre: string
  esDesarrollo: boolean
  /** Jefe y compañeros de la misma empresa — quiénes puede elegir como
   * responsable de cada acción del plan (ver ranking-table.tsx). */
  companeros?: PersonaResponsable[]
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

  function actualizarAccion(i: number, campo: keyof AccionPlan, valor: string) {
    setAcciones((prev) => prev.map((x, j) => (j === i ? { ...x, [campo]: valor } : x)))
  }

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
            <label htmlFor="plan-analisis" className="mb-1.5 block text-sm font-medium">
              {esDesarrollo ? "Fortalezas destacadas" : "Causas o factores del bajo desempeño"}
            </label>
            <Textarea
              id="plan-analisis"
              name="analisis"
              rows={4}
              value={analisis}
              onChange={(e) => setAnalisis(e.target.value)}
            />
          </div>
          <div>
            <div className="mb-2 flex items-center justify-between">
              {/* No es <label>: "Plan de acción" encabeza toda la lista de
                  filas, no un solo campo — un label sin for ni anidar
                  dispara "No label associated with a form field". */}
              <div id="plan-acciones-heading" className="text-sm font-medium">
                Plan de acción
              </div>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => setAcciones((prev) => [...prev, { accion: "", fecha: "", responsable: "" }])}
              >
                <Plus className="size-3.5" /> Agregar acción
              </Button>
            </div>
            <div className="space-y-2" role="group" aria-labelledby="plan-acciones-heading">
              {acciones.map((a, i) => (
                <div key={i} className="grid grid-cols-[2fr_1fr_1fr_auto] gap-2">
                  <Input
                    id={`plan-accion-${i}`}
                    name={`accion-${i}`}
                    placeholder="Acción / actividad"
                    value={a.accion}
                    onChange={(e) => actualizarAccion(i, "accion", e.target.value)}
                  />
                  <Input
                    id={`plan-fecha-${i}`}
                    name={`fecha-${i}`}
                    placeholder="Fecha compromiso"
                    value={a.fecha}
                    onChange={(e) => actualizarAccion(i, "fecha", e.target.value)}
                  />
                  <CampoResponsable
                    id={`plan-responsable-${i}`}
                    value={a.responsable}
                    onChange={(v) => actualizarAccion(i, "responsable", v)}
                    companeros={companeros}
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

const OTRA_PERSONA = "__otra_persona__"

/** Campo "Responsable" de una fila del plan: por defecto, una lista de
 * jefe/compañeros reales de la misma empresa (en vez de texto libre, que
 * era fácil de escribir mal o dejar sin criterio). "Otra persona…"
 * habilita texto libre para alguien fuera de la nómina (ej: RR.HH.). */
function CampoResponsable({
  id,
  value,
  onChange,
  companeros,
}: {
  id: string
  value: string
  onChange: (valor: string) => void
  companeros: PersonaResponsable[]
}) {
  const nombresConocidos = useMemo(() => new Set(companeros.map((c) => c.nombre)), [companeros])
  const [forzarManual, setForzarManual] = useState(false)
  // Si el valor ya guardado no calza con nadie de la lista (dato viejo,
  // o alguien externo), se muestra como texto libre directamente en vez
  // de esconderlo detrás de un Select que no lo va a mostrar.
  const modoManual = companeros.length === 0 || forzarManual || (value !== "" && !nombresConocidos.has(value))

  if (modoManual) {
    return (
      <div className="flex min-w-0 items-center gap-1">
        <Input
          id={id}
          name={`responsable-${id}`}
          placeholder="Responsable"
          value={value}
          onChange={(e) => onChange(e.target.value)}
        />
        {companeros.length > 0 && (
          <button
            type="button"
            className="shrink-0 text-[0.65rem] whitespace-nowrap text-muted-foreground underline underline-offset-2"
            onClick={() => {
              setForzarManual(false)
              onChange("")
            }}
          >
            elegir
          </button>
        )}
      </div>
    )
  }

  return (
    <Select
      value={value}
      onValueChange={(v) => {
        if (v === OTRA_PERSONA) {
          setForzarManual(true)
          onChange("")
        } else {
          onChange(v ?? "")
        }
      }}
      items={Object.fromEntries([
        ...companeros.map((c) => [c.nombre, c.esJefe ? `${c.nombre} (jefe)` : c.nombre]),
        [OTRA_PERSONA, "Otra persona…"],
      ])}
    >
      <SelectTrigger id={id} className="w-full">
        <SelectValue placeholder="Responsable" />
      </SelectTrigger>
      <SelectContent>
        {companeros.map((c) => (
          <SelectItem key={c.id} value={c.nombre}>
            {c.nombre}
            {c.esJefe ? " (jefe)" : ""}
          </SelectItem>
        ))}
        <SelectItem value={OTRA_PERSONA}>Otra persona…</SelectItem>
      </SelectContent>
    </Select>
  )
}
