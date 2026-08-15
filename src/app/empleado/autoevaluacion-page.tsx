import { useMemo, useState } from "react"
import { useSearchParams } from "react-router-dom"
import { CircleCheck, TriangleAlert } from "lucide-react"
import { setEmpresaToken } from "@/lib/supabase"
import { PageShell } from "@/components/shared/page-shell"
import { Card, CardContent } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { ScalePicker } from "@/components/shared/scale-picker"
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
  calcularPrioridad,
  guardarAutoevaluacion,
  type FuncionCalificada,
} from "@/features/autoevaluacion/api"

export function AutoevaluacionPage() {
  const [params] = useSearchParams()
  const empresaToken = params.get("empresa") || params.get("e")
  const empleadoId = params.get("empleado")
  setEmpresaToken(empresaToken)

  // Los hooks se llaman siempre, sin importar si faltan params —
  // enabled:false los deja inertes en vez de violar las reglas de hooks
  // (antes había un `return` temprano ANTES de estos hooks).
  const empleadoQuery = useEmpleado(empleadoId)
  const existenteQuery = useAutoevaluacionExistente(empleadoId)

  if (!empresaToken || !empleadoId) {
    return (
      <ErrorScreen
        titulo="Link inválido"
        mensaje="Este enlace no tiene la información necesaria (empresa/empleado). Vuelve a generarlo desde el formulario de análisis ocupacional."
      />
    )
  }

  if (empleadoQuery.isLoading || existenteQuery.isLoading) return <LoadingScreen />
  if (empleadoQuery.isError || !empleadoQuery.data) {
    return (
      <ErrorScreen
        titulo="Empleado no encontrado"
        mensaje="El enlace no corresponde a ningún registro válido."
      />
    )
  }
  if (existenteQuery.data) {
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

  return <Wizard empleado={empleadoQuery.data} />
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function Wizard({ empleado }: { empleado: any }) {
  const cargo = empleado.cargos
  const funcionesQuery = useFuncionesDeCargo(cargo?.id ?? null, cargo?.cargo_key ?? null)

  const [step, setStep] = useState(0)
  const [califs, setCalifs] = useState<
    Record<number, { frecuencia: number; consecuencia: number; complejidad: number }>
  >({})
  const [notas, setNotas] = useState<Record<number, number>>({})
  const [enviando, setEnviando] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [resultado, setResultado] = useState<{ promedio: number; nivel: string } | null>(
    null
  )

  const funciones = useMemo(() => funcionesQuery.data ?? [], [funcionesQuery.data])
  const prioridad: FuncionCalificada[] = useMemo(
    () => calcularPrioridad(funciones, califs),
    [funciones, califs]
  )
  const incluidas = prioridad.filter((f) => f.incluida)

  if (funcionesQuery.isLoading) return <LoadingScreen />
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

  const stepLabels = ["Calificar funciones", "Prioridades", "Autoevaluación", "Resultado"]

  async function enviar() {
    setEnviando(true)
    setError(null)
    try {
      const r = await guardarAutoevaluacion({
        empresaId: empleado.empresa_id,
        empleadoId: empleado.id,
        cargoId: cargo?.id ?? null,
        nombreEmpleado: empleado.nombre,
        // Antes acá quedaba el nombre del JEFE (`jefe_inmediato_texto`),
        // que casi siempre está lleno (campo obligatorio del formulario)
        // — el fallback "Autoevaluación" nunca llegaba a usarse en la
        // práctica. El informe muestra "Evaluador: {nombre_evaluador}"
        // sin distinguir por tipo, así que terminaba diciendo, por
        // ejemplo, "Evaluador: Mariana Vélez Castro" debajo de la propia
        // autoevaluación de Diego — con la persona equivocada. En una
        // autoevaluación el "evaluador" es el propio empleado.
        nombreEvaluador: "Autoevaluación",
        funciones: prioridad,
        calificaciones: notas,
      })
      setResultado({ promedio: r.promedio, nivel: r.nivel })
      setStep(3)
    } catch (e) {
      setError(e instanceof Error ? e.message : "Error al guardar la autoevaluación.")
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
              funciones más prioritarias.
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
              Estas son tus funciones más prioritarias según tus respuestas.
              Solo estas se autoevalúan en el siguiente paso.
            </p>
            <div className="space-y-2">
              {prioridad
                .sort((a, b) => b.puntaje_prioridad - a.puntaje_prioridad)
                .map((f) => (
                  <div
                    key={f.idx}
                    className={`flex items-center justify-between rounded-lg border p-3 text-sm ${
                      f.incluida ? "border-brand-border bg-brand-soft" : "border-border opacity-50"
                    }`}
                  >
                    <span>{f.descripcion_funcion}</span>
                    <Badge variant={f.incluida ? "default" : "outline"}>
                      {f.puntaje_prioridad.toFixed(0)}
                    </Badge>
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
              Autoevalúa tu desempeño en cada una de tus funciones
              prioritarias, del 2 al 10.
            </p>
            {incluidas.map((f) => (
              <div key={f.idx} className="space-y-3 rounded-xl border border-border p-4">
                <div className="text-sm font-medium text-foreground">
                  {f.descripcion_funcion}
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
                {enviando ? "Guardando…" : "Finalizar autoevaluación"}
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      {step === 3 && resultado && (
        <Card>
          <CardContent className="flex flex-col items-center gap-3 py-14 text-center">
            <CircleCheck className="size-9 text-success" strokeWidth={1.5} />
            <h2 className="font-heading text-xl">Autoevaluación registrada</h2>
            <div className="text-3xl font-bold text-foreground">
              {resultado.promedio.toFixed(1)}
            </div>
            <Badge className={resultado.nivel === "Aprobado" ? "bg-success/15 text-success" : "bg-destructive/10 text-destructive"}>
              {resultado.nivel}
            </Badge>
            <p className="max-w-sm text-sm text-muted-foreground">
              Gracias por completar tu autoevaluación. Tu jefe directo y tus
              colaboradores recibirán un link para evaluarte también.
            </p>
          </CardContent>
        </Card>
      )}
    </PageShell>
  )
}

function Campo({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <div className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
        {label}
      </div>
      {children}
    </div>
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
