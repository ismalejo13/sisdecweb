import { useState } from "react"
import { Link } from "react-router-dom"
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
import { etiquetaTipoEvaluacion, nivelDesempeno } from "@/lib/scoring"
import { PlanMejoraDialog } from "@/features/planes-mejora/plan-mejora-dialog"
import type { EmpleadoConRanking } from "./api"

export function RankingTable({
  empleados,
}: {
  empleados: EmpleadoConRanking[]
}) {
  const ordenados = [...empleados].sort(
    (a, b) => (b.promedioConsolidado ?? -1) - (a.promedioConsolidado ?? -1)
  )

  return (
    <div className="overflow-x-auto rounded-2xl border border-border bg-card">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead className="w-10 text-center">#</TableHead>
            <TableHead>Empleado</TableHead>
            <TableHead>Cargo</TableHead>
            <TableHead>Evaluaciones</TableHead>
            <TableHead className="text-center">Promedio</TableHead>
            <TableHead className="text-center">Nivel</TableHead>
            <TableHead>Acciones</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {ordenados.map((emp, i) => (
            <FilaEmpleado key={emp.id} empleado={emp} posicion={i + 1} />
          ))}
        </TableBody>
      </Table>
    </div>
  )
}

function FilaEmpleado({
  empleado: emp,
  posicion,
}: {
  empleado: EmpleadoConRanking
  posicion: number
}) {
  const [planAbierto, setPlanAbierto] = useState(false)
  const nivel =
    emp.promedioConsolidado !== null ? nivelDesempeno(emp.promedioConsolidado) : null

  // "Evaluación representativa" para el plan: la del jefe si existe,
  // si no, la primera disponible que no sea autoevaluación.
  const evalRepresentativa =
    emp.evaluaciones.find((e) => e.tipo === "jefe") ||
    emp.evaluaciones.find((e) => e.tipo !== "auto") ||
    emp.evaluaciones[0]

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
            className="ml-2 border-amber-300 bg-amber-50 text-[0.65rem] text-amber-700"
          >
            jefe sin vincular
          </Badge>
        )}
      </TableCell>
      <TableCell className="text-sm text-muted-foreground">
        {emp.cargoNombre || "—"}
      </TableCell>
      <TableCell className="text-xs text-muted-foreground">
        {emp.evaluaciones.length
          ? emp.evaluaciones.map((e) => etiquetaTipoEvaluacion(e.tipo)).join(" + ")
          : "Sin evaluaciones"}
      </TableCell>
      <TableCell className="text-center">
        {emp.promedioConsolidado !== null ? (
          <span className="font-semibold text-foreground">
            {emp.promedioConsolidado.toFixed(1)}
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
        <div className="flex flex-col gap-1">
          <Button
            variant="outline"
            size="xs"
            render={<Link to={`/informe?empleado=${emp.id}`} target="_blank" />}
            nativeButton={false}
          >
            📊 Informe
          </Button>
          {nivel && evalRepresentativa && (
            <Button
              size="xs"
              className={nivel.letra === "A" ? "bg-brand text-brand-foreground hover:opacity-90" : ""}
              variant={nivel.letra === "A" ? undefined : "destructive"}
              onClick={() => setPlanAbierto(true)}
            >
              {nivel.letra === "A" ? "⭐ Plan desarrollo" : "📋 Plan mejora"}
            </Button>
          )}
        </div>
      </TableCell>
      {evalRepresentativa && (
        <PlanMejoraDialog
          open={planAbierto}
          onOpenChange={setPlanAbierto}
          evaluacionId={evalRepresentativa.id}
          empleadoNombre={emp.nombre}
          esDesarrollo={nivel?.letra === "A"}
        />
      )}
    </TableRow>
  )
}
