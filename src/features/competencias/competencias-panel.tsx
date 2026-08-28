import { useMemo, useState } from "react"
import { toast } from "sonner"
import { Puzzle, Trash2, Plus } from "lucide-react"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { Badge } from "@/components/ui/badge"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { useCargosDeEmpresa } from "@/features/cargos/api"
import {
  useCompetencias,
  useGuardarCompetencia,
  useEliminarCompetencia,
  type AlcanceCompetencia,
} from "./api"

type TipoAlcance = "general" | "cargo" | "area"

export function CompetenciasPanel({ empresaId }: { empresaId: string }) {
  const competencias = useCompetencias(empresaId)
  const cargosQuery = useCargosDeEmpresa(empresaId)
  const guardar = useGuardarCompetencia(empresaId)
  const eliminar = useEliminarCompetencia(empresaId)
  const [nombre, setNombre] = useState("")
  const [descripcion, setDescripcion] = useState("")
  const [tipoAlcance, setTipoAlcance] = useState<TipoAlcance>("general")
  const [cargoElegido, setCargoElegido] = useState("")
  const [areaElegida, setAreaElegida] = useState("")

  const cargos = cargosQuery.data ?? []
  // Áreas = valores distintos de cargos.departamento — no hay una
  // tabla de áreas aparte, se reutiliza ese campo que ya existe.
  // Depende de cargosQuery.data (referencia estable de react-query),
  // no de `cargos` — ese `?? []` crea un array nuevo en cada render y
  // haría que este useMemo nunca memoizara nada de verdad.
  const areas = useMemo(
    () =>
      Array.from(
        new Set((cargosQuery.data ?? []).map((c) => c.departamento).filter((d): d is string => !!d))
      ),
    [cargosQuery.data]
  )

  function cargoNombre(id: string | null) {
    return id ? cargos.find((c) => c.id === id)?.nombre : null
  }

  async function agregar() {
    if (!nombre.trim()) return
    let alcance: AlcanceCompetencia = { tipo: "general" }
    if (tipoAlcance === "cargo") {
      if (!cargoElegido) {
        toast.error("Elegí a qué cargo aplica.")
        return
      }
      alcance = { tipo: "cargo", cargoId: cargoElegido }
    } else if (tipoAlcance === "area") {
      if (!areaElegida) {
        toast.error("Elegí a qué área aplica.")
        return
      }
      alcance = { tipo: "area", area: areaElegida }
    }
    try {
      await guardar.mutateAsync({
        nombre: nombre.trim(),
        descripcion: descripcion.trim(),
        orden: competencias.data?.length ?? 0,
        alcance,
      })
      setNombre("")
      setDescripcion("")
      setTipoAlcance("general")
      setCargoElegido("")
      setAreaElegida("")
      toast.success("Competencia agregada")
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Error al guardar")
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <Puzzle className="size-4 text-muted-foreground" /> Comportamientos evaluados
        </CardTitle>
        <p className="text-sm text-muted-foreground">
          Los generales aplican a todos los cargos. También podés crear
          comportamientos específicos para un cargo puntual o para un área —
          se suman a los generales cuando se evalúa a alguien de ese
          cargo o área. Jefes, colaboradores y el propio empleado los califican del 2 al 10.
        </p>
      </CardHeader>
      <CardContent className="space-y-3">
        {(competencias.data ?? []).map((c) => (
          <div
            key={c.id}
            className="flex items-start justify-between gap-3 rounded-lg border border-border p-3"
          >
            <div>
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-sm font-medium text-foreground">{c.nombre}</span>
                {c.cargo_id ? (
                  <Badge variant="outline">{cargoNombre(c.cargo_id) ?? "Cargo"}</Badge>
                ) : c.area ? (
                  <Badge variant="outline">Área: {c.area}</Badge>
                ) : (
                  <Badge variant="secondary">General</Badge>
                )}
              </div>
              {c.descripcion && (
                <div className="text-xs text-muted-foreground">{c.descripcion}</div>
              )}
            </div>
            <Button
              variant="ghost"
              size="icon-xs"
              className="max-sm:size-10"
              onClick={() =>
                eliminar.mutate(c.id, {
                  onSuccess: () => toast.success("Eliminado"),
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
            Aún no hay comportamientos configurados.
          </p>
        )}
        <div className="space-y-3 rounded-lg border border-dashed border-border p-3">
          <div className="space-y-1.5">
            <label className="text-sm font-medium text-foreground">¿A quién aplica este comportamiento?</label>
            <div className="flex flex-wrap items-center gap-2">
              <Select
                value={tipoAlcance}
                onValueChange={(v) => {
                  setTipoAlcance((v as TipoAlcance) ?? "general")
                  setCargoElegido("")
                  setAreaElegida("")
                }}
              >
                <SelectTrigger className="w-full sm:w-[220px]">
                  <SelectValue placeholder="Alcance">
                    {tipoAlcance === "general" ? "General (todos los cargos)" : tipoAlcance === "cargo" ? "Un cargo específico" : "Un área"}
                  </SelectValue>
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="general">General (todos los cargos)</SelectItem>
                  <SelectItem value="cargo">Un cargo específico</SelectItem>
                  <SelectItem value="area">Un área</SelectItem>
                </SelectContent>
              </Select>
              {tipoAlcance === "cargo" && (
                <Select value={cargoElegido} onValueChange={(v) => setCargoElegido(v ?? "")}>
                  <SelectTrigger className="w-full sm:w-[220px]">
                    <SelectValue placeholder="Elegir cargo">
                      {cargoElegido ? (cargos.find((c) => c.id === cargoElegido)?.nombre ?? cargoElegido) : undefined}
                    </SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    {cargos.map((c) => (
                      <SelectItem key={c.id} value={c.id}>
                        {c.nombre}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
              {tipoAlcance === "area" && (
                <Select value={areaElegida} onValueChange={(v) => setAreaElegida(v ?? "")}>
                  <SelectTrigger className="w-full sm:w-[220px]">
                    <SelectValue placeholder="Elegir área" />
                  </SelectTrigger>
                  <SelectContent>
                    {areas.map((a) => (
                      <SelectItem key={a} value={a}>
                        {a}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
            </div>
          </div>
          <Input
            id="nuevo-comportamiento-nombre"
            name="nombre"
            aria-label="Nombre del comportamiento"
            placeholder="Nombre del comportamiento (ej: Trabajo en equipo)"
            value={nombre}
            onChange={(e) => setNombre(e.target.value)}
          />
          <Textarea
            id="nuevo-comportamiento-descripcion"
            name="descripcion"
            aria-label="Descripción para quien evalúa"
            placeholder="Descripción para quien evalúa (opcional)"
            rows={2}
            value={descripcion}
            onChange={(e) => setDescripcion(e.target.value)}
          />
          <Button size="sm" onClick={agregar} disabled={guardar.isPending || !nombre.trim()}>
            <Plus className="size-4" /> Agregar comportamiento
          </Button>
        </div>
      </CardContent>
    </Card>
  )
}
