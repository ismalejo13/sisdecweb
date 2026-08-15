import { useState } from "react"
import { Link } from "react-router-dom"
import { toast } from "sonner"
import { Check, Copy, Link2, MoreVertical, Pencil, Trash2, Trophy, TriangleAlert } from "lucide-react"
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
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { MODULOS_PROCESO, moduleUrl } from "./module-links"
import { EditarEmpresaDialog } from "./editar-empresa-dialog"
import { EliminarEmpresaDialog } from "./eliminar-empresa-dialog"
import type { EmpresaConEstadisticas } from "./types"

export function EmpresasTable({
  empresas,
}: {
  empresas: EmpresaConEstadisticas[]
}) {
  return (
    // @container: 8 columnas (nombre, ciudad, responsable, evaluados,
    // promedio, ranking, links, acciones) no entran cómodas por debajo de
    // ~768px de contenedor — con solo overflow-x-auto quedaba una tabla
    // que había que scrollear para ver casi cualquier dato más allá del
    // nombre. Reacciona al ancho del propio contenedor, no al de la
    // pantalla (igual que ranking-table.tsx).
    <div className="@container/empresas overflow-hidden rounded-2xl border border-border bg-card">
      <div className="divide-y divide-border @3xl/empresas:hidden">
        {empresas.map((emp) => (
          <TarjetaEmpresa key={emp.id} empresa={emp} />
        ))}
      </div>
      <div className="hidden overflow-x-auto @3xl/empresas:block">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Empresa</TableHead>
              <TableHead>Ciudad</TableHead>
              <TableHead>Responsable</TableHead>
              <TableHead className="text-center">Evaluados</TableHead>
              <TableHead className="text-center">Promedio</TableHead>
              <TableHead className="text-center">Resultados</TableHead>
              <TableHead className="text-center">Accesos</TableHead>
              <TableHead className="w-10" />
            </TableRow>
          </TableHeader>
          <TableBody>
            {empresas.map((emp) => (
              <EmpresaRow key={emp.id} empresa={emp} />
            ))}
          </TableBody>
        </Table>
      </div>
    </div>
  )
}

/** Versión en tarjeta de `EmpresaRow`, para cuando el contenedor de la
 * tabla no tiene ancho suficiente (ver @container arriba). Mismos datos
 * y mismas acciones, solo cambia el layout. */
function TarjetaEmpresa({ empresa }: { empresa: EmpresaConEstadisticas }) {
  const [editando, setEditando] = useState(false)
  const [eliminando, setEliminando] = useState(false)
  const [copiado, setCopiado] = useState<string | null>(null)

  async function copiar(link: string) {
    await navigator.clipboard.writeText(window.location.origin + link)
    setCopiado(link)
    toast.success("Link copiado")
    setTimeout(() => setCopiado(null), 2000)
  }

  return (
    <div className="p-3.5">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="font-medium text-foreground">{empresa.nombre}</p>
          <p className="text-xs text-muted-foreground">
            {empresa.sector || "—"} · {empresa.ciudad || "—"}
          </p>
        </div>
        <DropdownMenu>
          <DropdownMenuTrigger
            render={
              <Button variant="ghost" size="icon-xs" className="max-sm:size-10" title="Más acciones">
                <MoreVertical className="size-4" />
              </Button>
            }
          />
          <DropdownMenuContent align="end">
            <DropdownMenuItem onClick={() => setEditando(true)}>
              <Pencil className="size-3.5" /> Editar información
            </DropdownMenuItem>
            <DropdownMenuItem variant="destructive" onClick={() => setEliminando(true)}>
              <Trash2 className="size-3.5" /> Eliminar empresa
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

      <p className="mt-1.5 text-sm text-muted-foreground">
        {empresa.responsable || "Sin responsable"}
        {empresa.cargo_responsable ? ` · ${empresa.cargo_responsable}` : ""}
      </p>

      <div className="mt-2 flex flex-wrap items-center gap-1.5">
        <Badge variant="secondary">{empresa.totalEmpleadosEvaluados} evaluados</Badge>
        {empresa.promedioEmpresa !== null && (
          <Badge
            className={
              empresa.promedioEmpresa >= 8
                ? "bg-success/15 text-success"
                : "bg-destructive/10 text-destructive"
            }
          >
            {empresa.promedioEmpresa.toFixed(1)}
          </Badge>
        )}
        {empresa.aprobados > 0 && (
          <Badge className="gap-1 bg-success/15 text-success">
            <Trophy className="size-3" /> {empresa.aprobados} aprobado{empresa.aprobados === 1 ? "" : "s"}
          </Badge>
        )}
        {empresa.reprobados > 0 && (
          <Badge className="gap-1 bg-destructive/10 text-destructive">
            <TriangleAlert className="size-3" /> {empresa.reprobados} reprobado{empresa.reprobados === 1 ? "" : "s"}
          </Badge>
        )}
      </div>

      <DropdownMenu>
        <DropdownMenuTrigger
          render={
            <Button variant="outline" size="sm" className="mt-3 w-full justify-center">
              <Link2 className="size-3.5" /> Links
            </Button>
          }
        />
        <DropdownMenuContent align="end" className="w-64 p-2">
          <div className="flex flex-col gap-1">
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
                    className="max-sm:size-10"
                    title="Copiar link"
                    onClick={() => copiar(link)}
                  >
                    {copiado === link ? (
                      <Check className="size-3.5" />
                    ) : (
                      <Copy className="size-3.5" />
                    )}
                  </Button>
                </div>
              )
            })}
          </div>
        </DropdownMenuContent>
      </DropdownMenu>

      <EditarEmpresaDialog empresa={empresa} open={editando} onOpenChange={setEditando} />
      <EliminarEmpresaDialog empresa={empresa} open={eliminando} onOpenChange={setEliminando} />
    </div>
  )
}

