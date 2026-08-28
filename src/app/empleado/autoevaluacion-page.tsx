import { useMemo, useState } from "react"
import { useSearchParams } from "react-router-dom"
import { CircleCheck, TriangleAlert, Clock } from "lucide-react"
import { setEmpresaToken } from "@/lib/supabase"
import { PageShell } from "@/components/shared/page-shell"
import { Card, CardContent } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { ScalePicker } from "@/components/shared/scale-picker"
import { Campo } from "@/components/shared/campo"
import {
  OPCIONES_FRECUENCIA,
  OPCIONES_CONSECUENCIA,
  OPCIONES_COMPLEJIDAD,
  ESCALA_DESEMPENO,
} from "@/lib/escalas"
import { useFuncionesDeCargo } from "@/features/cargos/api"
import {
  useEmpleado,
  useAutoevaluacionExistente,
  useAutoevaluacionComportamientosExistente,
  useJefeYaCalificoFunciones,
  useCalificacionJefe,
  calcularPrioridad,
  guardarAutoevaluacion,
  type FuncionCalificada,
} from "@/features/autoevaluacion/api"
import { calcularPrioridadCombinada, guardarComportamientos } from "@/features/evaluador/api"
import { useCompetenciasAplicables } from "@/features/competencias/api"
import { usePromocionActivaDeEmpleado } from "@/features/promociones/api"
import { useEmpleadoCargosAdicionales } from "@/features/empleados/api"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"

