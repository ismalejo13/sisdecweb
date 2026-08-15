import { useState } from "react"
import { toast } from "sonner"
import { Puzzle, Trash2, Plus } from "lucide-react"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import {
  useCompetencias,
  useGuardarCompetencia,
  useEliminarCompetencia,
} from "./api"

export function CompetenciasPanel({ empresaId }: { empresaId: string }) {
  const competencias = useCompetencias(empresaId)
  const guardar = useGuardarCompetencia(empresaId)
  const eliminar = useEliminarCompetencia(empresaId)
  const [nombre, setNombre] = useState("")
  const [descripcion, setDescripcion] = useState("")

  async function agregar() {
    if (!nombre.trim()) return
    try {
      await guardar.mutateAsync({
        nombre: nombre.trim(),
        descripcion: descripcion.trim(),
        orden: competencias.data?.length ?? 0,
      })
      setNombre("")
      setDescripcion("")
      toast.success("Competencia agregada")
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Error al guardar")
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <Puzzle className="size-4 text-muted-foreground" /> Competencias / comportamientos evaluados
        </CardTitle>
        <p className="text-sm text-muted-foreground">
          Aplican a todos los cargos de esta empresa. Jefes y colaboradores
          las califican del 2 al 10 en el flujo de evaluación.
        </p>
      </CardHeader>
      <CardContent className="space-y-3">
        {(competencias.data ?? []).map((c) => (
          <div
            key={c.id}
            className="flex items-start justify-between gap-3 rounded-lg border border-border p-3"
          >
            <div>
              <div className="text-sm font-medium text-foreground">{c.nombre}</div>
              {c.descripcion && (
                <div className="text-xs text-muted-foreground">{c.descripcion}</div>
              )}
            </div>
            <Button
              variant="ghost"
              size="icon-xs"
              onClick={() =>
                eliminar.mutate(c.id, {
                  onSuccess: () => toast.success("Eliminada"),
                  onError: (e) => toast.error(e instanceof Error ? e.message : "Error"),
                })
              }
            >
              <Trash2 className="size-4" />
            </Button>
          </div>
        ))}
        {!competencias.data?.length && (
          <p className="text-sm text-muted-foreground">
            Aún no hay competencias configuradas.
          </p>
        )}
        <div className="space-y-2 rounded-lg border border-dashed border-border p-3">
          <Input
            id="nueva-competencia-nombre"
            name="nombre"
            aria-label="Nombre de la competencia"
            placeholder="Nombre de la competencia (ej: Trabajo en equipo)"
            value={nombre}
            onChange={(e) => setNombre(e.target.value)}
          />
          <Textarea
            id="nueva-competencia-descripcion"
            name="descripcion"
            aria-label="Descripción para quien evalúa"
            placeholder="Descripción para quien evalúa (opcional)"
            rows={2}
            value={descripcion}
            onChange={(e) => setDescripcion(e.target.value)}
          />
          <Button size="sm" onClick={agregar} disabled={guardar.isPending || !nombre.trim()}>
            <Plus className="size-4" /> Agregar competencia
          </Button>
        </div>
      </CardContent>
    </Card>
  )
}
