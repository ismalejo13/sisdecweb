import { useMemo, useState, useEffect } from "react"
import { useSearchParams } from "react-router-dom"
import { useQuery } from "@tanstack/react-query"
import { CircleCheck, TriangleAlert, Ban, Undo2 } from "lucide-react"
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
import { Campo } from "@/components/shared/campo"
import {
  OPCIONES_FRECUENCIA,
  OPCIONES_CONSECUENCIA,
  OPCIONES_COMPLEJIDAD,
} from "@/lib/escalas"
import { useFuncionesDeCargo } from "@/features/cargos/api"
import { usePromocionActivaDeEmpleado } from "@/features/promociones/api"
import { useEmpleadoCargosAdicionales } from "@/features/empleados/api"
import type { TipoEvaluacion } from "@/types/database"
import type { FuncionCalificada } from "@/features/autoevaluacion/api"
import {
  useEmpleadosParaEvaluar,
  obtenerPrioridadAuto,
  guardarCalificacionFunciones,
  calcularPrioridadCombinada,
  rolParaCalificacionFunciones,
  yaExisteCalificacionFunciones,
  obtenerCalificacionFuncionesGuardada,
} from "@/features/evaluador/api"

const ROLES: { v: TipoEvaluacion; label: string }[] = [
  { v: "jefe", label: "Jefe directo" },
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

export function CalificacionPage() {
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

  return <CalificacionWizard empresa={empresaQuery.data} />
}

type EmpleadoOpcion = {
  id: string
  nombre: string
  cargoId: string | null
  cargoNombre: string | null
  cargoKey: string | null
  area: string | null
}

function CalificacionWizard({ empresa }: { empresa: { id: string; nombre: string } }) {
  const empleadosQuery = useEmpleadosParaEvaluar(empresa.id)

  const [step, setStep] = useState(0)
  const [evaluadorNombre, setEvaluadorNombre] = useState("")
  const [empleadoId, setEmpleadoId] = useState("")
  const [cargoEvaluadoId, setCargoEvaluadoId] = useState<string | null>(null)
  
  useEffect(() => {
    setCargoEvaluadoId(null)
  }, [empleadoId])

  const [rol, setRol] = useState<TipoEvaluacion | "">("")
  const [errorIdentidad, setErrorIdentidad] = useState<string | null>(null)
  const [verificando, setVerificando] = useState(false)

  const [califsFunciones, setCalifsFunciones] = useState<
    Record<number, { frecuencia: number; consecuencia: number; complejidad: number }>
  >({})
  const [prioridadAuto, setPrioridadAuto] = useState<FuncionCalificada[]>([])
  const [excluidasManualmente, setExcluidasManualmente] = useState<Set<number>>(new Set())
  const [overridesIncluida, setOverridesIncluida] = useState<Record<number, boolean>>({})
  const [enviando, setEnviando] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [finalizado, setFinalizado] = useState(false)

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
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        area: (e.cargos as any)?.departamento ?? null,
      })),
    [empleadosQuery.data]
  )
  const empleadoSel = empleados.find((e) => e.id === empleadoId) ?? null

  const promocionQuery = usePromocionActivaDeEmpleado(empleadoSel?.id ?? null)
  const cargosAdicionalesQuery = useEmpleadoCargosAdicionales(empleadoSel?.id ?? null)

  const cargoAUsar = useMemo(() => {
    if (!cargoEvaluadoId || cargoEvaluadoId === empleadoSel?.cargoId) {
      return { id: empleadoSel?.cargoId ?? null, nombre: empleadoSel?.cargoNombre ?? null, esPromocion: false }
    }
    if (promocionQuery.data?.cargo_destino_id === cargoEvaluadoId) {
      return { id: cargoEvaluadoId, nombre: promocionQuery.data.cargo_destino?.nombre ?? "Cargo", esPromocion: true }
    }
    const extra = cargosAdicionalesQuery.data?.find((c) => c.cargo_id === cargoEvaluadoId)
    if (extra) {
      return { id: cargoEvaluadoId, nombre: extra.cargos?.nombre ?? "Cargo", esPromocion: false }
    }
    return { id: empleadoSel?.cargoId ?? null, nombre: empleadoSel?.cargoNombre ?? null, esPromocion: false }
  }, [cargoEvaluadoId, empleadoSel, promocionQuery.data, cargosAdicionalesQuery.data])

  const funcionesQuery = useFuncionesDeCargo(
    cargoAUsar.id,
    cargoAUsar.id === empleadoSel?.cargoId ? empleadoSel?.cargoKey : null
  )
  const funciones = useMemo(() => funcionesQuery.data ?? [], [funcionesQuery.data])
  const prioridadCruda = useMemo(
    () => calcularPrioridadCombinada(funciones, califsFunciones, prioridadAuto),
    [funciones, califsFunciones, prioridadAuto]
  )
  const prioridad = useMemo(
    () =>
      prioridadCruda
        .filter((f) => !excluidasManualmente.has(f.idx))
        .map((f) => ({ ...f, incluida: overridesIncluida[f.idx] ?? f.incluida }))
        .sort((a, b) => b.puntaje_prioridad - a.puntaje_prioridad),
    [prioridadCruda, excluidasManualmente, overridesIncluida]
  )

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
    const hasOpcionesCargo = !!promocionQuery.data || (cargosAdicionalesQuery.data && cargosAdicionalesQuery.data.length > 0)
    if (hasOpcionesCargo && !cargoEvaluadoId) {
      setErrorIdentidad("Este empleado tiene opciones de cargo adicionales. Por favor, selecciona bajo qué cargo lo vas a evaluar (arriba).")
      return
    }

    setVerificando(true)
    try {
      const [yaAprobo, auto, yaCalificoJefe] = await Promise.all([
        yaExisteCalificacionFunciones(empleadoSel.id, "aprobado", cargoAUsar.id),
        obtenerPrioridadAuto(empleadoSel.id, cargoAUsar.id), // Retorna las funciones auto si existen
        yaExisteCalificacionFunciones(empleadoSel.id, "jefe", cargoAUsar.id),
      ])
      
      const yaCalificoAuto = auto.length > 0
      setPrioridadAuto(auto)

      if (yaAprobo) {
        setStep(4) // Ya completó todo
        return
      }

      if (yaCalificoAuto) {
        // Jefe y Empleado calificaron, toca Aprobar
        const guardadasJefe = await obtenerCalificacionFuncionesGuardada(
          empleadoSel.id,
          "jefe",
          cargoAUsar.id
        )
        setCalifsFunciones(guardadasJefe)
        setStep(3) // Pantalla de aprobación
        return
      }

      if (yaCalificoJefe) {
        // Jefe ya calificó pero empleado aún no
        setStep(2) // Pantalla de espera
        return
      }

      // Jefe no ha calificado
      setStep(1) // Jefe califica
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

  async function guardarCalificacionJefe() {
    if (!empleadoSel || !rol) return
    setEnviando(true)
    setError(null)
    try {
      const p = calcularPrioridadCombinada(funciones, califsFunciones, [])
      await guardarCalificacionFunciones({
        empresaId: empresa.id,
        empleadoId: empleadoSel.id,
        cargoId: cargoAUsar.id,
        cargoNombre: cargoAUsar.nombre,
        empleadoNombre: empleadoSel.nombre,
        evaluadorNombre,
        rol: "jefe",
        calificaciones: p.map((f) => ({
          idx: f.idx,
          funcion: f.descripcion_funcion,
          frecuencia: f.frecuencia,
          consecuencia: f.consecuencia,
          complejidad: f.complejidad,
          total: f.puntaje_prioridad,
        })),
      })
      setStep(2) // Ahora esperar al empleado
    } catch (e) {
      setError(e instanceof Error ? e.message : "Error al guardar la calificación del jefe.")
    } finally {
      setEnviando(false)
    }
  }

  async function guardarAprobacionFinal() {
    if (!empleadoSel || !rol) return
    setEnviando(true)
    setError(null)
    try {
      await guardarCalificacionFunciones({
        empresaId: empresa.id,
        empleadoId: empleadoSel.id,
        cargoId: cargoAUsar.id,
        cargoNombre: cargoAUsar.nombre,
        empleadoNombre: empleadoSel.nombre,
        evaluadorNombre,
        rol: "aprobado",
        calificaciones: prioridad.map((f) => ({
          idx: f.idx,
          funcion: f.descripcion_funcion,
          frecuencia: f.frecuencia,
          consecuencia: f.consecuencia,
          complejidad: f.complejidad,
          total: f.puntaje_prioridad,
          incluida: f.incluida
        })),
      })
      setStep(4) // Completado
      setFinalizado(true)
    } catch (e) {
      setError(e instanceof Error ? e.message : "Error al aprobar las funciones.")
    } finally {
      setEnviando(false)
    }
  }

  const stepLabels = [
    "Identificación",
    "Calificar",
    "Esperando Empleado",
    "Aprobar Prioridades",
    "Completado"
  ]

  return (
    <PageShell title="SISDEC" subtitle={`Calificación de Funciones · ${empresa.nombre}`} pill="Evaluador">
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
            
            {empleadoId && empleadoSel && (!!promocionQuery.data || (cargosAdicionalesQuery.data && cargosAdicionalesQuery.data.length > 0)) && (
              <div className="animate-in fade-in slide-in-from-top-2">
                <label className="mb-1.5 block text-sm font-medium" htmlFor="evaluador-cargo">
                  ¿Bajo qué cargo vas a evaluar? *
                </label>
                <Select
                  value={cargoEvaluadoId ?? ""}
                  onValueChange={setCargoEvaluadoId}
                >
                  <SelectTrigger id="evaluador-cargo" className="w-full">
                    <SelectValue placeholder="Selecciona el cargo a evaluar" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value={empleadoSel.cargoId ?? "main"}>
                      {empleadoSel.cargoNombre ?? "Sin cargo principal"} (Cargo actual)
                    </SelectItem>
                    {promocionQuery.data && (
                      <SelectItem value={promocionQuery.data.cargo_destino_id}>
                        {promocionQuery.data.cargo_destino?.nombre} (Promoción)
                      </SelectItem>
                    )}
                    {cargosAdicionalesQuery.data?.map((c) => (
                      <SelectItem key={c.cargo_id} value={c.cargo_id}>
                        {c.cargos?.nombre} (Cargo adicional)
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            )}

            <div>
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
              Como jefe directo, debes calificar primero cada función de <strong>{empleadoSel.nombre}</strong> (Cargo: {cargoAUsar.nombre}) por
              frecuencia, consecuencia de errores y complejidad.
            </p>
            {funcionesQuery.isLoading && <LoadingScreen />}
            {funciones.map((f, idx) => {
              const excluida = excluidasManualmente.has(idx)
              return (
                <div
                  key={idx}
                  className={`space-y-3 rounded-xl border p-4 ${excluida ? "border-border bg-muted/40 opacity-60" : "border-border"}`}
                >
                  <div className="text-sm font-medium text-foreground">{idx + 1}. {f}</div>
                  {!excluida && (
                    <>
                      <Campo label="Frecuencia">
                        <ScalePicker opciones={OPCIONES_FRECUENCIA} value={califsFunciones[idx]?.frecuencia} onChange={(v) => setCalifFuncion(idx, "frecuencia", v)} name={`f-${idx}`} />
                      </Campo>
                      <Campo label="Consecuencia de errores">
                        <ScalePicker opciones={OPCIONES_CONSECUENCIA} value={califsFunciones[idx]?.consecuencia} onChange={(v) => setCalifFuncion(idx, "consecuencia", v)} name={`c-${idx}`} />
                      </Campo>
                      <Campo label="Complejidad">
                        <ScalePicker opciones={OPCIONES_COMPLEJIDAD} value={califsFunciones[idx]?.complejidad} onChange={(v) => setCalifFuncion(idx, "complejidad", v)} name={`x-${idx}`} />
                      </Campo>
                    </>
                  )}
                </div>
              )
            })}
            {error && <p className="text-sm font-medium text-destructive">{error}</p>}
            <Button onClick={guardarCalificacionJefe} disabled={enviando || funciones.some((_, idx) => !califsFunciones[idx]?.frecuencia || !califsFunciones[idx]?.consecuencia || !califsFunciones[idx]?.complejidad)}>
              {enviando ? "Guardando..." : "Guardar mis Prioridades →"}
            </Button>
          </CardContent>
        </Card>
      )}

      {step === 2 && empleadoSel && (
        <Card>
          <CardContent className="space-y-5 pt-6 text-center">
            <TriangleAlert className="size-9 text-warning mx-auto" strokeWidth={1.5} />
            <p className="text-sm text-muted-foreground">
              Ya calificaste tus prioridades como Jefe para <strong>{empleadoSel.nombre}</strong>. Ahora el empleado debe ingresar y realizar su propia calificación de prioridades.
            </p>
            <p className="text-sm text-muted-foreground">
              Vuelve a esta pantalla cuando el empleado haya terminado para revisar el promedio y aprobar la lista definitiva de funciones.
            </p>
          </CardContent>
        </Card>
      )}

      {step === 3 && empleadoSel && (
        <Card>
          <CardContent className="space-y-4 pt-6">
            <p className="text-sm text-muted-foreground">
              Estas son las funciones claves de <strong>{empleadoSel.nombre}</strong>{" "}
              (Cargo: {cargoAUsar.nombre}) tras el promedio entre tu calificación y la de él/ella. Revisa y aprueba si estas son las que van.
              Si quieres agregar o quitar alguna manualmente, puedes hacerlo acá antes de aprobar.
            </p>
            <div className="space-y-2">
              {prioridad.map((f) => (
                <div
                  key={f.idx}
                  className={`flex items-center justify-between gap-3 rounded-lg border p-3 text-sm ${
                    f.incluida ? "border-brand-border bg-brand-soft" : "border-border opacity-60"
                  }`}
                >
                  <span>{f.descripcion_funcion}</span>
                  <div className="flex shrink-0 items-center gap-2">
                    <Badge variant={f.incluida ? "default" : "outline"}>
                      {f.puntaje_prioridad.toFixed(1)}
                    </Badge>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() =>
                        setOverridesIncluida((prev) => ({ ...prev, [f.idx]: !f.incluida }))
                      }
                    >
                      {f.incluida ? "Quitar de claves" : "Marcar como clave"}
                    </Button>
                  </div>
                </div>
              ))}
            </div>
            {error && <p className="text-sm font-medium text-destructive">{error}</p>}
            <div className="flex gap-2">
              <Button onClick={guardarAprobacionFinal} disabled={enviando}>
                {enviando ? "Guardando…" : "Aprobar Lista Definitiva →"}
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      {step === 4 && (
        <Card>
          <CardContent className="flex flex-col items-center gap-3 py-14 text-center">
            <CircleCheck className="size-9 text-success" strokeWidth={1.5} />
            <h2 className="font-heading text-xl">Prioridades Aprobadas</h2>
            <p className="max-w-sm text-sm text-muted-foreground">
              Se ha guardado la priorización de funciones definitiva para este cargo. Ahora puedes proceder a realizar la Evaluación de Desempeño 360°.
            </p>
          </CardContent>
        </Card>
      )}
    </PageShell>
  )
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
