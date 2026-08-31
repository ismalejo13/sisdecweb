import { useState } from "react"
import { useSearchParams } from "react-router-dom"
import { useQuery } from "@tanstack/react-query"
import { Printer, Check, Circle, TriangleAlert, Users } from "lucide-react"
import { supabase, setEmpresaToken } from "@/lib/supabase"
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
import { useEmpleadosDeEmpresa } from "@/features/empleados/api"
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
  const general = params.get("general") === "1"
  setEmpresaToken(empresaToken)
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

  if (general) {
    return (
      <InformeGeneralContenido
        empresaId={empresaQuery.data.id}
        empresaNombre={empresaQuery.data.nombre}
      />
    )
  }

  return (
    <SelectorEmpleado
      empresaId={empresaQuery.data.id}
      empresaNombre={empresaQuery.data.nombre}
      onSeleccionar={(id) => setParams({ empresa: empresaToken, empleado: id })}
      onVerGeneral={() => setParams({ empresa: empresaToken, general: "1" })}
    />
  )
}

function SelectorEmpleado({
  empresaId,
  empresaNombre,
  onSeleccionar,
  onVerGeneral,
}: {
  empresaId: string
  empresaNombre: string
  onSeleccionar: (id: string) => void
  onVerGeneral: () => void
}) {
  const empleadosQuery = useEmpleadosDeEmpresaSimple(empresaId)
  const [sel, setSel] = useState("")

  return (
    <PageShell title="SISDEC" subtitle={`Informe · ${empresaNombre}`} pill="Informe">
      <Card>
        <CardContent className="space-y-4 pt-6">
          <p className="text-sm text-muted-foreground">
            Selecciona el empleado para ver su informe consolidado de desempeño,
            o mira el informe general con todo el equipo junto.
          </p>
          <Select
            value={sel}
            onValueChange={(v) => setSel(v ?? "")}
            items={Object.fromEntries(
              (empleadosQuery.data ?? []).map((e) => [
                e.id,
                // eslint-disable-next-line @typescript-eslint/no-explicit-any
                `${e.nombre}${(e.cargos as any)?.nombre ? " · " + (e.cargos as any).nombre : ""}`,
              ])
            )}
          >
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
          <div className="flex flex-wrap gap-2">
            <Button disabled={!sel} onClick={() => onSeleccionar(sel)}>
              Ver informe individual →
            </Button>
            <Button variant="outline" onClick={onVerGeneral}>
              <Users className="size-4" /> Ver informe general de la empresa
            </Button>
          </div>
        </CardContent>
      </Card>
    </PageShell>
  )
}

