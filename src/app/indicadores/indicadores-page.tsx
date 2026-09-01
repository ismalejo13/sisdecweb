import { useMemo, useState } from "react"
import { useSearchParams } from "react-router-dom"
import { useQuery } from "@tanstack/react-query"
import { CircleCheck, TriangleAlert, Plus, Trash2 } from "lucide-react"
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
import { ESCALA_INDICADORES, guardarEvaluacionIndicadores, yaExisteEvaluacionIndicadores } from "@/features/indicadores/api"
import { useEmpleadosParaEvaluar } from "@/features/evaluador/api"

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

export function IndicadoresPage() {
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

  return <IndicadoresWizard empresa={empresaQuery.data} />
}

type EmpleadoOpcion = {
  id: string
  nombre: string
  cargoId: string | null
  cargoNombre: string | null
}

function IndicadoresWizard({ empresa }: { empresa: { id: string; nombre: string } }) {
  const empleadosQuery = useEmpleadosParaEvaluar(empresa.id)

  const [step, setStep] = useState(0)
  const [evaluadorNombre, setEvaluadorNombre] = useState("")
  const [empleadoId, setEmpleadoId] = useState("")
  const [errorIdentidad, setErrorIdentidad] = useState<string | null>(null)
  const [verificando, setVerificando] = useState(false)

  const [indicadores, setIndicadores] = useState<{ id: number; nombre: string; valor: number | undefined }[]>([
    { id: Date.now(), nombre: "", valor: undefined }
  ])
  const [enviando, setEnviando] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [resultado, setResultado] = useState<{ promedio: number | null } | null>(null)

  const empleados: EmpleadoOpcion[] = useMemo(
    () =>
      (empleadosQuery.data ?? []).map((e) => ({
        id: e.id,
        nombre: e.nombre,
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        cargoId: e.cargo_id ?? (e.cargos as any)?.id ?? null,
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        cargoNombre: (e.cargos as any)?.nombre ?? null,
      })),
    [empleadosQuery.data]
  )
  const empleadoSel = empleados.find((e) => e.id === empleadoId) ?? null

  async function confirmarIdentidad() {
    setErrorIdentidad(null)
    if (!evaluadorNombre.trim()) {
      setErrorIdentidad("Ingresa tu nombre completo.")
      return
    }
    if (!empleadoSel) {
      setErrorIdentidad("Selecciona al colaborador que vas a evaluar.")
      return
    }

    setVerificando(true)
    try {
      const dup = await yaExisteEvaluacionIndicadores(empleadoSel.id)
      if (dup) {
        setErrorIdentidad(
          `Ya existe una evaluación de indicadores para "${empleadoSel.nombre}". No se puede duplicar.`
        )
        return
      }
      setStep(1)
    } catch (e) {
      setErrorIdentidad(e instanceof Error ? e.message : "Error al verificar.")
    } finally {
      setVerificando(false)
    }
  }

  function agregarIndicador() {
    setIndicadores((prev) => [...prev, { id: Date.now(), nombre: "", valor: undefined }])
  }

  function quitarIndicador(id: number) {
    setIndicadores((prev) => prev.filter((ind) => ind.id !== id))
  }

  function actualizarIndicador(id: number, campo: "nombre" | "valor", val: string | number) {
    setIndicadores((prev) => prev.map((ind) => ind.id === id ? { ...ind, [campo]: val } : ind))
  }

  async function finalizarEvaluacion() {
    if (!empleadoSel) return
    const validos = indicadores.filter(i => i.nombre.trim() !== "" && i.valor !== undefined)
    
    if (validos.length === 0) {
      setError("Debes ingresar al menos un indicador con su calificación completa.")
      return
    }

    setEnviando(true)
    setError(null)
    try {
      const r = await guardarEvaluacionIndicadores({
        empresaId: empresa.id,
        empleadoId: empleadoSel.id,
        empleadoNombre: empleadoSel.nombre,
        evaluadorNombre,
        indicadores: validos.map(i => ({ nombre: i.nombre, valor: i.valor as number })),
      })
      setResultado({ promedio: r.promedio })
      setStep(2)
    } catch (e) {
      setError(e instanceof Error ? e.message : "Error al guardar la evaluación de indicadores.")
    } finally {
      setEnviando(false)
    }
  }

  const stepLabels = [
    "Identificación",
    "Evaluar indicadores",
    "Resultado",
  ]

  return (
    <PageShell title="SISDEC" subtitle={`Evaluación de Indicadores · ${empresa.nombre}`} pill="Jefe/Evaluador">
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
                Tu nombre completo (Jefe / Evaluador) *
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
                Colaborador a evaluar *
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
                  <SelectValue placeholder="Selecciona un colaborador" />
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
              Define los indicadores que aportan a los objetivos estratégicos de <strong>{empleadoSel.nombre}</strong> y califícalos de acuerdo a la escala.
            </p>
            
            <div className="space-y-4">
              {indicadores.map((ind, index) => (
                <div key={ind.id} className="relative space-y-3 rounded-xl border border-border p-4 pr-12 bg-card">
                  <div>
                    <label className="mb-1.5 block text-xs font-medium text-muted-foreground">
                      Nombre del Indicador {index + 1}
                    </label>
                    <Input
                      value={ind.nombre}
                      onChange={(e) => actualizarIndicador(ind.id, "nombre", e.target.value)}
                      placeholder="Ej: Cierre de ventas trimestral"
                    />
                  </div>
                  <div>
                    <label className="mb-1.5 block text-xs font-medium text-muted-foreground">
                      Calificación
                    </label>
                    <ScalePicker
                      opciones={ESCALA_INDICADORES}
                      value={ind.valor}
                      onChange={(v) => actualizarIndicador(ind.id, "valor", v)}
                      name={`nota-${ind.id}`}
                    />
                  </div>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="absolute right-2 top-2 text-muted-foreground hover:text-destructive"
                    onClick={() => quitarIndicador(ind.id)}
                    title="Quitar indicador"
                  >
                    <Trash2 className="size-4" />
                  </Button>
                </div>
              ))}
            </div>

            <Button variant="outline" onClick={agregarIndicador} className="w-full border-dashed">
              <Plus className="mr-2 size-4" /> Agregar otro indicador
            </Button>

            {error && <p className="text-sm font-medium text-destructive">{error}</p>}
            
            <div className="pt-4">
              <Button 
                onClick={finalizarEvaluacion} 
                disabled={enviando || indicadores.some(i => i.nombre.trim() !== "" && i.valor === undefined) || indicadores.every(i => i.nombre.trim() === "")}
              >
                {enviando ? "Guardando…" : "Finalizar evaluación"}
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      {step === 2 && resultado && (
        <Card>
          <CardContent className="flex flex-col items-center gap-3 py-14 text-center">
            <CircleCheck className="size-9 text-success" strokeWidth={1.5} />
            <h2 className="font-heading text-xl">Evaluación registrada</h2>
            <div className="flex gap-8">
              <div>
                <div className="text-2xl font-bold text-foreground">{resultado.promedio?.toFixed(1) ?? "-"}</div>
                <div className="text-xs text-muted-foreground">Promedio Indicadores</div>
              </div>
            </div>
            <p className="max-w-sm text-sm text-muted-foreground">
              Gracias por completar la evaluación de indicadores.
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
