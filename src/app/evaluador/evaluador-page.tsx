import { useMemo, useState } from "react"
import { useSearchParams } from "react-router-dom"
import { useQuery } from "@tanstack/react-query"
import { CircleCheck, TriangleAlert } from "lucide-react"
import { supabase, setEmpresaToken } from "@/lib/supabase"
import { PageShell } from "@/components/shared/page-shell"
import { Card, CardContent } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Badge } from "@/components/ui/badge"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { ScalePicker } from "@/components/shared/scale-picker"
import {
  OPCIONES_FRECUENCIA,
  OPCIONES_CONSECUENCIA,
  OPCIONES_COMPLEJIDAD,
  ESCALA_DESEMPENO,
} from "@/lib/escalas"
import { useFuncionesDeCargo } from "@/features/cargos/api"
import { useCompetencias } from "@/features/competencias/api"
import type { TipoEvaluacion } from "@/types/database"
import type { FuncionCalificada } from "@/features/autoevaluacion/api"
import {
  useEmpleadosParaEvaluar,
  yaExisteEvaluacion,
  yaExisteComportamiento,
  obtenerPrioridadAuto,
  guardarCalificacionFunciones,
  guardarEvaluacionDesempeno,
  guardarComportamientos,
  calcularPrioridadCombinada,
  rolParaCalificacionFunciones,
} from "@/features/evaluador/api"

const ROLES: { v: TipoEvaluacion; label: string }[] = [
  { v: "jefe", label: "Jefe directo" },
  { v: "colaborador1", label: "Colaborador 1" },
  { v: "colaborador2", label: "Colaborador 2" },
  { v: "colaborador3", label: "Colaborador 3" },
  { v: "colaborador4", label: "Colaborador 4" },
]

function useEmpresaPorToken(token: string | null) {
  return useQuery({
    queryKey: ["empresa", "por-token", token],
    enabled: !!token,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("empresas")
        .select("*")
        .eq("token_acceso", token as string)
        .single()
      if (error) throw error
      return data
    },
    retry: false,
  })
}

export function EvaluadorPage() {
  const [params] = useSearchParams()
  const token = params.get("empresa") || params.get("e")
  setEmpresaToken(token)
  const empresaQuery = useEmpresaPorToken(token)

  if (!token) {
    return <ErrorScreen titulo="Link inválido" mensaje="Este enlace no tiene un identificador de empresa." />
  }
  if (empresaQuery.isLoading) return <LoadingScreen />
  if (empresaQuery.isError || !empresaQuery.data) {
    return <ErrorScreen titulo="Empresa no encontrada" mensaje="El enlace no corresponde a ninguna empresa registrada." />
  }

  return <EvaluadorWizard empresa={empresaQuery.data} />
}

type EmpleadoOpcion = { id: string; nombre: string; cargoId: string | null; cargoNombre: string | null; cargoKey: string | null }