function InformeGeneralContenido({
  empresaId,
  empresaNombre,
}: {
  empresaId: string
  empresaNombre: string
}) {
  const empleadosQuery = useEmpleadosDeEmpresa(empresaId)

  if (empleadosQuery.isLoading) return <LoadingScreen />
  if (empleadosQuery.isError) {
    return <ErrorScreen titulo="Sin datos" mensaje="No se pudo cargar el informe general de esta empresa." />
  }

  const empleados = empleadosQuery.data ?? []
  const ordenados = [...empleados].sort(
    (a, b) => (b.promedioConsolidado ?? -1) - (a.promedioConsolidado ?? -1)
  )
  const conPromedio = ordenados.filter((e) => e.promedioConsolidado !== null)
  const aprobados = conPromedio.filter((e) => nivelDesempeno(e.promedioConsolidado!).letra === "A").length
  const reprobados = conPromedio.length - aprobados
  const promedioGeneral = conPromedio.length
    ? conPromedio.reduce((s, e) => s + e.promedioConsolidado!, 0) / conPromedio.length
    : null

  return (
    <PageShell
      title="SISDEC"
      subtitle={`Informe general · ${empresaNombre}`}
      pill="Informe"
      actions={
        <Button variant="outline" size="sm" className="no-print" onClick={() => descargarInformePDF()}>
          <Printer className="size-4" /> Imprimir / PDF
        </Button>
      }
    >
      <div className="space-y-5">
        <div className="print-only mb-4 flex items-center justify-between border-b border-border pb-3">
          <div>
            <div className="font-heading text-lg text-foreground">SISDEC</div>
            <div className="text-xs text-muted-foreground">
              Informe general de desempeño · {empresaNombre} · Confidencial
            </div>
          </div>
          <div className="text-right text-xs text-muted-foreground">
            {new Date().toLocaleDateString("es-EC", { day: "2-digit", month: "long", year: "numeric" })}
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <Card className="avoid-break">
            <CardContent className="pt-6">
              <div className="text-2xl font-bold text-foreground">{empleados.length}</div>
              <div className="text-xs text-muted-foreground">Empleados</div>
            </CardContent>
          </Card>
          <Card className="avoid-break">
            <CardContent className="pt-6">
              <div className="text-2xl font-bold text-foreground">
                {promedioGeneral !== null ? promedioGeneral.toFixed(1) : "—"}
              </div>
              <div className="text-xs text-muted-foreground">Promedio general</div>
            </CardContent>
          </Card>
          <Card className="avoid-break">
            <CardContent className="pt-6">
              <div className="text-2xl font-bold text-success">{aprobados}</div>
              <div className="text-xs text-muted-foreground">Aprobados</div>
            </CardContent>
          </Card>
          <Card className="avoid-break">
            <CardContent className="pt-6">
              <div className="text-2xl font-bold text-destructive">{reprobados}</div>
              <div className="text-xs text-muted-foreground">Reprobados</div>
            </CardContent>
          </Card>
        </div>

        <Seccion titulo="Ranking del equipo">
          {ordenados.length ? (
            <div className="overflow-x-auto rounded-xl border border-border">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-border bg-muted/40">
                    <th className="p-2.5 text-left font-medium text-muted-foreground">#</th>
                    <th className="p-2.5 text-left font-medium text-muted-foreground">Empleado</th>
                    <th className="p-2.5 text-left font-medium text-muted-foreground">Cargo</th>
                    <th className="p-2.5 text-center font-medium text-muted-foreground">Promedio</th>
                    <th className="p-2.5 text-center font-medium text-muted-foreground">Nivel</th>
                  </tr>
                </thead>
                <tbody>
                  {ordenados.map((e, i) => {
                    const nivel = e.promedioConsolidado !== null ? nivelDesempeno(e.promedioConsolidado) : null
                    return (
                      <tr key={e.id} className="border-t border-border">
                        <td className="p-2.5 text-muted-foreground">{i + 1}</td>
                        <td className="p-2.5 font-medium text-foreground">{e.nombre}</td>
                        <td className="p-2.5 text-muted-foreground">{e.cargoNombre || "—"}</td>
                        <td className="p-2.5 text-center font-semibold text-foreground">
                          {e.promedioConsolidado !== null ? e.promedioConsolidado.toFixed(1) : "—"}
                        </td>
                        <td className="p-2.5 text-center">
                          {nivel ? (
                            <Badge className={nivel.letra === "A" ? "bg-success/15 text-success" : "bg-destructive/10 text-destructive"}>
                              {nivel.letra} · {nivel.label}
                            </Badge>
                          ) : (
                            <span className="text-xs text-muted-foreground">Sin evaluar</span>
                          )}
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          ) : (
            <VacioTexto>Todavía no hay empleados registrados en esta empresa.</VacioTexto>
          )}
        </Seccion>
      </div>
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
          onClick={() => {
            const tituloOriginal = document.title
            document.title = `Informe - ${empleado.nombre}${cargoNombre ? ` - ${cargoNombre}` : ""}`
            window.print()
            document.title = tituloOriginal
          }}
        >
          <Printer className="size-4" /> Imprimir / PDF
        </Button>
      }
    >
      <div id="informe-imprimible" className="space-y-5">
        {/* Membrete — solo aparece al imprimir/exportar a PDF */}
        <div className="print-only mb-4 flex items-center justify-between border-b border-border pb-3">
          <div>
            <div className="font-heading text-lg text-foreground">SISDEC</div>
            <div className="text-xs text-muted-foreground">Informe de desempeño · Confidencial</div>
          </div>
          <div className="text-right text-xs text-muted-foreground">
            {new Date().toLocaleDateString("es-EC", { day: "2-digit", month: "long", year: "numeric" })}
          </div>
        </div>

        <Card className="avoid-break">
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
                <div key={ev.id} className="avoid-break rounded-xl border border-border p-4">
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

        <Seccion titulo="2. Comparación por función">
          <p className="mb-3 text-sm text-muted-foreground">
            La misma función puede pesar distinto para cada persona: el
            empleado la marca como prioritaria en su autoevaluación, pero
            su jefe o un colaborador puede no haberla considerado así (y
            por eso no la calificó — el sistema promedia la prioridad de
            ambos, pero cada quien sigue calificando desempeño solo en lo
            que a ÉL le tocó calificar). Esta tabla junta a todos en una
            sola vista para que esas diferencias salten a la vista, en
            vez de quedar repartidas en evaluaciones separadas.
          </p>
          <ComparacionFunciones evaluaciones={evaluaciones} />
          {calificacionFunciones.length > 0 && (
            <p className="mt-3 text-xs text-muted-foreground">
              Prioridad calibrada (frecuencia · consecuencia · complejidad)
              por {calificacionFunciones.length}{" "}
              {calificacionFunciones.length === 1 ? "persona" : "personas"}:{" "}
              {calificacionFunciones
                .map((cf) => cf.evaluador_nombre)
                .filter(Boolean)
                .join(", ")}
              .
            </p>
          )}
        </Seccion>

        <Seccion titulo="3. Comportamientos / competencias">
          {comportamientos.length ? (
            <div className="space-y-4">
              <div className="text-sm text-foreground">
                Promedio general de comportamientos: <strong>{promComp?.toFixed(1)}</strong>
              </div>
              <ComparacionComportamientos comportamientos={comportamientos} />
            </div>
          ) : (
            <VacioTexto>Sin evaluación de comportamientos registrada.</VacioTexto>
          )}
        </Seccion>

        {/* ── Resumen Final ────────────────────────────────────── */}
        <div style={{ breakBefore: "page" }}>
          <ResumenFinal evaluaciones={evaluaciones} comportamientos={comportamientos} />
        </div>
      </div>
    </PageShell>
  )
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function ComparacionFunciones({ evaluaciones }: { evaluaciones: any[] }) {
  const conDetalle = evaluaciones.filter((ev) => (ev.evaluacion_detalle ?? []).length > 0)
  if (!conDetalle.length) {
    return <VacioTexto>Todavía no hay funciones calificadas para comparar.</VacioTexto>
  }

  // Orden de columnas: autoevaluación primero, luego jefe, luego
  // colaboradores en el orden en que se registraron.
  const columnas = [...conDetalle].sort((a, b) => {
    const rango = (t: string) => (t === "auto" ? 0 : t === "jefe" ? 1 : 2)
    return rango(a.tipo) - rango(b.tipo)
  })

  // Funciones en el orden en que aparecen (típicamente el mismo orden
  // para todos, ya que salen del mismo cargo_id).
  const funciones: string[] = []
  for (const ev of columnas) {
    for (const d of ev.evaluacion_detalle ?? []) {
      if (d.descripcion_funcion && !funciones.includes(d.descripcion_funcion)) {
        funciones.push(d.descripcion_funcion)
      }
    }
  }

  // Qué funciones marcó cada quien como prioritarias — para resaltar
  // cuando alguien NO calificó una función que otro sí consideró clave.
  function incluidaPor(ev: (typeof columnas)[number], descripcion: string) {
    const lista: { descripcion_funcion?: string; incluida?: boolean }[] = Array.isArray(
      ev.funciones_priorizadas
    )
      ? ev.funciones_priorizadas
      : []
    return lista.some((f) => f.descripcion_funcion === descripcion && f.incluida)
  }

  const filas = funciones.map((desc) => {
    const puntajes = columnas.map((ev) => {
      const d = (ev.evaluacion_detalle ?? []).find(
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        (x: any) => x.descripcion_funcion === desc
      )
      return { calificacion: d?.calificacion ?? null, prioritaria: incluidaPor(ev, desc) }
    })
    const califsPresentes = puntajes.map((p) => p.calificacion).filter((v): v is number => v !== null)
    const divergen =
      califsPresentes.length > 1 && Math.max(...califsPresentes) - Math.min(...califsPresentes) >= 4
    return { desc, puntajes, divergen }
  })
  const hayDivergencia = filas.some((f) => f.divergen)

  return (
    <div className="rounded-xl border border-border">
      {/* Mobile: tarjeta por función, un renglón por evaluador — una
          tabla angosta acá quedaba con "Colaborador 1" cortado a "C" y
          los números apretados. Esta vista es la que en la práctica ve
          un empleado desde su celular, así que vale la pena el layout
          aparte en vez de solo confiar en el scroll horizontal (que sí
          funciona, pero se lee peor). Desktop conserva la tabla. */}
      <div className="divide-y divide-border sm:hidden print:hidden">
        {filas.map(({ desc, puntajes, divergen }) => (
          <div key={desc} className="avoid-break p-3">
            <div className="mb-2 text-sm text-foreground">{desc}</div>
            <div className="flex flex-wrap gap-2">
              {puntajes.map((p, j) => (
                <div
                  key={j}
                  className="flex min-w-[92px] flex-1 items-center justify-between rounded-lg bg-muted/40 px-2.5 py-1.5"
                >
                  <span className="whitespace-nowrap text-xs text-muted-foreground">
                    {etiquetaTipoEvaluacion(columnas[j].tipo)}
                  </span>
                  {p.calificacion !== null ? (
                    <span className={`text-sm font-semibold ${divergen ? "text-warning" : "text-foreground"}`}>
                      {p.calificacion}
                    </span>
                  ) : (
                    <span
                      className="text-xs text-muted-foreground"
                      title={p.prioritaria ? "La marcó como prioritaria pero no llegó a calificarla" : "No la consideró prioritaria"}
                    >
                      {p.prioritaria ? "sin calif." : "—"}
                    </span>
                  )}
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>

      <div className="hidden overflow-x-auto sm:block print:block">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-border bg-muted/40">
              <th className="p-2.5 text-left font-medium text-muted-foreground">Función</th>
              {columnas.map((ev) => (
                <th key={ev.id} className="min-w-[110px] p-2.5 text-center font-medium text-muted-foreground">
                  {etiquetaTipoEvaluacion(ev.tipo)}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {filas.map(({ desc, puntajes, divergen }, i) => (
              <tr key={desc} className={i > 0 ? "border-t border-border" : undefined}>
                <td className="p-2.5 text-foreground">{desc}</td>
                {puntajes.map((p, j) => (
                  <td key={j} className="p-2.5 text-center">
                    {p.calificacion !== null ? (
                      <span className={`font-semibold ${divergen ? "text-warning" : "text-foreground"}`}>
                        {p.calificacion}
                      </span>
                    ) : (
                      <span
                        className="text-xs text-muted-foreground"
                        title={p.prioritaria ? "La marcó como prioritaria pero no llegó a calificarla" : "No la consideró prioritaria"}
                      >
                        {p.prioritaria ? "· (sin calificar)" : "—"}
                      </span>
                    )}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {hayDivergencia && (
        <p className="border-t border-border bg-muted/20 p-2.5 text-xs text-muted-foreground">
          En <span className="font-semibold text-warning">amarillo</span>: funciones donde la
          calificación difiere en 4 puntos o más entre quienes la evaluaron.
        </p>
      )}
    </div>
  )
}

function EstadoBadge({ ok, label }: { ok: boolean; label: string }) {
  return (
    <Badge variant="outline" className={ok ? "border-success/30 bg-success/10 text-success" : "opacity-50"}>
      {ok ? <Check className="size-3" /> : <Circle className="size-3" />} {label}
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
      <TriangleAlert className="size-9 text-warning" strokeWidth={1.5} />
      <h1 className="font-heading text-xl text-foreground">{titulo}</h1>
      <p className="max-w-sm text-sm text-muted-foreground">{mensaje}</p>
    </div>
  )
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function ComparacionComportamientos({ comportamientos }: { comportamientos: any[] }) {
  const conDetalle = comportamientos.filter((c) => (c.comportamiento_detalle ?? []).length > 0)
  if (!conDetalle.length) {
    return <VacioTexto>Todavía no hay competencias calificadas para comparar.</VacioTexto>
  }

  // Orden de columnas: jefe, luego colaboradores.
  const columnas = [...conDetalle].sort((a, b) => {
    const rango = (t: string) => (t === "jefe" ? 1 : 2)
    return rango(a.rol) - rango(b.rol)
  })

  // Competencias en el orden en que aparecen
  const competenciasNombres: string[] = []
  for (const c of columnas) {
    for (const d of c.comportamiento_detalle ?? []) {
      const nombre = d.competencias?.nombre
      if (nombre && !competenciasNombres.includes(nombre)) {
        competenciasNombres.push(nombre)
      }
    }
  }

  const filas = competenciasNombres.map((desc) => {
    const puntajes = columnas.map((c) => {
      const d = (c.comportamiento_detalle ?? []).find(
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        (x: any) => x.competencias?.nombre === desc
      )
      return { calificacion: d?.calificacion ?? null }
    })
    const califsPresentes = puntajes.map((p) => p.calificacion).filter((v): v is number => v !== null)
    const divergen =
      califsPresentes.length > 1 && Math.max(...califsPresentes) - Math.min(...califsPresentes) >= 4
    return { desc, puntajes, divergen }
  })
  const hayDivergencia = filas.some((f) => f.divergen)

  return (
    <div className="rounded-xl border border-border">
      <div className="divide-y divide-border sm:hidden print:hidden">
        {filas.map(({ desc, puntajes, divergen }) => (
          <div key={desc} className="avoid-break p-3">
            <div className="mb-2 text-sm text-foreground">{desc}</div>
            <div className="flex flex-wrap gap-2">
              {puntajes.map((p, j) => (
                <div
                  key={j}
                  className="flex min-w-[92px] flex-1 flex-col items-start justify-between rounded-lg bg-muted/40 px-2.5 py-1.5"
                >
                  <span className="whitespace-nowrap text-xs text-muted-foreground">
                    {etiquetaTipoEvaluacion(columnas[j].rol)}
                  </span>
                  <span className="truncate text-[10px] text-muted-foreground max-w-[80px]" title={columnas[j].evaluador_nombre}>
                    {columnas[j].evaluador_nombre}
                  </span>
                  {p.calificacion !== null ? (
                    <span className={`text-sm font-semibold mt-1 ${divergen ? "text-warning" : "text-foreground"}`}>
                      {p.calificacion}
                    </span>
                  ) : (
                    <span className="text-xs text-muted-foreground mt-1">—</span>
                  )}
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>

      <div className="hidden overflow-x-auto sm:block print:block">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-border bg-muted/40">
              <th className="p-2.5 text-left font-medium text-muted-foreground">Competencia</th>
              {columnas.map((c) => (
                <th key={c.id} className="min-w-[110px] p-2.5 text-center font-medium text-muted-foreground">
                  <div>{etiquetaTipoEvaluacion(c.rol)}</div>
                  <div className="text-xs font-normal opacity-70">{c.evaluador_nombre}</div>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {filas.map(({ desc, puntajes, divergen }, i) => (
              <tr key={desc} className={i > 0 ? "border-t border-border" : undefined}>
                <td className="p-2.5 text-foreground">{desc}</td>
                {puntajes.map((p, j) => (
                  <td key={j} className="p-2.5 text-center">
                    {p.calificacion !== null ? (
                      <span className={`font-semibold ${divergen ? "text-warning" : "text-foreground"}`}>
                        {p.calificacion}
                      </span>
                    ) : (
                      <span className="text-xs text-muted-foreground">—</span>
                    )}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {hayDivergencia && (
        <p className="border-t border-border bg-muted/20 p-2.5 text-xs text-muted-foreground">
          En <span className="font-semibold text-warning">amarillo</span>: competencias donde la
          calificación difiere en 4 puntos o más entre evaluadores.
        </p>
      )}
    </div>
  )
}

// ─── Resumen Final ──────────────────────────────────────────────────
// Tablas de cierre que consolidan los puntajes de cada función/servicio
// y cada comportamiento/competencia por tipo de evaluador, con un
// promedio final /10 calculado con la misma lógica de "baldes" que
// usa calcularPromedioConsolidado: auto | jefe | promedio-de-colaboradores,
// ignorando baldes vacíos.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
function ResumenFinal({ evaluaciones, comportamientos }: { evaluaciones: any[]; comportamientos: any[] }) {
  const resumenFunciones = calcularResumenFunciones(evaluaciones)
  const resumenComportamientos = calcularResumenComportamientos(comportamientos)

  const hayFunciones = resumenFunciones.length > 0
  const hayComportamientos = resumenComportamientos.length > 0

  if (!hayFunciones && !hayComportamientos) return null

  return (
    <div className="space-y-5">
      <Seccion titulo="4. Resumen final consolidado">
        <p className="mb-4 text-sm text-muted-foreground">
          Promedio por cada función/servicio y comportamiento evaluado, consolidando las
          calificaciones de todos los evaluadores (autoevaluación, jefe directo y colaboradores).
        </p>

        {hayFunciones && (
          <div className="avoid-break mb-5">
            <h4 className="mb-2 text-sm font-semibold text-foreground">Funciones / Servicios</h4>
            <TablaResumen filas={resumenFunciones} labelColumna="Función / Servicio" />
          </div>
        )}

        {hayComportamientos && (
          <div className="avoid-break">
            <h4 className="mb-2 text-sm font-semibold text-foreground">Comportamientos / Competencias</h4>
            <TablaResumen filas={resumenComportamientos} labelColumna="Comportamiento" />
          </div>
        )}
      </Seccion>
    </div>
  )
}

type FilaResumen = {
  nombre: string
  auto: number | null
  jefe: number | null
  colaboradores: number | null
  promedioFinal: number | null
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function calcularResumenFunciones(evaluaciones: any[]): FilaResumen[] {
  const conDetalle = evaluaciones.filter((ev) => (ev.evaluacion_detalle ?? []).length > 0)
  if (!conDetalle.length) return []

  // Recopilar todas las funciones únicas
  const funcionesSet: string[] = []
  for (const ev of conDetalle) {
    for (const d of ev.evaluacion_detalle ?? []) {
      if (d.descripcion_funcion && !funcionesSet.includes(d.descripcion_funcion)) {
        funcionesSet.push(d.descripcion_funcion)
      }
    }
  }

  return funcionesSet.map((nombre) => {
    const buscarCalif = (ev: /* eslint-disable-line @typescript-eslint/no-explicit-any */ any) => {
      const d = (ev.evaluacion_detalle ?? []).find(
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        (x: any) => x.descripcion_funcion === nombre
      )
      return d?.calificacion != null ? Number(d.calificacion) : null
    }

    // Valores por tipo (para las columnas de desglose)
    const autoEvals = conDetalle.filter((ev) => ev.tipo === "auto")
    const jefeEvals = conDetalle.filter((ev) => ev.tipo === "jefe")
    const colabEvals = conDetalle.filter((ev) => String(ev.tipo ?? "").startsWith("colaborador"))

    const autoCalifs = autoEvals.map(buscarCalif).filter((v): v is number => v !== null)
    const autoVal = autoCalifs.length ? autoCalifs.reduce((a, b) => a + b, 0) / autoCalifs.length : null

    const jefeCalifs = jefeEvals.map(buscarCalif).filter((v): v is number => v !== null)
    const jefeVal = jefeCalifs.length ? jefeCalifs.reduce((a, b) => a + b, 0) / jefeCalifs.length : null

    const colabCalifs = colabEvals.map(buscarCalif).filter((v): v is number => v !== null)
    const colabVal = colabCalifs.length ? colabCalifs.reduce((a, b) => a + b, 0) / colabCalifs.length : null

    // Promedio final = promedio plano de TODAS las calificaciones individuales
    const todasCalifs = conDetalle.map(buscarCalif).filter((v): v is number => v !== null)
    const promedioFinal = todasCalifs.length ? todasCalifs.reduce((a, b) => a + b, 0) / todasCalifs.length : null

    return { nombre, auto: autoVal, jefe: jefeVal, colaboradores: colabVal, promedioFinal }
  })
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function calcularResumenComportamientos(comportamientos: any[]): FilaResumen[] {
  const conDetalle = comportamientos.filter((c) => (c.comportamiento_detalle ?? []).length > 0)
  if (!conDetalle.length) return []

  // Recopilar todas las competencias únicas
  const competenciasSet: string[] = []
  for (const c of conDetalle) {
    for (const d of c.comportamiento_detalle ?? []) {
      const nombre = d.competencias?.nombre
      if (nombre && !competenciasSet.includes(nombre)) {
        competenciasSet.push(nombre)
      }
    }
  }

  return competenciasSet.map((nombre) => {
    const buscarCalif = (c: /* eslint-disable-line @typescript-eslint/no-explicit-any */ any) => {
      const d = (c.comportamiento_detalle ?? []).find(
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        (x: any) => x.competencias?.nombre === nombre
      )
      return d?.calificacion != null ? Number(d.calificacion) : null
    }

    // Valores por tipo (para las columnas de desglose)
    const autoEvals = conDetalle.filter((c) => c.rol === "auto")
    const jefeEvals = conDetalle.filter((c) => c.rol === "jefe")
    const colabEvals = conDetalle.filter((c) => String(c.rol ?? "").startsWith("colaborador"))

    const autoCalifs = autoEvals.map(buscarCalif).filter((v): v is number => v !== null)
    const autoVal = autoCalifs.length ? autoCalifs.reduce((a, b) => a + b, 0) / autoCalifs.length : null

    const jefeCalifs = jefeEvals.map(buscarCalif).filter((v): v is number => v !== null)
    const jefeVal = jefeCalifs.length ? jefeCalifs.reduce((a, b) => a + b, 0) / jefeCalifs.length : null

    const colabCalifs = colabEvals.map(buscarCalif).filter((v): v is number => v !== null)
    const colabVal = colabCalifs.length ? colabCalifs.reduce((a, b) => a + b, 0) / colabCalifs.length : null

    // Promedio final = promedio plano de TODAS las calificaciones individuales
    const todasCalifs = conDetalle.map(buscarCalif).filter((v): v is number => v !== null)
    const promedioFinal = todasCalifs.length ? todasCalifs.reduce((a, b) => a + b, 0) / todasCalifs.length : null

    return { nombre, auto: autoVal, jefe: jefeVal, colaboradores: colabVal, promedioFinal }
  })
}

function TablaResumen({ filas, labelColumna }: { filas: FilaResumen[]; labelColumna: string }) {
  // Gran promedio: promedio de los promedios finales de cada fila
  const promediosPresentes = filas.map((f) => f.promedioFinal).filter((v): v is number => v !== null)
  const granPromedio = promediosPresentes.length
    ? promediosPresentes.reduce((a, b) => a + b, 0) / promediosPresentes.length
    : null

  const fmtVal = (v: number | null) => (v !== null ? v.toFixed(1) : "—")

  const nivel = granPromedio !== null ? nivelDesempeno(granPromedio) : null

  return (
    <div className="rounded-xl border border-border">
      {/* Mobile layout */}
      <div className="divide-y divide-border sm:hidden print:hidden">
        {filas.map(({ nombre, auto, jefe, colaboradores, promedioFinal }) => (
          <div key={nombre} className="avoid-break p-3">
            <div className="mb-2 text-sm text-foreground">{nombre}</div>
            <div className="flex flex-wrap gap-2">
              <div className="flex min-w-[80px] flex-1 items-center justify-between rounded-lg bg-muted/40 px-2.5 py-1.5">
                <span className="text-xs text-muted-foreground">Auto</span>
                <span className="text-sm font-semibold text-foreground">{fmtVal(auto)}</span>
              </div>
              <div className="flex min-w-[80px] flex-1 items-center justify-between rounded-lg bg-muted/40 px-2.5 py-1.5">
                <span className="text-xs text-muted-foreground">Jefe</span>
                <span className="text-sm font-semibold text-foreground">{fmtVal(jefe)}</span>
              </div>
              <div className="flex min-w-[80px] flex-1 items-center justify-between rounded-lg bg-muted/40 px-2.5 py-1.5">
                <span className="text-xs text-muted-foreground">Colab.</span>
                <span className="text-sm font-semibold text-foreground">{fmtVal(colaboradores)}</span>
              </div>
              <div className="flex min-w-[80px] flex-1 items-center justify-between rounded-lg bg-primary/10 px-2.5 py-1.5">
                <span className="text-xs font-medium text-foreground">Prom.</span>
                <span className="text-sm font-bold text-foreground">{fmtVal(promedioFinal)}</span>
              </div>
            </div>
          </div>
        ))}
        {/* Totals row mobile */}
        <div className="bg-muted/30 p-3">
          <div className="flex items-center justify-between">
            <span className="text-sm font-semibold text-foreground">Promedio General</span>
            <div className="flex items-center gap-2">
              <span className="text-lg font-bold text-foreground">{fmtVal(granPromedio)}</span>
              {nivel && (
                <Badge className={nivel.letra === "A" ? "bg-success/15 text-success" : "bg-destructive/10 text-destructive"}>
                  {nivel.label}
                </Badge>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Desktop / print layout */}
      <div className="hidden overflow-x-auto sm:block print:block">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-border bg-muted/40">
              <th className="p-2.5 text-left font-medium text-muted-foreground">{labelColumna}</th>
              <th className="min-w-[90px] p-2.5 text-center font-medium text-muted-foreground">Autoevaluación</th>
              <th className="min-w-[90px] p-2.5 text-center font-medium text-muted-foreground">Jefe</th>
              <th className="min-w-[90px] p-2.5 text-center font-medium text-muted-foreground">Colaboradores</th>
              <th className="min-w-[100px] p-2.5 text-center font-semibold text-foreground">Promedio /10</th>
            </tr>
          </thead>
          <tbody>
            {filas.map(({ nombre, auto, jefe, colaboradores, promedioFinal }, i) => (
              <tr key={nombre} className={i > 0 ? "border-t border-border" : undefined}>
                <td className="p-2.5 text-foreground">{nombre}</td>
                <td className="p-2.5 text-center font-semibold text-foreground">{fmtVal(auto)}</td>
                <td className="p-2.5 text-center font-semibold text-foreground">{fmtVal(jefe)}</td>
                <td className="p-2.5 text-center font-semibold text-foreground">{fmtVal(colaboradores)}</td>
                <td className="p-2.5 text-center font-bold text-foreground">{fmtVal(promedioFinal)}</td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr className="border-t-2 border-border bg-muted/30">
              <td className="p-2.5 font-semibold text-foreground">Promedio General</td>
              <td className="p-2.5" />
              <td className="p-2.5" />
              <td className="p-2.5" />
              <td className="p-2.5 text-center">
                <span className="text-lg font-bold text-foreground">{fmtVal(granPromedio)}</span>
                {nivel && (
                  <div className="mt-0.5">
                    <Badge className={nivel.letra === "A" ? "bg-success/15 text-success" : "bg-destructive/10 text-destructive"}>
                      {nivel.label}
                    </Badge>
                  </div>
                )}
              </td>
            </tr>
          </tfoot>
        </table>
      </div>
    </div>
  )
}
