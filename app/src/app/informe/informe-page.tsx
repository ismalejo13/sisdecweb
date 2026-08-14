import { useState } from "react"
import { useSearchParams } from "react-router-dom"
import { useQuery } from "@tanstack/react-query"
import { supabase } from "@/lib/supabase"
import { PageShell } from "@/components/shared/page-shell"
import { Card, CardContent } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { calcularPromedioConsolidado, etiquetaTipoEvaluacion, nivelDesempeno } from "@/lib/scoring"
import { useEmpleadosDeEmpresaSimple, useInformeDeEmpleado } from "@/features/informe/api"
import { descargarInformePDF } from "@/lib/export"

function useEmpresaPorToken(token: string | null) {
  return useQuery({
    queryKey: ["empresa", "por-token", token],
    enabled: !!token,
    queryFn: async () => {
      const { data, error } = await supabase.from("empresas").select("*").eq("token_acceso", token as string).single()
      if (error) throw error
      return data
    },
    retry: false,
  })
}

export function InformePage() {
  const [params, setParams] = useSearchParams()
  const empresaToken = params.get("empresa") || params.get("e")
  const empleadoId = params.get("empleado")
  const empresaQuery = useEmpresaPorToken(empresaToken)

  if (empleadoId) {
    return <InformeContenido empleadoId={empleadoId} />
  }

  if (!empresaToken) {
    return (
      <ErrorScreen
        titulo="Selecciona un empleado"
        mensaje="Este link necesita un empleado (?empleado=ID) o una empresa (?empresa=TOKEN) para mostrar el informe."
      />
    )
  }
  if (empresaQuery.isLoading) return <LoadingScreen />
  if (empresaQuery.isError || !empresaQuery.data) {
    return <ErrorScreen titulo="Empresa no encontrada" mensaje="El enlace no corresponde a ninguna empresa registrada." />
  }

  return (
    <SelectorEmpleado
      empresaId={empresaQuery.data.id}
      empresaNombre={empresaQuery.data.nombre}
      onSeleccionar={(id) => setParams({ empresa: empresaToken, empleado: id })}
    />
  )
}

