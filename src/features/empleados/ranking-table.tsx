import { useMemo, useState } from "react"
import { BarChart3, Star, ClipboardList, MoreVertical, Network, Trophy, TriangleAlert } from "lucide-react"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLinkItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { etiquetaTipoEvaluacion, nivelDesempeno, nivelDesempenoMatriz } from "@/lib/scoring"
import { PlanMejoraDialog, type PersonaResponsable } from "@/features/planes-mejora/plan-mejora-dialog"
import type { EmpleadoConRanking } from "./api"

export function RankingTable({
  empleados,
  empresaToken,
  onVerJerarquia,
}: {
  empleados: EmpleadoConRanking[]
  /** Token de acceso de la empresa — va en el link "Informe" para que
   * también funcione sin sesión de admin (RLS de `anon` exige el token,
   * ver supabase/migraciones/supabase-migracion-04-cerrar-rls-anon.sql). */
  empresaToken: string
  /** Lleva al empleado hasta el Organigrama (más abajo en la misma
   * pantalla) y lo resalta ahí — ver dashboard-page.tsx. */
  onVerJerarquia?: (empleadoId: string) => void
}) {
  const ordenados = [...empleados].sort(
    (a, b) => (b.promedioConsolidado ?? -1) - (a.promedioConsolidado ?? -1)
  )

  const { aprobados, reprobados } = useMemo(() => {
    let aprobados = 0
    let reprobados = 0
    for (const e of empleados) {
      if (e.promedioConsolidado === null) continue
      if (nivelDesempenoMatriz(e.promedioConsolidado).letra === "A") aprobados++
      else reprobados++
    }
    return { aprobados, reprobados }
  }, [empleados])

  return (
    <div>
      <div className="mb-3 grid grid-cols-2 gap-3 sm:max-w-xs">
        <div className="flex items-center gap-2.5 rounded-xl border border-success/20 bg-success/10 px-3.5 py-2.5">
          <Trophy className="size-4 shrink-0 text-success" />
          <div>
            <div className="text-lg font-bold leading-none text-success">{aprobados}</div>
            <div className="text-[0.65rem] font-semibold uppercase tracking-wide text-success/80">
              Aprobado (A)
            </div>
          </div>
        </div>
        <div className="flex items-center gap-2.5 rounded-xl border border-destructive/20 bg-destructive/10 px-3.5 py-2.5">
          <TriangleAlert className="size-4 shrink-0 text-destructive" />
          <div>
            <div className="text-lg font-bold leading-none text-destructive">{reprobados}</div>
            <div className="text-[0.65rem] font-semibold uppercase tracking-wide text-destructive/80">
              Reprobado (F)
            </div>
          </div>
        </div>
      </div>

      {/* @container: la tabla completa (7 columnas) necesita espacio real
          para no verse apretada — con solo overflow-x-auto, en celular
          quedaba como una tabla horizontal-scrolleable, funcional pero
          incómoda de leer. Por debajo de cierto ancho del CONTENEDOR
          (no de la pantalla — reacciona igual si este componente se usa
          alguna vez dentro de un panel más angosto) se muestra una
          tarjeta por empleado, igual que la tabla de comparación del
          informe. */}
      <div className="@container/ranking overflow-hidden rounded-2xl border border-border bg-card">
        <div className="divide-y divide-border @2xl/ranking:hidden">
          {ordenados.map((emp, i) => (
            <TarjetaEmpleado
              key={emp.id}
              empleado={emp}
              posicion={i + 1}
              empresaToken={empresaToken}
              onVerJerarquia={onVerJerarquia}
              todosEmpleados={empleados}
            />
          ))}
        </div>
        <div className="hidden overflow-x-auto @2xl/ranking:block">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="w-10 text-center">#</TableHead>
                <TableHead>Empleado</TableHead>
                <TableHead>Cargo</TableHead>
                <TableHead>Evaluaciones</TableHead>
                <TableHead className="text-center">Promedio</TableHead>
                <TableHead className="text-center">Nivel</TableHead>
                <TableHead className="w-10" />
              </TableRow>
            </TableHeader>
            <TableBody>
              {ordenados.map((emp, i) => (
                <FilaEmpleado
                  key={emp.id}
                  empleado={emp}
                  posicion={i + 1}
                  empresaToken={empresaToken}
                  onVerJerarquia={onVerJerarquia}
                  todosEmpleados={empleados}
                />
              ))}
            </TableBody>
          </Table>
        </div>
      </div>
    </div>
  )
}

/** Versión en tarjeta de una fila de `FilaEmpleado`, para cuando el
 * contenedor de la tabla no tiene ancho suficiente (ver @container
 * arriba). Mismos datos y mismas acciones, solo cambia el layout. */
