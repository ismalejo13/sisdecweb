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
import { MODULOS_PROCESO, moduleUrl } from "./module-links"
import type { EmpresaConEstadisticas } from "./types"

export function EmpresasTable({
  empresas,
}: {
  empresas: EmpresaConEstadisticas[]
}) {
  return (
    <div className="overflow-x-auto rounded-2xl border border-border bg-card">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Empresa</TableHead>
            <TableHead>Ciudad</TableHead>
            <TableHead>Responsable</TableHead>
            <TableHead className="text-center">Evaluados</TableHead>
            <TableHead className="text-center">Promedio</TableHead>
            <TableHead className="text-center">Ranking</TableHead>
            <TableHead>Accesos del proceso</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {empresas.map((emp) => (
            <EmpresaRow key={emp.id} empresa={emp} />
          ))}
        </TableBody>
      </Table>
    </div>
  )
}

function EmpresaRow({ empresa }: { empresa: EmpresaConEstadisticas }) {
  const [copiado, setCopiado] = useState<string | null>(null)

  async function copiar(link: string) {
    await navigator.clipboard.writeText(link)
    setCopiado(link)
    setTimeout(() => setCopiado(null), 2000)
  }

  return (
    <TableRow>
      <TableCell>
        <div className="font-medium text-foreground">{empresa.nombre}</div>
        <div className="text-xs text-muted-foreground">
          {empresa.sector || "—"}
        </div>
      </TableCell>
      <TableCell className="text-muted-foreground">
        {empresa.ciudad || "—"}
      </TableCell>
      <TableCell>
        <div>{empresa.responsable || "—"}</div>
        <div className="text-xs text-muted-foreground">
          {empresa.cargo_responsable || ""}
        </div>
      </TableCell>
      <TableCell className="text-center">
        <Badge variant="secondary">{empresa.totalEmpleadosEvaluados}</Badge>
      </TableCell>
      <TableCell className="text-center">
        {empresa.promedioEmpresa !== null ? (
          <Badge
            className={
              empresa.promedioEmpresa >= 8
                ? "bg-success/15 text-success"
                : "bg-destructive/10 text-destructive"
            }
          >
            {empresa.promedioEmpresa.toFixed(1)}
          </Badge>
        ) : (
          <span className="text-xs text-muted-foreground">—</span>
        )}
      </TableCell>
      <TableCell className="text-center">
        {empresa.aprobados === 0 && empresa.reprobados === 0 ? (
          <span className="text-xs text-muted-foreground">—</span>
        ) : (
          <div className="flex justify-center gap-1">
            {empresa.aprobados > 0 && (
              <Badge className="bg-success/15 text-success">
                A·{empresa.aprobados}
              </Badge>
            )}
            {empresa.reprobados > 0 && (
              <Badge className="bg-destructive/10 text-destructive">
                F·{empresa.reprobados}
              </Badge>
            )}
          </div>
        )}
      </TableCell>
      <TableCell>
        <div className="grid grid-cols-2 gap-1.5">
          {MODULOS_PROCESO.map((mod) => {
            const link = moduleUrl(mod.path, empresa.token_acceso)
            return (
              <div key={mod.path} className="flex items-center gap-1">
                <Button
                  variant="outline"
                  size="xs"
                  className="flex-1 justify-center text-[0.7rem]"
                  render={<Link to={link} target="_blank" />}
                  nativeButton={false}
                >
                  {mod.label}
                </Button>
                <Button
                  variant="ghost"
                  size="icon-xs"
                  title="Copiar link"
                  onClick={() =>
                    copiar(window.location.origin + link)
                  }
                >
                  {copiado === window.location.origin + link ? "✓" : "📋"}
                </Button>
              </div>
            )
          })}
        </div>
      </TableCell>
    </TableRow>
  )
}