function SelectorEmpleado({
  empresaId,
  empresaNombre,
  onSeleccionar,
}: {
  empresaId: string
  empresaNombre: string
  onSeleccionar: (id: string) => void
}) {
  const empleadosQuery = useEmpleadosDeEmpresaSimple(empresaId)
  const [sel, setSel] = useState("")

  return (
    <PageShell title="SISDEC" subtitle={`Informe · ${empresaNombre}`} pill="Informe">
      <Card>
        <CardContent className="space-y-4 pt-6">
          <p className="text-sm text-muted-foreground">
            Selecciona el empleado para ver su informe consolidado de desempeño.
          </p>
          <Select value={sel} onValueChange={(v) => setSel(v ?? "")}>
            <SelectTrigger className="w-full">
              <SelectValue placeholder="Selecciona un empleado" />
            </SelectTrigger>
            <SelectContent>
              {(empleadosQuery.data ?? []).map((e) => (
                <SelectItem key={e.id} value={e.id}>
                  {/* eslint-disable-next-line @typescript-eslint/no-explicit-any */}
                  {e.nombre} {(e.cargos as any)?.nombre ? `· ${(e.cargos as any).nombre}` : ""}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Button disabled={!sel} onClick={() => onSeleccionar(sel)}>
            Ver informe →
          </Button>
        </CardContent>
      </Card>
    </PageShell>
  )
}

function InformeContenido({ empleadoId }: { empleadoId: string }) {
  const informeQuery = useInformeDeEmpleado(empleadoId)

  if (informeQuery.isLoading) return <LoadingScreen />
  if (informeQuery.isError || !informeQuery.data) {
    return <ErrorScreen titulo="Sin datos" mensaje="No se pudo cargar el informe de este empleado." />
  }

  const { empleado, evaluaciones, comportamientos, calificacionFunciones } = informeQuery.data
  const promedioConsolidado = calcularPromedioConsolidado(evaluaciones)
  const nivel = promedioConsolidado !== null ? nivelDesempeno(promedioConsolidado) : null
  const promComp = comportamientos.length
    ? comportamientos.reduce((s, c) => s + (Number(c.promedio) || 0), 0) / comportamientos.length
    : null

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const cargoNombre = (empleado.cargos as any)?.nombre ?? ""

  return (
    <PageShell
      title="SISDEC"
      subtitle="Informe consolidado"
      pill="Informe"
      actions={
        <Button
          variant="outline"
          size="sm"
          className="no-print"
          onClick={() => descargarInformePDF()}
        >
          🖨️ Imprimir / PDF
        </Button>
      }
    >
      <div id="informe-imprimible" className="space-y-5">
        <Card>
          <CardContent className="flex flex-wrap items-start justify-between gap-3 pt-6">
            <div>
              <div className="font-heading text-2xl text-foreground">{empleado.nombre}</div>
              <div className="text-sm text-muted-foreground">{cargoNombre}</div>
              <div className="mt-2 flex flex-wrap gap-1.5">
                <EstadoBadge ok={evaluaciones.some((e) => e.tipo === "auto")} label="Autoevaluación" />
                <EstadoBadge ok={evaluaciones.some((e) => e.tipo === "jefe")} label="Jefe" />
                <EstadoBadge
                  ok={evaluaciones.some((e) => String(e.tipo).startsWith("colaborador"))}
                  label="Colaboradores"
                />
                <EstadoBadge ok={comportamientos.length > 0} label="Comportamientos" />
              </div>
            </div>
            <div className="text-right">
              <div className="text-3xl font-bold text-foreground">
                {promedioConsolidado !== null ? promedioConsolidado.toFixed(1) : "—"}
              </div>
              {nivel && (
                <Badge className={nivel.letra === "A" ? "bg-success/15 text-success" : "bg-destructive/10 text-destructive"}>
                  {nivel.letra} · {nivel.label}
                </Badge>
              )}
            </div>
          </CardContent>
        </Card>

        <Seccion titulo="1. Evaluación de desempeño por funciones">
          {evaluaciones.length ? (
            <div className="space-y-3">
              {evaluaciones.map((ev) => (
                <div key={ev.id} className="rounded-xl border border-border p-4">
                  <div className="mb-2 flex items-center justify-between">
                    <Badge variant="outline">{etiquetaTipoEvaluacion(ev.tipo)}</Badge>
                    <span className="text-sm font-semibold text-foreground">
                      {Number(ev.promedio_auto ?? ev.promedio ?? 0).toFixed(1)}
                    </span>
                  </div>
                  <div className="text-xs text-muted-foreground">Evaluador: {ev.nombre_evaluador}</div>
                  {/* eslint-disable-next-line @typescript-eslint/no-explicit-any */}
                  {((ev as any).evaluacion_detalle ?? []).length > 0 && (
                    <ul className="mt-2 space-y-1 text-sm text-foreground">
                      {/* eslint-disable-next-line @typescript-eslint/no-explicit-any */}
                      {(ev as any).evaluacion_detalle.map((d: any) => (
                        <li key={d.id} className="flex justify-between gap-2 border-t border-border pt-1">
                          <span className="text-muted-foreground">{d.descripcion_funcion}</span>
                          <span className="font-medium">{d.calificacion}</span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              ))}
            </div>
          ) : (
            <VacioTexto>Sin evaluaciones de desempeño registradas.</VacioTexto>
          )}
        </Seccion>

        <Seccion titulo="2. Funciones priorizadas por el jefe/colaboradores">
          {calificacionFunciones.length ? (
            <div className="space-y-2">
              {calificacionFunciones.map((cf) => (
                <div key={cf.id} className="rounded-xl border border-border p-3 text-sm">
                  <div className="mb-1 font-medium text-foreground">
                    {cf.rol === "jefe" ? "Jefe directo" : "Colaborador"} · {cf.evaluador_nombre}
                  </div>
                  <div className="text-xs text-muted-foreground">
                    {/* eslint-disable-next-line @typescript-eslint/no-explicit-any */}
                    {(cf.calificaciones as any[]).length} funciones calificadas
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <VacioTexto>Sin calificación de funciones registrada.</VacioTexto>
          )}
        </Seccion>

        <Seccion titulo="3. Comportamientos / competencias">
          {comportamientos.length ? (
            <div className="space-y-3">
              <div className="text-sm text-foreground">
                Promedio comportamientos: <strong>{promComp?.toFixed(1)}</strong>
              </div>
              {comportamientos.map((c) => (
                <div key={c.id} className="rounded-xl border border-border p-3 text-sm">
                  <div className="mb-1 font-medium text-foreground">
                    {c.rol} · {c.evaluador_nombre} · {Number(c.promedio ?? 0).toFixed(1)}
                  </div>
                  {/* eslint-disable-next-line @typescript-eslint/no-explicit-any */}
                  {((c as any).comportamiento_detalle ?? []).map((d: any) => (
                    <div key={d.id} className="flex justify-between border-t border-border pt-1 text-xs text-muted-foreground">
                      <span>{d.competencias?.nombre}</span>
                      <span className="font-medium">{d.calificacion}</span>
                    </div>
                  ))}
                </div>
              ))}
            </div>
          ) : (
            <VacioTexto>Sin evaluación de comportamientos registrada.</VacioTexto>
          )}
        </Seccion>
      </div>
    </PageShell>
  )
}

function EstadoBadge({ ok, label }: { ok: boolean; label: string }) {
  return (
    <Badge variant="outline" className={ok ? "border-success/30 bg-success/10 text-success" : "opacity-50"}>
      {ok ? "✓" : "○"} {label}
    </Badge>
  )
}

function Seccion({ titulo, children }: { titulo: string; children: React.ReactNode }) {
  return (
    <div>
      <h3 className="mb-2 font-heading text-lg text-foreground">{titulo}</h3>
      {children}
    </div>
  )
}

function VacioTexto({ children }: { children: React.ReactNode }) {
  return <p className="text-sm text-muted-foreground">{children}</p>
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
      <div className="text-4xl">⚠️</div>
      <h1 className="font-heading text-xl text-foreground">{titulo}</h1>
      <p className="max-w-sm text-sm text-muted-foreground">{mensaje}</p>
    </div>
  )
}