function TarjetaEmpleado({
  empleado: emp,
  posicion,
  empresaToken,
  onVerJerarquia,
  todosEmpleados,
}: {
  empleado: EmpleadoConRanking
  posicion: number
  empresaToken: string
  onVerJerarquia?: (empleadoId: string) => void
  /** Nómina completa de la empresa — de acá sale la lista de posibles
   * responsables (jefe + compañeros) del plan de mejora/desarrollo. */
  todosEmpleados: EmpleadoConRanking[]
}) {
  const [planAbierto, setPlanAbierto] = useState(false)
  const nivel =
    emp.promedioConsolidado !== null ? nivelDesempenoMatriz(emp.promedioConsolidado) : null

  const evalRepresentativa =
    emp.evaluaciones.find((e) => e.tipo === "jefe") ||
    emp.evaluaciones.find((e) => e.tipo !== "auto") ||
    emp.evaluaciones[0]

  const informeHref = `/informe?empresa=${encodeURIComponent(empresaToken)}&empleado=${emp.id}`
  const companeros = companerosDe(emp, todosEmpleados)

  return (
    <div className="flex items-start gap-3 p-3.5">
      <span className="mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-full bg-muted text-xs font-semibold text-muted-foreground">
        {posicion}
      </span>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="font-medium text-foreground">{emp.nombre}</span>
          {!emp.jefe_vinculado && emp.jefe_inmediato_texto && (
            <Badge
              variant="outline"
              className="border-warning-border bg-warning-soft text-[0.65rem] text-warning"
            >
              jefe sin vincular
            </Badge>
          )}
        </div>
        <p className="text-sm text-muted-foreground">{emp.cargoNombre || "—"}</p>
        {emp.evaluaciones.length > 0 && (
          <p className="mt-1 text-xs text-muted-foreground">
            {emp.evaluaciones.map((e) => etiquetaTipoEvaluacion(e.tipo)).join(" · ")}
          </p>
        )}
        <div className="mt-2 flex items-center gap-2">
          {emp.promedioConsolidado !== null ? (
            <span className="font-semibold text-foreground">
              {emp.promedioConsolidado.toFixed(1)} <span className="text-xs font-normal text-muted-foreground">/ 30</span>
            </span>
          ) : (
            <span className="text-xs text-muted-foreground">Sin promedio</span>
          )}
          {nivel && (
            <Badge
              className={
                nivel.letra === "A"
                  ? "bg-success/15 text-success"
                  : "bg-destructive/10 text-destructive"
              }
            >
              {nivel.letra} · {nivel.label}
            </Badge>
          )}
        </div>
      </div>

      <DropdownMenu>
        <DropdownMenuTrigger
          render={
            <Button variant="ghost" size="icon-xs" className="max-sm:size-10" title="Acciones">
              <MoreVertical className="size-4" />
            </Button>
          }
        />
        <DropdownMenuContent align="end" className="w-52">
          <DropdownMenuLinkItem href={informeHref} target="_blank">
            <BarChart3 className="size-3.5" /> Ver informe
          </DropdownMenuLinkItem>
          <DropdownMenuItem onClick={() => {
            const url = `${window.location.origin}/autoevaluacion?e=${encodeURIComponent(empresaToken)}&empleado=${emp.id}`
            navigator.clipboard.writeText(url)
          }}>
            <ClipboardList className="size-3.5" /> Copiar link autoevaluación
          </DropdownMenuItem>
          <DropdownMenuItem onClick={() => onVerJerarquia?.(emp.id)}>
            <Network className="size-3.5" /> Ver en organigrama
          </DropdownMenuItem>
          {nivel && evalRepresentativa && (
            <DropdownMenuItem onClick={() => setPlanAbierto(true)}>
              {nivel.letra === "A" ? (
                <>
                  <Star className="size-3.5" /> Plan de desarrollo
                </>
              ) : (
                <>
                  <ClipboardList className="size-3.5" /> Plan de mejora
                </>
              )}
            </DropdownMenuItem>
          )}
        </DropdownMenuContent>
      </DropdownMenu>

      {evalRepresentativa && (
        <PlanMejoraDialog
          open={planAbierto}
          onOpenChange={setPlanAbierto}
          evaluacionId={evalRepresentativa.id}
          empleadoNombre={emp.nombre}
          esDesarrollo={nivel?.letra === "A"}
          companeros={companeros}
        />
      )}
    </div>
  )
}

