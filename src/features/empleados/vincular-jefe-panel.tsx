import { useState } from "react"
import { toast } from "sonner"
import { TriangleAlert } from "lucide-react"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Button } from "@/components/ui/button"
import { useVincularJefe, type EmpleadoConRanking } from "./api"

/**
 * Casos donde la migración 01 no pudo emparejar automáticamente el
 * texto de "jefe inmediato" con ningún empleado registrado (typo,
 * apellido faltante, etc). Se resuelven a mano, una sola vez.
 */
export function VincularJefePanel({
  empleados,
}: {
  empleados: EmpleadoConRanking[]
}) {
  const pendientes = empleados.filter(
    (e) => !e.jefe_vinculado && e.jefe_inmediato_texto
  )
  const vincular = useVincularJefe()

  if (!pendientes.length) return null

  return (
    <Card className="border-warning-border bg-warning-soft/60">
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <TriangleAlert className="size-4 text-warning" /> Jefes sin vincular ({pendientes.length})
        </CardTitle>
        <p className="text-sm text-muted-foreground">
          El texto de "jefe inmediato" no calzó automáticamente con ningún
          empleado registrado. Elige a quién corresponde en cada caso.
        </p>
      </CardHeader>
      <CardContent className="space-y-3">
        {pendientes.map((emp) => (
          <FilaPendiente
            key={emp.id}
            empleado={emp}
            candidatos={empleados.filter((c) => c.id !== emp.id)}
            onVincular={(jefeId) =>
              vincular.mutate(
                { empleadoId: emp.id, jefeId },
                {
                  onSuccess: () =>
                    toast.success(
                      jefeId
                        ? `Jefe de ${emp.nombre} vinculado`
                        : `${emp.nombre} marcado sin jefe en esta empresa`
                    ),
                  onError: (e) =>
                    toast.error(e instanceof Error ? e.message : "Error al vincular"),
                }
              )
            }
            pendingMutation={vincular.isPending}
          />
        ))}
      </CardContent>
    </Card>
  )
}

function FilaPendiente({
  empleado,
  candidatos,
  onVincular,
  pendingMutation,
}: {
  empleado: EmpleadoConRanking
  candidatos: EmpleadoConRanking[]
  onVincular: (jefeId: string | null) => void
  pendingMutation: boolean
}) {
  const [seleccion, setSeleccion] = useState<string>("")
  const sinCandidatos = candidatos.length === 0

  return (
    <div className="flex flex-wrap items-center gap-2 rounded-xl border border-border bg-card p-3">
      <div className="min-w-[160px] flex-1">
        <div className="text-sm font-medium text-foreground">{empleado.nombre}</div>
        <div className="text-xs text-muted-foreground">
          Texto original: "{empleado.jefe_inmediato_texto}"
        </div>
        {sinCandidatos && (
          <p className="mt-1 max-w-sm text-xs text-warning">
            No hay ningún otro empleado registrado en esta empresa todavía
            — por eso el selector está vacío. Si "{empleado.jefe_inmediato_texto}"
            va a quedar en el organigrama, primero tiene que completar su
            propio formulario de análisis ocupacional; mientras tanto,
            usa "No aplica" para sacar a {empleado.nombre.split(" ")[0]}{" "}
            de esta lista.
          </p>
        )}
      </div>
      {!sinCandidatos && (
        <>
          <Select
            value={seleccion}
            onValueChange={(v) => setSeleccion(v ?? "")}
            items={Object.fromEntries(
              candidatos.map((c) => [
                c.id,
                `${c.nombre}${c.cargoNombre ? " · " + c.cargoNombre : ""}`,
              ])
            )}
          >
            <SelectTrigger className="w-[220px]">
              <SelectValue placeholder="Elegir jefe real…" />
            </SelectTrigger>
            <SelectContent>
              {candidatos.map((c) => (
                <SelectItem key={c.id} value={c.id}>
                  {c.nombre} {c.cargoNombre ? `· ${c.cargoNombre}` : ""}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Button
            size="sm"
            disabled={!seleccion || pendingMutation}
            onClick={() => onVincular(seleccion)}
          >
            Vincular
          </Button>
        </>
      )}
      <Button
        size="sm"
        variant="ghost"
        disabled={pendingMutation}
        onClick={() => onVincular(null)}
        title="No tiene jefe dentro de esta empresa (marcar como resuelto)"
      >
        No aplica
      </Button>
    </div>
  )
}
