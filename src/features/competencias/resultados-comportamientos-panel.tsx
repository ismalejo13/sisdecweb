import { useResultadosComportamientos } from "./api"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { etiquetaTipoEvaluacion } from "@/lib/scoring"
import { Badge } from "@/components/ui/badge"
import type { TipoEvaluacion } from "@/types/database"

export function ResultadosComportamientosPanel({ empresaId }: { empresaId: string }) {
  const { data, isLoading } = useResultadosComportamientos(empresaId)

  if (isLoading) return <div className="p-4 text-center text-sm text-muted-foreground">Cargando resultados...</div>
  if (!data || data.length === 0) return null

  // Agrupar por empleado
  const porEmpleado = new Map<string, {
    empleado_nombre: string
    cargo_nombre: string
    evaluaciones: { evaluador_nombre: string; rol: string; promedio: number | null }[]
    promedioTotal: number
  }>()

  for (const row of data) {
    if (!row.empleado_id) continue
    if (!porEmpleado.has(row.empleado_id)) {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const cargo = (row as any).empleados?.cargos?.nombre || "Sin cargo"
      porEmpleado.set(row.empleado_id, {
        empleado_nombre: row.empleado_nombre,
        cargo_nombre: cargo,
        evaluaciones: [],
        promedioTotal: 0
      })
    }
    const emp = porEmpleado.get(row.empleado_id)!
    emp.evaluaciones.push({ evaluador_nombre: row.evaluador_nombre, rol: row.rol, promedio: row.promedio })
  }

  // Calcular promedios y ordenar
  const lista = Array.from(porEmpleado.values()).map(emp => {
    const validScores = emp.evaluaciones.map(e => e.promedio).filter((p): p is number => p !== null)
    emp.promedioTotal = validScores.length ? validScores.reduce((a, b) => a + b, 0) / validScores.length : 0
    return emp
  }).sort((a, b) => b.promedioTotal - a.promedioTotal)

  return (
    <Card className="mt-5">
      <CardHeader>
        <CardTitle className="font-heading text-lg">Resultados de Comportamiento</CardTitle>
      </CardHeader>
      <CardContent>
        <div className="rounded-xl border border-border overflow-x-auto">
          <Table>
            <TableHeader className="bg-muted/40">
              <TableRow>
                <TableHead className="w-10 text-center">#</TableHead>
                <TableHead>Empleado</TableHead>
                <TableHead>Evaluaciones Registradas</TableHead>
                <TableHead className="text-center">Promedio Comportamiento</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {lista.map((emp, idx) => (
                <TableRow key={idx}>
                  <TableCell className="text-center text-xs text-muted-foreground">{idx + 1}</TableCell>
                  <TableCell className="whitespace-nowrap">
                    <div className="font-medium">{emp.empleado_nombre}</div>
                    <div className="text-xs text-muted-foreground">{emp.cargo_nombre}</div>
                  </TableCell>
                  <TableCell>
                    <div className="flex flex-wrap gap-1.5">
                      {emp.evaluaciones.map((ev, j) => (
                        <Badge key={j} variant="outline" className="text-[10.5px] font-normal text-muted-foreground">
                          {etiquetaTipoEvaluacion(ev.rol as TipoEvaluacion)}: <span className="font-medium ml-1 mr-1 text-foreground">{ev.evaluador_nombre}</span> ({ev.promedio?.toFixed(1) ?? "—"})
                        </Badge>
                      ))}
                    </div>
                  </TableCell>
                  <TableCell className="text-center font-semibold">
                    {emp.promedioTotal > 0 ? emp.promedioTotal.toFixed(1) : "—"}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      </CardContent>
    </Card>
  )
}