function FilaEmpleado({
  empleado: emp,
  posicion,
  empresaToken,
  onVerJerarquia,
  todosEmpleados,
}: {
  empleado: EmpleadoConRanking
  posicion: number
  empresaToken: string
  onVerJerarquia?: (empleadoId: string) => void
  /** Nómina completa de la empresa — de acá sale la lista de posibles
   * responsables (jefe + compañeros) del plan de mejora/desarrollo. */
  todosEmpleados: EmpleadoConRanking[]
}) {
  const [planAbierto, setPlanAbierto] = useState(false)
  const nivel =
    emp.promedioConsolidado !== null ? nivelDesempenoMatriz(emp.promedioConsolidado) : null

  // "Evaluación representativa" para el plan: la del jefe si existe,
  // si no, la primera disponible que no sea autoevaluación.
  const evalRepresentativa =
    emp.evaluaciones.find((e) => e.tipo === "jefe") ||
    emp.evaluaciones.find((e) => e.tipo !== "auto") ||
    emp.evaluaciones[0]

  const informeHref = `/informe?empresa=${encodeURIComponent(empresaToken)}&empleado=${emp.id}`
  const companeros = companerosDe(emp, todosEmpleados)

  return (
    <TableRow>
      <TableCell className="text-center text-xs font-semibold text-muted-foreground">
        {posicion}
      </TableCell>
      <TableCell className="font-medium text-foreground">
        {emp.nombre}
        {!emp.jefe_vinculado && emp.jefe_inmediato_texto && (
          <Badge
            variant="outline"
            className="ml-2 border-warning-border bg-warning-soft text-[0.65rem] text-warning"
          >
            jefe sin vincular
          </Badge>
        )}
      </TableCell>
      <TableCell className="text-sm text-muted-foreground">
        {emp.cargoNombre || "—"}
      </TableCell>
      <TableCell className="text-xs text-muted-foreground">
        {emp.evaluaciones.length ? (
          <div className="space-y-0.5">
            {emp.evaluaciones.map((e, i) => (
              <div key={e.id ?? i}>
                <span className="font-medium text-foreground">
                  {etiquetaTipoEvaluacion(e.tipo)}
                </span>
                {e.tipo !== "auto" && e.nombre_evaluador && (
                  <span>: {e.nombre_evaluador}</span>
                )}
              </div>
            ))}
          </div>
        ) : (
          "Sin evaluaciones"
        )}
      </TableCell>
      <TableCell className="text-center">
        {emp.promedioConsolidado !== null ? (
          <span className="font-semibold text-foreground">
            {emp.promedioConsolidado.toFixed(1)} <span className="text-xs font-normal text-muted-foreground">/ 30</span>
          </span>
        ) : (
          <span className="text-xs text-muted-foreground">—</span>
        )}
      </TableCell>
      <TableCell className="text-center">
        {nivel ? (
          <Badge
            className={
              nivel.letra === "A"
                ? "bg-success/15 text-success"
                : "bg-destructive/10 text-destructive"
            }
          >
            {nivel.letra} · {nivel.label}
          </Badge>
        ) : (
          <span className="text-xs text-muted-foreground">—</span>
        )}
      </TableCell>
      <TableCell>
        <DropdownMenu>
          <DropdownMenuTrigger
            render={
              <Button variant="ghost" size="icon-xs" className="max-sm:size-10" title="Acciones">
                <MoreVertical className="size-4" />
              </Button>
            }
          />
          <DropdownMenuContent align="end" className="w-52">
            <DropdownMenuLinkItem href={informeHref} target="_blank">
              <BarChart3 className="size-3.5" /> Ver informe
            </DropdownMenuLinkItem>
            <DropdownMenuItem onClick={() => {
              const url = `${window.location.origin}/autoevaluacion?e=${encodeURIComponent(empresaToken)}&empleado=${emp.id}`
              navigator.clipboard.writeText(url)
            }}>
              <ClipboardList className="size-3.5" /> Copiar link autoevaluación
            </DropdownMenuItem>
            <DropdownMenuItem onClick={() => onVerJerarquia?.(emp.id)}>
              <Network className="size-3.5" /> Ver en organigrama
            </DropdownMenuItem>
            {nivel && evalRepresentativa && (
              <DropdownMenuItem onClick={() => setPlanAbierto(true)}>
                {nivel.letra === "A" ? (
                  <>
                    <Star className="size-3.5" /> Plan de desarrollo
                  </>
                ) : (
                  <>
                    <ClipboardList className="size-3.5" /> Plan de mejora
                  </>
                )}
              </DropdownMenuItem>
            )}
          </DropdownMenuContent>
        </DropdownMenu>
      </TableCell>
      {evalRepresentativa && (
        <PlanMejoraDialog
          open={planAbierto}
          onOpenChange={setPlanAbierto}
          evaluacionId={evalRepresentativa.id}
          empleadoNombre={emp.nombre}
          esDesarrollo={nivel?.letra === "A"}
          companeros={companeros}
        />
      )}
    </TableRow>
  )
}

/** Jefe (si está vinculado) + resto de la nómina de la empresa, sin
 * incluir al propio empleado — el jefe queda primero en la lista. */
function companerosDe(
  emp: EmpleadoConRanking,
  todosEmpleados: EmpleadoConRanking[]
): PersonaResponsable[] {
  return todosEmpleados
    .filter((e) => e.id !== emp.id)
    .map((e) => ({ id: e.id, nombre: e.nombre, esJefe: e.id === emp.reporta_a_empleado_id }))
    .sort((a, b) => Number(b.esJefe) - Number(a.esJefe))
}