function EvaluadorWizard({ empresa }: { empresa: { id: string; nombre: string } }) {
  const empleadosQuery = useEmpleadosParaEvaluar(empresa.id)
  const competenciasQuery = useCompetencias(empresa.id)

  const [step, setStep] = useState(0)
  const [evaluadorNombre, setEvaluadorNombre] = useState("")
  const [empleadoId, setEmpleadoId] = useState("")
  const [rol, setRol] = useState<TipoEvaluacion | "">("")
  const [errorIdentidad, setErrorIdentidad] = useState<string | null>(null)
  const [verificando, setVerificando] = useState(false)

  const [califsFunciones, setCalifsFunciones] = useState<
    Record<number, { frecuencia: number; consecuencia: number; complejidad: number }>
  >({})
  const [prioridadAuto, setPrioridadAuto] = useState<FuncionCalificada[]>([])
  const [notasDesempeno, setNotasDesempeno] = useState<Record<number, number>>({})
  const [califsComportamiento, setCalifsComportamiento] = useState<Record<string, number>>({})
  const [enviando, setEnviando] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [resultado, setResultado] = useState<{ desempeno: number; comportamiento: number | null } | null>(null)

  const empleados: EmpleadoOpcion[] = useMemo(
    () =>
      (empleadosQuery.data ?? []).map((e) => ({
        id: e.id,
        nombre: e.nombre,
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        cargoId: e.cargo_id ?? (e.cargos as any)?.id ?? null,
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        cargoNombre: (e.cargos as any)?.nombre ?? null,
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        cargoKey: (e.cargos as any)?.cargo_key ?? null,
      })),
    [empleadosQuery.data]
  )
  const empleadoSel = empleados.find((e) => e.id === empleadoId) ?? null

  const funcionesQuery = useFuncionesDeCargo(
    empleadoSel?.cargoId ?? null,
    empleadoSel?.cargoKey ?? null
  )
  const funciones = useMemo(() => funcionesQuery.data ?? [], [funcionesQuery.data])
  const prioridad = useMemo(
    () => calcularPrioridadCombinada(funciones, califsFunciones, prioridadAuto),
    [funciones, califsFunciones, prioridadAuto]
  )
  const incluidas = prioridad.filter((f) => f.incluida)
  const competencias = competenciasQuery.data ?? []

  async function confirmarIdentidad() {
    setErrorIdentidad(null)
    if (!evaluadorNombre.trim()) {
      setErrorIdentidad("Ingresa tu nombre completo.")
      return
    }
    if (!empleadoSel) {
      setErrorIdentidad("Selecciona al empleado que vas a evaluar.")
      return
    }
    if (!rol) {
      setErrorIdentidad("Selecciona tu rol.")
      return
    }
    setVerificando(true)
    try {
      const [dup, dupComp, auto] = await Promise.all([
        yaExisteEvaluacion(empleadoSel.id, rol),
        yaExisteComportamiento(empleadoSel.id, rol),
        obtenerPrioridadAuto(empleadoSel.id),
      ])
      if (dup && dupComp) {
        setErrorIdentidad(
          `Ya existe una evaluación completa de "${empleadoSel.nombre}" como ${rolLabel(rol)}. No se puede duplicar.`
        )
        return
      }
      setPrioridadAuto(auto)
      setStep(dup ? 3 : 1) // si el desempeño ya está pero comportamientos no, saltar directo
      if (dup && !dupComp) setStep(3)
    } catch (e) {
      setErrorIdentidad(e instanceof Error ? e.message : "Error al verificar.")
    } finally {
      setVerificando(false)
    }
  }

  function setCalifFuncion(idx: number, campo: "frecuencia" | "consecuencia" | "complejidad", v: number) {
    setCalifsFunciones((prev) => {
      const actual = prev[idx] ?? { frecuencia: 0, consecuencia: 0, complejidad: 0 }
      return { ...prev, [idx]: { ...actual, [campo]: v } }
    })
  }

  async function continuarDesdeFunciones() {
    if (!empleadoSel || !rol) return
    setEnviando(true)
    setError(null)
    try {
      await guardarCalificacionFunciones({
        empresaId: empresa.id,
        empleadoId: empleadoSel.id,
        cargoId: empleadoSel.cargoId,
        cargoNombre: empleadoSel.cargoNombre,
        empleadoNombre: empleadoSel.nombre,
        evaluadorNombre,
        rol: rolParaCalificacionFunciones(rol),
        calificaciones: prioridad.map((f) => ({
          idx: f.idx,
          funcion: f.descripcion_funcion,
          frecuencia: f.frecuencia,
          consecuencia: f.consecuencia,
          complejidad: f.complejidad,
          total: f.puntaje_prioridad,
        })),
      })
      setStep(2)
    } catch (e) {
      setError(e instanceof Error ? e.message : "Error al guardar la calificación de funciones.")
    } finally {
      setEnviando(false)
    }
  }

  async function continuarDesdeDesempeno() {
    if (!empleadoSel || !rol) return
    setEnviando(true)
    setError(null)
    try {
      const r = await guardarEvaluacionDesempeno({
        empresaId: empresa.id,
        empleadoId: empleadoSel.id,
        cargoId: empleadoSel.cargoId,
        empleadoNombre: empleadoSel.nombre,
        evaluadorNombre,
        tipo: rol,
        funciones: prioridad,
        calificaciones: notasDesempeno,
      })
      setResultado((prev) => ({ desempeno: r.promedio, comportamiento: prev?.comportamiento ?? null }))
      setStep(competencias.length ? 3 : 4)
    } catch (e) {
      setError(e instanceof Error ? e.message : "Error al guardar la evaluación de desempeño.")
    } finally {
      setEnviando(false)
    }
  }

  async function finalizarComportamientos() {
    if (!empleadoSel || !rol) return
    setEnviando(true)
    setError(null)
    try {
      const r = await guardarComportamientos({
        empresaId: empresa.id,
        empleadoId: empleadoSel.id,
        empleadoNombre: empleadoSel.nombre,
        evaluadorNombre,
        rol,
        calificaciones: competencias.map((c) => ({
          competenciaId: c.id,
          valor: califsComportamiento[c.id],
        })).filter((c) => c.valor),
      })
      setResultado((prev) => ({ desempeno: prev?.desempeno ?? 0, comportamiento: r.promedio }))
      setStep(4)
    } catch (e) {
      setError(e instanceof Error ? e.message : "Error al guardar los comportamientos.")
    } finally {
      setEnviando(false)
    }
  }

  const stepLabels = ["Identificación", "Calificar funciones", "Evaluar desempeño", "Comportamientos", "Resultado"]

  return (
    <PageShell title="SISDEC" subtitle={`Evaluación 360 · ${empresa.nombre}`} pill="Evaluador">
      <div className="mb-5 flex flex-wrap gap-2">
        {stepLabels.map((l, i) => (
          <Badge key={l} variant={i === step ? "default" : "outline"} className={i < step ? "opacity-60" : ""}>
            {i + 1}. {l}
          </Badge>
        ))}
      </div>

      {step === 0 && (
        <Card>
          <CardContent className="space-y-4 pt-6">
            <div>
              <label htmlFor="evaluador-nombre" className="mb-1.5 block text-sm font-medium">
                Tu nombre completo *
              </label>
              <Input
                id="evaluador-nombre"
                name="evaluadorNombre"
                value={evaluadorNombre}
                onChange={(e) => setEvaluadorNombre(e.target.value)}
                placeholder="Ej: Carlos Pérez"
              />
            </div>
            <div>
              <label htmlFor="evaluador-empleado" className="mb-1.5 block text-sm font-medium">
                Empleado a evaluar *
              </label>
              <Select
                value={empleadoId}
                onValueChange={(v) => setEmpleadoId(v ?? "")}
                items={Object.fromEntries(
                  empleados.map((e) => [
                    e.id,
                    `${e.nombre}${e.cargoNombre ? " · " + e.cargoNombre : ""}`,
                  ])
                )}
              >
                <SelectTrigger id="evaluador-empleado" className="w-full">
                  <SelectValue placeholder="Selecciona un empleado" />
                </SelectTrigger>
                <SelectContent>
                  {empleados.map((e) => (
                    <SelectItem key={e.id} value={e.id}>
                      {e.nombre} {e.cargoNombre ? `· ${e.cargoNombre}` : ""}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div>
              {/* No es <label>: "Tu rol" encabeza un grupo de botones, no
                  un solo campo — un label sin for ni anidar dispara "No
                  label associated with a form field". Un div con id +
                  role="group"/aria-labelledby es lo correcto acá. */}
              <div id="evaluador-rol-label" className="mb-1.5 block text-sm font-medium">
                Tu rol *
              </div>
              <div
                role="group"
                aria-labelledby="evaluador-rol-label"
                className="grid grid-cols-2 gap-2 sm:grid-cols-5"
              >
                {ROLES.map((r) => (
                  <button
                    key={r.v}
                    type="button"
                    onClick={() => setRol(r.v)}
                    className={`rounded-lg border p-2 text-xs font-medium transition-colors ${
                      rol === r.v ? "border-foreground bg-foreground text-background" : "border-border hover:border-brand"
                    }`}
                  >
                    {r.label}
                  </button>
                ))}
              </div>
            </div>
            {errorIdentidad && <p className="text-sm font-medium text-destructive">{errorIdentidad}</p>}
            <Button onClick={confirmarIdentidad} disabled={verificando}>
              {verificando ? "Verificando…" : "Continuar →"}
            </Button>
          </CardContent>
        </Card>
      )}

      {step === 1 && empleadoSel && (
        <Card>
          <CardContent className="space-y-5 pt-6">
            <p className="text-sm text-muted-foreground">
              Califica cada función de <strong>{empleadoSel.nombre}</strong> por
              frecuencia, consecuencia de errores y complejidad.
            </p>
            {funcionesQuery.isLoading && <LoadingScreen />}
            {funciones.map((f, idx) => (
              <div key={idx} className="space-y-3 rounded-xl border border-border p-4">
                <div className="text-sm font-medium text-foreground">{idx + 1}. {f}</div>
                <ScalePicker opciones={OPCIONES_FRECUENCIA} value={califsFunciones[idx]?.frecuencia} onChange={(v) => setCalifFuncion(idx, "frecuencia", v)} name={`f-${idx}`} />
                <ScalePicker opciones={OPCIONES_CONSECUENCIA} value={califsFunciones[idx]?.consecuencia} onChange={(v) => setCalifFuncion(idx, "consecuencia", v)} name={`c-${idx}`} />
                <ScalePicker opciones={OPCIONES_COMPLEJIDAD} value={califsFunciones[idx]?.complejidad} onChange={(v) => setCalifFuncion(idx, "complejidad", v)} name={`x-${idx}`} />
              </div>
            ))}
            {error && <p className="text-sm font-medium text-destructive">{error}</p>}
            <Button onClick={continuarDesdeFunciones} disabled={enviando}>
              {enviando ? "Guardando…" : "Continuar →"}
            </Button>
          </CardContent>
        </Card>
      )}

      {step === 2 && empleadoSel && (
        <Card>
          <CardContent className="space-y-5 pt-6">
            <p className="text-sm text-muted-foreground">
              Evalúa el desempeño real de <strong>{empleadoSel.nombre}</strong> en
              sus funciones más prioritarias (combinando tu calificación con la
              autoevaluación, cuando existe).
            </p>
            {incluidas.map((f) => (
              <div key={f.idx} className="space-y-3 rounded-xl border border-border p-4">
                <div className="text-sm font-medium text-foreground">{f.descripcion_funcion}</div>
                <ScalePicker
                  opciones={ESCALA_DESEMPENO}
                  value={notasDesempeno[f.idx]}
                  onChange={(v) => setNotasDesempeno((prev) => ({ ...prev, [f.idx]: v }))}
                  name={`nota-${f.idx}`}
                />
              </div>
            ))}
            {error && <p className="text-sm font-medium text-destructive">{error}</p>}
            <Button onClick={continuarDesdeDesempeno} disabled={enviando || incluidas.some((f) => !notasDesempeno[f.idx])}>
              {enviando ? "Guardando…" : "Continuar →"}
            </Button>
          </CardContent>
        </Card>
      )}

      {step === 3 && empleadoSel && (
        <Card>
          <CardContent className="space-y-5 pt-6">
            {competencias.length ? (
              <>
                <p className="text-sm text-muted-foreground">
                  Califica del 2 al 10 las competencias de comportamiento de{" "}
                  <strong>{empleadoSel.nombre}</strong>.
                </p>
                {competencias.map((c) => (
                  <div key={c.id} className="space-y-3 rounded-xl border border-border p-4">
                    <div className="text-sm font-medium text-foreground">{c.nombre}</div>
                    {c.descripcion && <p className="text-xs text-muted-foreground">{c.descripcion}</p>}
                    <ScalePicker
                      opciones={ESCALA_DESEMPENO}
                      value={califsComportamiento[c.id]}
                      onChange={(v) => setCalifsComportamiento((prev) => ({ ...prev, [c.id]: v }))}
                      name={`comp-${c.id}`}
                    />
                  </div>
                ))}
              </>
            ) : (
              <p className="text-sm text-muted-foreground">
                Esta empresa todavía no configuró competencias de comportamiento. Se omite este paso.
              </p>
            )}
            {error && <p className="text-sm font-medium text-destructive">{error}</p>}
            <Button onClick={finalizarComportamientos} disabled={enviando}>
              {enviando ? "Guardando…" : "Finalizar evaluación"}
            </Button>
          </CardContent>
        </Card>
      )}

      {step === 4 && resultado && (
        <Card>
          <CardContent className="flex flex-col items-center gap-3 py-14 text-center">
            <CircleCheck className="size-9 text-success" strokeWidth={1.5} />
            <h2 className="font-heading text-xl">Evaluación registrada</h2>
            <div className="flex gap-8">
              <div>
                <div className="text-2xl font-bold text-foreground">{resultado.desempeno.toFixed(1)}</div>
                <div className="text-xs text-muted-foreground">Desempeño</div>
              </div>
              {resultado.comportamiento !== null && (
                <div>
                  <div className="text-2xl font-bold text-foreground">{resultado.comportamiento.toFixed(1)}</div>
                  <div className="text-xs text-muted-foreground">Comportamientos</div>
                </div>
              )}
            </div>
            <p className="max-w-sm text-sm text-muted-foreground">
              Gracias por completar la evaluación. Los resultados ya están
              disponibles para el administrador.
            </p>
          </CardContent>
        </Card>
      )}
    </PageShell>
  )
}

function rolLabel(rol: TipoEvaluacion) {
  return ROLES.find((r) => r.v === rol)?.label ?? rol
}

function LoadingScreen() {
  return (
    <div className="flex justify-center py-6">
      <div className="size-6 animate-spin rounded-full border-2 border-muted border-t-primary" />
    </div>
  )
}

function ErrorScreen({ titulo, mensaje }: { titulo: string; mensaje: string }) {
  return (
    <div className="flex min-h-svh flex-col items-center justify-center gap-3 bg-background p-6 text-center">
      <TriangleAlert className="size-9 text-warning" strokeWidth={1.5} />
      <h1 className="font-heading text-xl text-foreground">{titulo}</h1>
      <p className="max-w-sm text-sm text-muted-foreground">{mensaje}</p>
    </div>
  )
}
