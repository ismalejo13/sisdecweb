import { useState } from "react"
import { toast } from "sonner"
import { TrendingUp, Plus, X, CheckCircle2, Clock } from "lucide-react"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { useAutorizacionesPromocion, useDesactivarPromocion } from "./api"
import { NuevaPromocionDialog } from "./nueva-promocion-dialog"
import { useCargosDeEmpresa } from "@/features/cargos/api"

interface PromocionPanelProps {
  empresaId: string
  empleados: { id: string; nombre: string; cargo_id: string | null }[]
}

export function PromocionesPanel({ empresaId, empleados }: PromocionPanelProps) {
  const [dialogOpen, setDialogOpen] = useState(false)
  const autorizaciones = useAutorizacionesPromocion(empresaId)
  const desactivar = useDesactivarPromocion(empresaId)
  const cargos = useCargosDeEmpresa(empresaId)

  function nombreCargo(id: string | null) {
    if (!id) return "—"
    return cargos.data?.find((c) => c.id === id)?.nombre ?? id
  }

  function nombreEmpleado(id: string) {
    return empleados.find((e) => e.id === id)?.nombre ?? id
  }

  async function cancelar(id: string) {
    try {
      await desactivar.mutateAsync(id)
      toast.success("Autorizacion cancelada")
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Error")
    }
  }

  const lista = autorizaciones.data ?? []
  const activas = lista.filter((a) => a.activa)
  const historico = lista.filter((a) => !a.activa)

  return (
    <>
      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <CardTitle className="flex items-center gap-2 text-base">
              <TrendingUp className="size-4 text-muted-foreground" />
              Autorizaciones de promocion
            </CardTitle>
            <Button size="sm" onClick={() => setDialogOpen(true)}>
              <Plus className="size-4" />
              Nueva promocion
            </Button>
          </div>
          <p className="text-sm text-muted-foreground">
            Autoriza a un empleado a ser evaluado con las funciones de un
            cargo superior. El evaluador podra elegir bajo que cargo evaluar.
          </p>
        </CardHeader>
        <CardContent className="space-y-4">
          {autorizaciones.isLoading && (
            <p className="text-sm text-muted-foreground">Cargando…</p>
          )}

          {/* Activas */}
          {activas.length > 0 && (
            <div className="space-y-2">
              <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                Pendientes de evaluacion
              </p>
              {activas.map((a) => (
                <div
                  key={a.id}
                  className="flex flex-wrap items-start justify-between gap-3 rounded-lg border border-border bg-card p-3"
                >
                  <div className="space-y-0.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-medium text-foreground">
                        {nombreEmpleado(a.empleado_id)}
                      </span>
                      <Badge variant="outline" className="text-xs">
                        <Clock className="size-3 mr-1" />
                        Pendiente
                      </Badge>
                    </div>
                    <p className="text-xs text-muted-foreground">
                      {nombreCargo(a.cargo_origen_id)} → {nombreCargo(a.cargo_destino_id)}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      Autorizado por: <strong>{a.autorizado_por}</strong>
                    </p>
                    {a.notas && (
                      <p className="text-xs text-muted-foreground italic">{a.notas}</p>
                    )}
                  </div>
                  <Button
                    variant="ghost"
                    size="icon-xs"
                    className="text-destructive hover:text-destructive"
                    onClick={() => cancelar(a.id)}
                    aria-label="Cancelar autorizacion"
                  >
                    <X className="size-4" />
                  </Button>
                </div>
              ))}
            </div>
          )}

          {/* Historico */}
          {historico.length > 0 && (
            <div className="space-y-2">
              <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                Historial
              </p>
              {historico.map((a) => (
                <div
                  key={a.id}
                  className="flex flex-wrap items-start gap-3 rounded-lg border border-border bg-muted/30 p-3 opacity-70"
                >
                  <div className="space-y-0.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-medium text-foreground">
                        {nombreEmpleado(a.empleado_id)}
                      </span>
                      <Badge variant="secondary" className="text-xs">
                        <CheckCircle2 className="size-3 mr-1" />
                        Completada
                      </Badge>
                    </div>
                    <p className="text-xs text-muted-foreground">
                      {nombreCargo(a.cargo_origen_id)} → {nombreCargo(a.cargo_destino_id)}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          )}

          {!autorizaciones.isLoading && lista.length === 0 && (
            <p className="text-sm text-muted-foreground">
              No hay autorizaciones de promocion registradas.
            </p>
          )}
        </CardContent>
      </Card>

      <NuevaPromocionDialog
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        empresaId={empresaId}
        empleados={empleados}
      />
    </>
  )
}
