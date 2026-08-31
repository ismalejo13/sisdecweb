import { useMemo, useState, useEffect } from "react"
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
import { ESCALA_DESEMPENO } from "@/lib/escalas"
import { useFuncionesDeCargo } from "@/features/cargos/api"
import { useCompetenciasAplicables } from "@/features/competencias/api"
import { usePromocionActivaDeEmpleado } from "@/features/promociones/api"
import { useEmpleadoCargosAdicionales } from "@/features/empleados/api"
import type { TipoEvaluacion } from "@/types/database"
import type { FuncionCalificada } from "@/features/autoevaluacion/api"
import {
  useEmpleadosParaEvaluar,
  yaExisteEvaluacion,
  yaExisteComportamiento,
  obtenerPrioridadAuto,
  guardarEvaluacionDesempeno,
  guardarComportamientos,
  calcularPrioridadCombinada,
  yaExisteCalificacionFunciones,
  obtenerCalificacionFuncionesGuardada,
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

type EmpleadoOpcion = {
  id: string
  nombre: string
  cargoId: string | null
  cargoNombre: string | null
  cargoKey: string | null
  area: string | null
}

function EvaluadorWizard({ empresa }: { empresa: { id: string; nombre: string } }) {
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
  // "Esta función no es de mi cargo": el evaluador la saca por completo
  // de la calificación (ni prioridad ni desempeño). Distinto de
  // `overridesIncluida`, que es "sí es mi cargo, pero quiero
  // incluirla/excluirla a mano" en el paso de revisión de funciones
  // claves, después de ver el corte automático.
  const [excluidasManualmente] = useState<Set<number>>(new Set())
  const [overridesIncluida] = useState<Record<number, boolean>>({})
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

  const competenciasQuery = useCompetenciasAplicables(
    empresa.id,
    cargoAUsar.id,
    empleadoSel?.area ?? null
  )

  const funcionesQuery = useFuncionesDeCargo(
    cargoAUsar.id,
    cargoAUsar.id === empleadoSel?.cargoId ? empleadoSel?.cargoKey : null
  )
  const funciones = useMemo(() => funcionesQuery.data ?? [], [funcionesQuery.data])
  const prioridadCruda = useMemo(
    () => calcularPrioridadCombinada(funciones, califsFunciones, prioridadAuto),
    [funciones, califsFunciones, prioridadAuto]
  )
  // Saca las marcadas "no es de mi cargo", aplica los ajustes manuales
  // del paso de revisión, y ordena por prioridad (mayor primero) — el
  // mismo orden que usa la autoevaluación, para que las funciones
  // aparezcan siempre en el mismo orden en todas las pantallas.
  const prioridad = useMemo(
    () =>
      prioridadCruda
        .filter((f) => !excluidasManualmente.has(f.idx))
        .map((f) => ({ ...f, incluida: overridesIncluida[f.idx] ?? f.incluida }))
        .sort((a, b) => b.puntaje_prioridad - a.puntaje_prioridad),
    [prioridadCruda, excluidasManualmente, overridesIncluida]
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
    const hasOpcionesCargo = !!promocionQuery.data || (cargosAdicionalesQuery.data && cargosAdicionalesQuery.data.length > 0)
    if (hasOpcionesCargo && !cargoEvaluadoId) {
      setErrorIdentidad("Este empleado tiene opciones de cargo adicionales. Por favor, selecciona bajo qué cargo lo vas a evaluar (arriba).")
      return
    }

    setVerificando(true)
    try {
      const [dup, dupComp, auto, yaCalificoFunciones] = await Promise.all([
        yaExisteEvaluacion(empleadoSel.id, rol, cargoAUsar.id),
        yaExisteComportamiento(empleadoSel.id, rol),
        obtenerPrioridadAuto(empleadoSel.id, cargoAUsar.id),
        yaExisteCalificacionFunciones(empleadoSel.id, "jefe", cargoAUsar.id),
      ])
      if (dup && dupComp) {
        setErrorIdentidad(
          `Ya existe una evaluación completa de "${empleadoSel.nombre}" como ${rolLabel(rol)}. No se puede duplicar.`
        )
        return
      }
      setPrioridadAuto(auto)

      if (!yaCalificoFunciones) {
        setErrorIdentidad(
          `Aún no se ha realizado la priorización de funciones para este cargo. Ve al módulo "Calificación de Funciones" y completa ese paso primero.`
        )
        return
      }

      if (auto.length === 0) {
        setErrorIdentidad(
          `El empleado aún no ha realizado su Autoevaluación. Debes esperar a que la complete para poder evaluar las funciones combinadas definitivas.`
        )
        return
      }

      if (dup && !dupComp) {
        // Desempeño ya está, falta comportamientos -> saltar directo.
        setResultado({ desempeno: dup.promedio ?? 0, comportamiento: null })
        setStep(4)
      } else {
        // Funciones claves ya están calificadas por el jefe, ir directo a desempeño
        const guardadas = await obtenerCalificacionFuncionesGuardada(
          empleadoSel.id,
          "jefe",
          cargoAUsar.id
        )
        setCalifsFunciones(guardadas)
        setStep(3)
      }
    } catch (e) {
      setErrorIdentidad(e instanceof Error ? e.message : "Error al verificar.")
    } finally {
      setVerificando(false)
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
        cargoId: cargoAUsar.id,
        empleadoNombre: empleadoSel.nombre,
        evaluadorNombre,
        tipo: rol,
        funciones: prioridad,
        calificaciones: notasDesempeno,
      })
      setResultado((prev) => ({ desempeno: r.promedio, comportamiento: prev?.comportamiento ?? null }))
      setStep(competencias.length ? 4 : 5)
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
      setStep(5)
    } catch (e) {
      setError(e instanceof Error ? e.message : "Error al guardar los comportamientos.")
    } finally {
      setEnviando(false)
    }
  }

  const stepLabels = [
    "Identificación",
    "Evaluar desempeño",
    "Comportamientos",
    "Resultado",
  ]

  // Map internal steps (0, 3, 4, 5) to display index
  const getDisplayStep = (internalStep: number) => {
    if (internalStep === 0) return 0;
    if (internalStep === 3) return 1;
    if (internalStep === 4) return 2;
    if (internalStep === 5) return 3;
    return -1;
  };

  const displayStep = getDisplayStep(step);

  return (
    <PageShell title="SISDEC" subtitle={`Evaluación 360 · ${empresa.nombre}`} pill="Evaluador">
      <div className="mb-5 flex flex-wrap gap-2">
        {stepLabels.map((l, i) => (
          <Badge key={l} variant={i === displayStep ? "default" : "outline"} className={i < displayStep ? "opacity-60" : ""}>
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



      {step === 3 && empleadoSel && (
        <Card>
          <CardContent className="space-y-5 pt-6">
            <p className="text-sm text-muted-foreground">
              Evalúa el desempeño real de <strong>{empleadoSel.nombre}</strong> en
              sus funciones claves (combinando tu calificación con la
              autoevaluación, cuando existe).
            </p>
            {incluidas.map((f, i) => (
              <div key={f.idx} className="space-y-3 rounded-xl border border-border p-4">
                <div className="text-sm font-medium text-foreground">{i + 1}. {f.descripcion_funcion}</div>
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

      {step === 4 && empleadoSel && (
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

      {step === 5 && resultado && (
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