export function AutoevaluacionPage() {
  const [params] = useSearchParams()
  const empresaToken = params.get("empresa") || params.get("e")
  const empleadoId = params.get("empleado")
  setEmpresaToken(empresaToken)

  // Los hooks se llaman siempre, sin importar si faltan params —
  // enabled:false los deja inertes en vez de violar las reglas de hooks
  // (antes había un `return` temprano ANTES de estos hooks).
  const [cargoEvaluadoId, setCargoEvaluadoId] = useState<string | null>(null)

  const empleadoQuery = useEmpleado(empleadoId)
  const empleado = empleadoQuery.data

  const promocionQuery = usePromocionActivaDeEmpleado(empleadoId)
  const cargosAdicionalesQuery = useEmpleadoCargosAdicionales(empleadoId)

  const cargoAUsar = useMemo(() => {
    if (!cargoEvaluadoId || cargoEvaluadoId === empleado?.cargos?.id) {
      return { id: empleado?.cargos?.id ?? null, nombre: empleado?.cargos?.nombre ?? null, cargoKey: empleado?.cargos?.cargo_key ?? null }
    }
    if (promocionQuery.data?.cargo_destino_id === cargoEvaluadoId) {
      return { id: cargoEvaluadoId, nombre: promocionQuery.data.cargo_destino?.nombre ?? "Cargo", cargoKey: null }
    }
    const extra = cargosAdicionalesQuery.data?.find((c) => c.cargo_id === cargoEvaluadoId)
    if (extra) {
      return { id: cargoEvaluadoId, nombre: extra.cargos?.nombre ?? "Cargo", cargoKey: null }
    }
    return { id: empleado?.cargos?.id ?? null, nombre: empleado?.cargos?.nombre ?? null, cargoKey: empleado?.cargos?.cargo_key ?? null }
  }, [cargoEvaluadoId, empleado, promocionQuery.data, cargosAdicionalesQuery.data])

  const existenteQuery = useAutoevaluacionExistente(empleadoId, cargoAUsar.id)
  const comportamientosQuery = useAutoevaluacionComportamientosExistente(empleadoId)
  const jefeCalificoQuery = useJefeYaCalificoFunciones(empleadoId, cargoAUsar.id)

  if (!empresaToken || !empleadoId) {
    return (
      <ErrorScreen
        titulo="Link inválido"
        mensaje="Este enlace no tiene la información necesaria (empresa/empleado). Vuelve a generarlo desde el formulario de análisis ocupacional."
      />
    )
  }

  if (empleadoQuery.isLoading || promocionQuery.isLoading || cargosAdicionalesQuery.isLoading) {
    return <LoadingScreen />
  }
  if (empleadoQuery.isError || !empleado) {
    return (
      <ErrorScreen
        titulo="Empleado no encontrado"
        mensaje="El enlace no corresponde a ningún registro válido."
      />
    )
  }

  const hasOpcionesCargo = !!promocionQuery.data || (cargosAdicionalesQuery.data && cargosAdicionalesQuery.data.length > 0)
  if (hasOpcionesCargo && !cargoEvaluadoId) {
    return (
      <PageShell title="SISDEC" subtitle="Autoevaluación" pill="Empleado">
        <Card>
          <CardContent className="space-y-4 pt-10 pb-8 px-6">
            <h2 className="text-xl font-heading text-foreground text-center">¿Bajo qué cargo vas a autoevaluarte?</h2>
            <p className="text-sm text-muted-foreground text-center max-w-md mx-auto mb-6">
              Tienes opciones de cargo adicionales activas. Selecciona el cargo correspondiente a esta autoevaluación.
            </p>
            <div className="max-w-xs mx-auto">
              <Select value={cargoEvaluadoId ?? ""} onValueChange={setCargoEvaluadoId}>
                <SelectTrigger className="w-full">
                  <SelectValue placeholder="Selecciona el cargo" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={empleado.cargos?.id ?? "main"}>
                    {empleado.cargos?.nombre ?? "Sin cargo principal"} (Cargo actual)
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
          </CardContent>
        </Card>
      </PageShell>
    )
  }

  if (existenteQuery.isLoading || jefeCalificoQuery.isLoading || comportamientosQuery.isLoading) {
    return <LoadingScreen />
  }
  if (existenteQuery.data && comportamientosQuery.data) {
    return (
      <PageShell title="SISDEC" subtitle="Autoevaluación" pill="Empleado">
        <Card>
          <CardContent className="flex flex-col items-center gap-2 py-14 text-center">
            <CircleCheck className="size-9 text-success" strokeWidth={1.5} />
            <h2 className="font-heading text-xl">Autoevaluación ya finalizada</h2>
            <p className="max-w-sm text-sm text-muted-foreground">
              <strong>{empleadoQuery.data.nombre}</strong> ya tiene una
              autoevaluación registrada. No es necesario volver a completarla.
            </p>
          </CardContent>
        </Card>
      </PageShell>
    )
  }
  // Sin esto, el empleado se autoevalúa contra una prioridad que solo
  // refleja su propia mirada — el criterio real es el promedio con lo
  // que calificó su jefe, y sin eso todavía no hay con qué promediar.
  if (!jefeCalificoQuery.data) {
    return (
      <PageShell title="SISDEC" subtitle="Autoevaluación" pill="Empleado">
        <Card>
          <CardContent className="flex flex-col items-center gap-2 py-14 text-center">
            <Clock className="size-9 text-warning" strokeWidth={1.5} />
            <h2 className="font-heading text-xl">Todavía no podés autoevaluarte</h2>
            <p className="max-w-sm text-sm text-muted-foreground">
              Tu jefe directo tiene que calificar tus funciones primero. En
              cuanto lo haga, volvé a este mismo link para continuar.
            </p>
          </CardContent>
        </Card>
      </PageShell>
    )
  }

  return <Wizard empleado={empleado} cargo={cargoAUsar} dup={existenteQuery.data} dupComp={comportamientosQuery.data} />
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function Wizard({ empleado, cargo, dup, dupComp }: { empleado: any, cargo: { id: string | null, nombre: string | null, cargoKey: string | null }, dup: any, dupComp: any }) {
  const funcionesQuery = useFuncionesDeCargo(cargo.id, cargo.cargoKey)
  const calificacionJefeQuery = useCalificacionJefe(empleado.id, cargo.id)

  const competenciasQuery = useCompetenciasAplicables(empleado.empresa_id, cargo.id, empleado.cargos?.departamento)

  const [step, setStep] = useState(() => {
    if (dup && !dupComp) return 3
    return 0
  })
  const [califs, setCalifs] = useState<
    Record<number, { frecuencia: number; consecuencia: number; complejidad: number }>
  >({})
  const [notas, setNotas] = useState<Record<number, number>>({})
  const [notasComp, setNotasComp] = useState<Record<string, number>>({})
  const [overridesIncluida, setOverridesIncluida] = useState<Record<number, boolean>>({})
  const [enviando, setEnviando] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [resultado, setResultado] = useState<{ desempeno: number; comportamiento: number | null; nivel: string } | null>(
    dup ? { desempeno: dup.promedio, comportamiento: dupComp?.promedio ?? null, nivel: dup.promedio >= 8 ? "Aprobado" : "Reprobado" } : null
  )

  const funciones = useMemo(() => funcionesQuery.data ?? [], [funcionesQuery.data])
  const competencias = useMemo(() => competenciasQuery.data ?? [], [competenciasQuery.data])
  const calificacionJefe = useMemo(() => calificacionJefeQuery.data ?? [], [calificacionJefeQuery.data])
  // La propia mirada del empleado (frecuencia/consecuencia/complejidad
  // que él mismo respondió) — esto, sin combinar con nada, es lo que
  // se guarda como su autoevaluación. Si acá se guardara ya el
  // promedio con el jefe, el día que el jefe vuelva a promediar de
  // nuevo (con lo que ya está promediado) el número se infla en cada
  // vuelta — tiene que quedar siempre el dato crudo de cada quien.
  const prioridadPropia: FuncionCalificada[] = useMemo(
    () => calcularPrioridad(funciones, califs),
    [funciones, califs]
  )
  // Promedio con lo que ya calificó el jefe (no solo la propia mirada
  // del empleado) — el mismo criterio, con el mismo corte fijo, que
  // usa el evaluador 360 del lado del jefe. Se usa solo para decidir
  // qué funciones son claves y mostrarlas en pantalla — no para lo que
  // se guarda de la propia autoevaluación (ver prioridadPropia).
  const prioridadCombinada: FuncionCalificada[] = useMemo(
    () => calcularPrioridadCombinada(funciones, califs, calificacionJefe),
    [funciones, califs, calificacionJefe]
  )
  const prioridad = useMemo(
    () => prioridadCombinada.map((f) => ({ ...f, incluida: overridesIncluida[f.idx] ?? f.incluida })),
    [prioridadCombinada, overridesIncluida]
  )
  // Mismo orden (mayor prioridad primero) que se usa para decidir y
  // mostrar cuáles son las funciones claves un paso antes — así el
  // orden de esta lista es "el que salió de la autoevaluación", que es
  // justo lo que después reutiliza el evaluador 360 para mostrar las
  // mismas funciones en el mismo orden.
  const incluidas = prioridad
    .filter((f) => f.incluida)
    .sort((a, b) => b.puntaje_prioridad - a.puntaje_prioridad)

  if (funcionesQuery.isLoading || calificacionJefeQuery.isLoading) return <LoadingScreen />
  if (!funciones.length) {
    return (
      <ErrorScreen
        titulo="Sin funciones registradas"
        mensaje="Tu cargo todavía no tiene funciones cargadas. Contacta a tu administrador."
      />
    )
  }

  function setCalif(idx: number, campo: "frecuencia" | "consecuencia" | "complejidad", v: number) {
    setCalifs((prev) => {
      const actual = prev[idx] ?? { frecuencia: 0, consecuencia: 0, complejidad: 0 }
      return { ...prev, [idx]: { ...actual, [campo]: v } }
    })
  }

  const stepLabels = ["Autocalificación", "Funciones claves", "Autoevaluación", "Comportamientos", "Resultado"]

  async function enviar() {
    setEnviando(true)
    setError(null)
    try {
      // Se guarda el puntaje PROPIO del empleado (crudo, sin combinar
      // con el jefe), pero con la decisión de "incluida" ya combinada
      // (más los ajustes manuales del paso anterior). Si acá se
      // guardara el puntaje ya combinado, la próxima vez que alguien
      // promedie con este valor (por ejemplo el jefe, al volver a
      // terminar su evaluación) estaría promediando un promedio —el
      // número se va inflando en cada vuelta en vez de mantenerse
      // fiel a lo que cada quien calificó de verdad.
      const funcionesParaGuardar = prioridadPropia.map((f) => {
        const combinado = prioridad.find((p) => p.idx === f.idx)
        return { ...f, incluida: combinado?.incluida ?? f.incluida }
      })
      const r = await guardarAutoevaluacion({
        empresaId: empleado.empresa_id,
        empleadoId: empleado.id,
        cargoId: cargo?.id ?? null,
        nombreEmpleado: empleado.nombre,
        nombreEvaluador: "Autoevaluación",
        funciones: funcionesParaGuardar,
        calificaciones: notas,
      })
      setResultado({ desempeno: r.promedio, comportamiento: null, nivel: r.nivel })
      setStep(3)
    } catch (e) {
      setError(e instanceof Error ? e.message : "Error al guardar la autoevaluación.")
    } finally {
      setEnviando(false)
    }
  }

  async function enviarComportamientos() {
    setEnviando(true)
    setError(null)
    try {
      const { promedio } = await guardarComportamientos({
        empresaId: empleado.empresa_id,
        empleadoId: empleado.id,
        empleadoNombre: empleado.nombre,
        evaluadorNombre: "Autoevaluación",
        rol: "auto",
        calificaciones: Object.entries(notasComp).map(([id, valor]) => ({ competenciaId: id, valor })),
      })
      setResultado((prev) => prev ? { ...prev, comportamiento: promedio } : null)
      setStep(4)
    } catch (e) {
      console.error("Error completo al guardar comportamientos:", e)
      setError(e instanceof Error ? e.message : "Error al guardar las competencias.")
    } finally {
      setEnviando(false)
    }
  }

  return (
    <PageShell
      title="SISDEC"
      subtitle={`Autoevaluación · ${cargo?.nombre ?? ""}`}
      pill="Empleado"
    >
      <div className="mb-5 flex flex-wrap gap-2">
        {stepLabels.map((l, i) => (
          <Badge
            key={l}
            variant={i === step ? "default" : "outline"}
            className={i < step ? "opacity-60" : ""}
          >
            {i + 1}. {l}
          </Badge>
        ))}
      </div>

      {step === 0 && (
        <Card>
          <CardContent className="space-y-5 pt-6">
            <p className="text-sm text-muted-foreground">
              Para cada función, califica frecuencia, consecuencia de errores
              y complejidad. Con esto el sistema calcula cuáles son tus
              funciones claves.
            </p>
            {funciones.map((f, idx) => (
              <div key={idx} className="space-y-3 rounded-xl border border-border p-4">
                <div className="text-sm font-medium text-foreground">
                  {idx + 1}. {f}
                </div>
                <Campo label="Frecuencia">
                  <ScalePicker
                    opciones={OPCIONES_FRECUENCIA}
                    value={califs[idx]?.frecuencia}
                    onChange={(v) => setCalif(idx, "frecuencia", v)}
                    name={`frecuencia-${idx}`}
                  />
                </Campo>
                <Campo label="Consecuencia de errores">
                  <ScalePicker
                    opciones={OPCIONES_CONSECUENCIA}
                    value={califs[idx]?.consecuencia}
                    onChange={(v) => setCalif(idx, "consecuencia", v)}
                    name={`consecuencia-${idx}`}
                  />
                </Campo>
                <Campo label="Complejidad">
                  <ScalePicker
                    opciones={OPCIONES_COMPLEJIDAD}
                    value={califs[idx]?.complejidad}
                    onChange={(v) => setCalif(idx, "complejidad", v)}
                    name={`complejidad-${idx}`}
                  />
                </Campo>
              </div>
            ))}
            <Button onClick={() => setStep(1)}>Continuar →</Button>
          </CardContent>
        </Card>
      )}

      {step === 1 && (
        <Card>
          <CardContent className="space-y-4 pt-6">
            <p className="text-sm text-muted-foreground">
              Estas son tus funciones claves, combinando tu respuesta con lo
              que ya calificó tu jefe directo. Solo estas se autoevalúan en
              el siguiente paso. Si alguna se descartó y creés que debería
              seguir, o al revés, podés cambiarlo acá antes de continuar.
            </p>
            <div className="space-y-2">
              {[...prioridad]
                .sort((a, b) => b.puntaje_prioridad - a.puntaje_prioridad)
                .map((f) => (
                  <div
                    key={f.idx}
                    className={`flex items-center justify-between gap-3 rounded-lg border p-3 text-sm ${
                      f.incluida ? "border-brand-border bg-brand-soft" : "border-border opacity-60"
                    }`}
                  >
                    <span>{f.descripcion_funcion}</span>
                    <div className="flex shrink-0 items-center gap-2">
                      <Badge variant={f.incluida ? "default" : "outline"}>
                        {f.puntaje_prioridad.toFixed(0)}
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
            <div className="flex gap-2">
              <Button variant="outline" onClick={() => setStep(0)}>
                ← Atrás
              </Button>
              <Button onClick={() => setStep(2)}>Continuar →</Button>
            </div>
          </CardContent>
        </Card>
      )}

      {step === 2 && (
        <Card>
          <CardContent className="space-y-5 pt-6">
            <p className="text-sm text-muted-foreground">
              Autoevalúa tu desempeño en cada una de tus funciones claves,
              del 2 al 10.
            </p>
            {incluidas.map((f, i) => (
              <div key={f.idx} className="space-y-3 rounded-xl border border-border p-4">
                <div className="text-sm font-medium text-foreground">
                  {i + 1}. {f.descripcion_funcion}
                </div>
                <ScalePicker
                  opciones={ESCALA_DESEMPENO}
                  value={notas[f.idx]}
                  onChange={(v) => setNotas((prev) => ({ ...prev, [f.idx]: v }))}
                  name={`nota-${f.idx}`}
                />
              </div>
            ))}
            {error && <p className="text-sm font-medium text-destructive">{error}</p>}
            <div className="flex gap-2">
              <Button variant="outline" onClick={() => setStep(1)}>
                ← Atrás
              </Button>
              <Button
                onClick={enviar}
                disabled={
                  enviando || incluidas.some((f) => !notas[f.idx])
                }
              >
                {enviando ? "Guardando…" : "Continuar a Comportamientos →"}
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      {step === 3 && (
        <Card>
          <CardContent className="space-y-5 pt-6">
            <p className="text-sm text-muted-foreground">
              Autoevalúa tus comportamientos (competencias) del 2 al 10.
            </p>
            {competencias.length === 0 ? (
              <div className="rounded-xl border border-border p-8 text-center text-sm text-muted-foreground">
                No hay competencias configuradas para este cargo.
              </div>
            ) : (
              competencias.map((comp, i) => (
                <div key={comp.id} className="space-y-3 rounded-xl border border-border p-4">
                  <div className="text-sm font-medium text-foreground">
                    {i + 1}. {comp.nombre}
                  </div>
                  {comp.descripcion && (
                    <p className="text-xs text-muted-foreground">{comp.descripcion}</p>
                  )}
                  <ScalePicker
                    opciones={ESCALA_DESEMPENO}
                    value={notasComp[comp.id]}
                    onChange={(v) => setNotasComp((prev) => ({ ...prev, [comp.id]: v }))}
                    name={`comp-${comp.id}`}
                  />
                </div>
              ))
            )}
            {error && <p className="text-sm font-medium text-destructive">{error}</p>}
            <div className="flex gap-2">
              <Button
                onClick={enviarComportamientos}
                disabled={enviando || (competencias.length > 0 && competencias.some((c) => !notasComp[c.id]))}
              >
                {enviando ? "Guardando…" : "Finalizar autoevaluación"}
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      {step === 4 && resultado && (
        <Card>
          <CardContent className="flex flex-col items-center gap-4 py-14 text-center">
            <CircleCheck className="size-9 text-success" strokeWidth={1.5} />
            <h2 className="font-heading text-xl">Autoevaluación registrada</h2>
            <div className="flex gap-6 justify-center w-full">
              <div>
                <div className="text-sm font-medium text-muted-foreground uppercase tracking-wider mb-1">Desempeño</div>
                <div className="text-3xl font-bold text-foreground">
                  {resultado.desempeno.toFixed(1)}
                </div>
              </div>
              {resultado.comportamiento !== null && (
                <div>
                  <div className="text-sm font-medium text-muted-foreground uppercase tracking-wider mb-1">Comportamiento</div>
                  <div className="text-3xl font-bold text-foreground">
                    {resultado.comportamiento.toFixed(1)}
                  </div>
                </div>
              )}
            </div>
            {/* Sin badge de Aprobado/Reprobado acá: una autoevaluación es
                la propia mirada del empleado sobre su desempeño, no un
                veredicto — ese juicio (aprobado/reprobado) tiene sentido
                recién con la evaluación del jefe/colaboradores, no antes. */}
            <p className="max-w-sm text-sm text-muted-foreground mt-2">
              Gracias por completar tu autoevaluación. Tu jefe directo y tus
              colaboradores recibirán un link para evaluarte también.
            </p>
          </CardContent>
        </Card>
      )}
    </PageShell>
  )
}

function LoadingScreen() {
  return (
    <div className="flex min-h-svh items-center justify-center bg-background">
      <div className="size-8 animate-spin rounded-full border-2 border-muted border-t-primary" />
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
