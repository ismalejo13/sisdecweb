import { useState } from "react"
import { toast } from "sonner"
import { Layers, ChevronDown, ChevronRight, Upload, Trash2, Plus } from "lucide-react"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Badge } from "@/components/ui/badge"
import { useQueryClient } from "@tanstack/react-query"
import { supabase } from "@/lib/supabase"
import { useCargosDeEmpresa, useFuncionesCompletasDeCargo } from "@/features/cargos/api"
import { ImportarFuncionesDialog } from "./importar-funciones-dialog"
import { parsearFunciones } from "./parse-funciones"

/** Panel de administracion de cargos y funciones de una empresa.
 *  Muestra todos los cargos propios (no globales) con sus funciones
 *  desplegables, y permite agregar una a una o importar en masa. */
export function CargosFuncionesPanel({ empresaId }: { empresaId: string }) {
  const cargosQuery = useCargosDeEmpresa(empresaId)
  const cargosPropios = (cargosQuery.data ?? []).filter((c) => !c.es_global)

  if (cargosQuery.isLoading) {
    return <p className="text-sm text-muted-foreground">Cargando cargos…</p>
  }

  if (!cargosPropios.length) {
    return (
      <p className="text-sm text-muted-foreground">
        No hay cargos personalizados para esta empresa.
      </p>
    )
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <Layers className="size-4 text-muted-foreground" />
          Cargos y funciones
        </CardTitle>
        <p className="text-sm text-muted-foreground">
          Administra las funciones de cada cargo. Puedes agregar una por
          una o importar un bloque de texto y el sistema las organiza solo.
        </p>
      </CardHeader>
      <CardContent className="space-y-2">
        {cargosPropios.map((cargo) => (
          <CargoItem
            key={cargo.id}
            cargoId={cargo.id}
            nombre={cargo.nombre}
            departamento={cargo.departamento}
          />
        ))}
      </CardContent>
    </Card>
  )
}

function CargoItem({
  cargoId,
  nombre,
  departamento,
}: {
  cargoId: string
  nombre: string
  departamento: string | null
}) {
  const [abierto, setAbierto] = useState(false)
  const [importarOpen, setImportarOpen] = useState(false)
  const [nuevaFuncion, setNuevaFuncion] = useState("")
  const funcionesQuery = useFuncionesCompletasDeCargo(abierto ? cargoId : null)
  const qc = useQueryClient()

  function invalidar() {
    qc.invalidateQueries({ queryKey: ["funciones", "completas", cargoId] })
  }

  async function agregarFuncion() {
    const desc = nuevaFuncion.trim()
    if (!desc) return
    const { error } = await supabase.from("funciones").insert({
      cargo_id: cargoId,
      numero: (funcionesQuery.data?.length ?? 0) + 1,
      descripcion: desc,
    })
    if (error) {
      toast.error(error.message)
    } else {
      toast.success("Funcion agregada")
      setNuevaFuncion("")
      invalidar()
    }
  }

  async function handlePaste(e: React.ClipboardEvent<HTMLInputElement>) {
    const text = e.clipboardData.getData("text")
    if (!text) return

    const parsed = parsearFunciones(text)
    if (parsed.length > 1) {
      e.preventDefault()
      const rows = parsed.map((desc, i) => ({
        cargo_id: cargoId,
        numero: (funcionesQuery.data?.length ?? 0) + i + 1,
        descripcion: desc,
      }))
      const { error } = await supabase.from("funciones").insert(rows)
      if (error) {
        toast.error(error.message)
      } else {
        toast.success(`${parsed.length} funciones agregadas`)
        invalidar()
      }
    }
  }

  async function eliminarFuncion(id: string) {
    const { error } = await supabase.from("funciones").delete().eq("id", id)
    if (error) {
      toast.error(error.message)
    } else {
      toast.success("Funcion eliminada")
      invalidar()
    }
  }

  return (
    <div className="rounded-lg border border-border">
      {/* Encabezado del cargo */}
      <button
        className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left"
        onClick={() => setAbierto((v) => !v)}
      >
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-sm font-medium text-foreground">{nombre}</span>
          {departamento && (
            <Badge variant="outline" className="text-xs">
              {departamento}
            </Badge>
          )}
        </div>
        {abierto ? (
          <ChevronDown className="size-4 shrink-0 text-muted-foreground" />
        ) : (
          <ChevronRight className="size-4 shrink-0 text-muted-foreground" />
        )}
      </button>

      {/* Cuerpo desplegable */}
      {abierto && (
        <div className="border-t border-border px-4 pb-4 pt-3 space-y-3">
          {/* Lista de funciones */}
          {funcionesQuery.isLoading && (
            <p className="text-xs text-muted-foreground">Cargando funciones…</p>
          )}
          {funcionesQuery.data && funcionesQuery.data.length === 0 && (
            <p className="text-xs text-muted-foreground italic">
              Sin funciones registradas. Agrega una a una o importa en masa.
            </p>
          )}
          {funcionesQuery.data && funcionesQuery.data.length > 0 && (
            <ol className="space-y-1 list-none">
              {funcionesQuery.data.map((f, i) => (
                <li
                  key={f.id}
                  className="group flex items-start gap-2 rounded-md px-2 py-1.5 hover:bg-muted/50"
                >
                  <span className="mt-0.5 min-w-[1.5rem] text-xs font-mono text-muted-foreground">
                    {f.numero ?? i + 1}.
                  </span>
                  <span className="flex-1 text-sm text-foreground">
                    {f.descripcion}
                  </span>
                  <Button
                    variant="ghost"
                    size="icon-xs"
                    className="opacity-0 group-hover:opacity-100 text-destructive hover:text-destructive"
                    onClick={() => eliminarFuncion(f.id)}
                    aria-label="Eliminar funcion"
                  >
                    <Trash2 className="size-3.5" />
                  </Button>
                </li>
              ))}
            </ol>
          )}

          {/* Agregar funcion individual */}
          <div className="flex gap-2">
            <Input
              placeholder="Nueva funcion…"
              value={nuevaFuncion}
              onChange={(e) => setNuevaFuncion(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && agregarFuncion()}
              onPaste={handlePaste}
              className="text-sm"
            />
            <Button
              size="sm"
              variant="outline"
              onClick={agregarFuncion}
              disabled={!nuevaFuncion.trim()}
            >
              <Plus className="size-4" />
            </Button>
          </div>

          {/* Boton importar en masa */}
          <Button
            size="sm"
            variant="outline"
            className="w-full"
            onClick={() => setImportarOpen(true)}
          >
            <Upload className="size-4" />
            Importar funciones en masa
          </Button>

          <ImportarFuncionesDialog
            open={importarOpen}
            onOpenChange={setImportarOpen}
            cargoId={cargoId}
            onSuccess={invalidar}
          />
        </div>
      )}
    </div>
  )
}