function EmpresaRow({ empresa }: { empresa: EmpresaConEstadisticas }) {
  const [editando, setEditando] = useState(false)
  const [eliminando, setEliminando] = useState(false)
  const [copiado, setCopiado] = useState<string | null>(null)

  async function copiar(link: string) {
    await navigator.clipboard.writeText(window.location.origin + link)
    setCopiado(link)
    toast.success("Link copiado")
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
              <Badge
                className="gap-1 bg-success/15 text-success"
                title={`${empresa.aprobados} empleado(s) con desempeño aprobado`}
              >
                <Trophy className="size-3" /> {empresa.aprobados}
              </Badge>
            )}
            {empresa.reprobados > 0 && (
              <Badge
                className="gap-1 bg-destructive/10 text-destructive"
                title={`${empresa.reprobados} empleado(s) con desempeño reprobado`}
              >
                <TriangleAlert className="size-3" /> {empresa.reprobados}
              </Badge>
            )}
          </div>
        )}
      </TableCell>
      <TableCell className="text-center">
        <DropdownMenu>
          <DropdownMenuTrigger
            render={
              <Button variant="outline" size="sm">
                <Link2 className="size-3.5" /> Links
              </Button>
            }
          />
          <DropdownMenuContent align="end" className="w-64 p-2">
            <div className="flex flex-col gap-1">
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
                      className="max-sm:size-10"
                      title="Copiar link"
                      onClick={() => copiar(link)}
                    >
                      {copiado === link ? (
                        <Check className="size-3.5" />
                      ) : (
                        <Copy className="size-3.5" />
                      )}
                    </Button>
                  </div>
                )
              })}
            </div>
          </DropdownMenuContent>
        </DropdownMenu>
      </TableCell>
      <TableCell>
        <DropdownMenu>
          <DropdownMenuTrigger
            render={
              <Button variant="ghost" size="icon-xs" className="max-sm:size-10" title="Más acciones">
                <MoreVertical className="size-4" />
              </Button>
            }
          />
          <DropdownMenuContent align="end">
            <DropdownMenuItem onClick={() => setEditando(true)}>
              <Pencil className="size-3.5" /> Editar información
            </DropdownMenuItem>
            <DropdownMenuItem variant="destructive" onClick={() => setEliminando(true)}>
              <Trash2 className="size-3.5" /> Eliminar empresa
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
        <EditarEmpresaDialog empresa={empresa} open={editando} onOpenChange={setEditando} />
        <EliminarEmpresaDialog empresa={empresa} open={eliminando} onOpenChange={setEliminando} />
      </TableCell>
    </TableRow>
  )
}
