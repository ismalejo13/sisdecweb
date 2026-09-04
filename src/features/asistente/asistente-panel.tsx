import { useMemo, useState } from "react"
import { toast } from "sonner"
import { Bot, Send, X, Check, Ban, Sparkles } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { useCrearEmpresa, useEditarEmpresa } from "@/features/empresas/api"
import {
  useVincularJefe,
  obtenerEmpleadosDeEmpresa,
  type EmpleadoConRanking,
} from "@/features/empleados/api"
import { EliminarEmpresaDialog } from "@/features/empresas/eliminar-empresa-dialog"
import type { EmpresaConEstadisticas } from "@/features/empresas/types"
import { useAsistente } from "./use-asistente"
import type { ContextoAsistente } from "./types"
import type {
  EntradaBuscarEmpleadosEmpresa,
  EntradaCrearEmpresa,
  EntradaEditarEmpresa,
  EntradaEliminarEmpresa,
  EntradaVincularJefe,
  NombreHerramienta,
} from "./tools"

/**
 * Asistente de IA del panel admin. Puede responder preguntas sobre los
 * datos que el panel ya tiene cargados (nunca inventa cifras) y
 * proponer acciones — crear/editar/eliminar una empresa, vincular un
 * jefe — pero cada una se muestra como tarjeta de confirmación antes
 * de ejecutarse. La ejecución real siempre pasa por las mismas
 * mutaciones ya probadas del resto del panel (useCrearEmpresa,
 * useEditarEmpresa, useVincularJefe) con la misma sesión autenticada
 * de siempre — el asistente nunca habla con Supabase directo.
 */
export function AsistentePanel({
  empresas,
  empresaSeleccionada,
}: {
  empresas: EmpresaConEstadisticas[]
  empresaSeleccionada?: { id: string; nombre: string; empleados: EmpleadoConRanking[] } | null
}) {
  const [abierto, setAbierto] = useState(false)
  const [texto, setTexto] = useState("")
  const [empresaAEliminar, setEmpresaAEliminar] = useState<EmpresaConEstadisticas | null>(null)

  const contexto: ContextoAsistente = useMemo(
    () => ({
      empresas: empresas.map((e) => ({
        id: e.id,
        nombre: e.nombre,
        ciudad: e.ciudad,
        totalEmpleadosEvaluados: e.totalEmpleadosEvaluados,
        promedioEmpresa: e.promedioEmpresa,
        aprobados: e.aprobados,
        reprobados: e.reprobados,
      })),
      empresaSeleccionada: empresaSeleccionada
        ? {
            id: empresaSeleccionada.id,
            nombre: empresaSeleccionada.nombre,
            empleados: empresaSeleccionada.empleados.map((emp) => ({
              id: emp.id,
              nombre: emp.nombre,
              cargoNombre: emp.cargoNombre,
              promedioConsolidado: emp.promedioConsolidado,
              jefeVinculado: emp.jefe_vinculado,
              jefeInmediatoTexto: emp.jefe_inmediato_texto,
            })),
          }
        : null,
    }),
    [empresas, empresaSeleccionada]
  )

  // Herramienta de solo lectura: se ejecuta sola (ver HERRAMIENTAS_SOLO_LECTURA
  // en tools.ts), así que el resultado va directo como texto plano —
  // nunca ids/uuids, la IA no tiene por qué mostrárselos al admin, son
  // solo para que ELLA identifique a quién se refiere en la próxima
  // herramienta si hace falta.
  async function ejecutarLectura(nombre: NombreHerramienta, input: Record<string, unknown>): Promise<string> {
    if (nombre === "buscar_empleados_empresa") {
      const { empresa_id } = input as unknown as EntradaBuscarEmpleadosEmpresa
      const empresa = empresas.find((e) => e.id === empresa_id)
      if (!empresa) return "No encontré ninguna empresa con ese id — revisá la lista de empresas del contexto."
      const empleadosDeEsaEmpresa = await obtenerEmpleadosDeEmpresa(empresa_id)
      if (!empleadosDeEsaEmpresa.length) return `${empresa.nombre} todavía no tiene empleados registrados.`
      const lineas = empleadosDeEsaEmpresa.map(
        (e) =>
          `- ${e.nombre} · ${e.cargoNombre ?? "sin cargo"} · promedio ${
            e.promedioConsolidado !== null ? e.promedioConsolidado.toFixed(1) : "sin evaluar"
          }`
      )
      return `Empleados de ${empresa.nombre}:\n${lineas.join("\n")}`
    }
    return "Herramienta de lectura no reconocida."
  }

  const { mensajes, cargando, error, pendiente, enviarMensaje, responderHerramienta, cancelar, textoDeMensaje } =
    useAsistente(contexto, { ejecutarLectura })

  const crearEmpresa = useCrearEmpresa()
  const editarEmpresa = useEditarEmpresa()
  const vincularJefe = useVincularJefe()

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault()
    const t = texto
    setTexto("")
    await enviarMensaje(t)
  }

  async function ejecutarPendiente() {
    if (!pendiente) return
    try {
      if (pendiente.name === "crear_empresa") {
        const input = pendiente.input as unknown as EntradaCrearEmpresa
        const creada = await crearEmpresa.mutateAsync({
          nombre: input.nombre,
          ruc: input.ruc || null,
          ciudad: input.ciudad || null,
          sector: input.sector || null,
          responsable: input.responsable,
          cargo_responsable: input.cargo_responsable || null,
          email_contacto: input.email_contacto || null,
          peso_funciones: 33.33,
          peso_comportamientos: 33.33,
          peso_indicadores: 33.34,
        })
        toast.success("Empresa creada")
        await responderHerramienta(`Empresa creada correctamente: "${creada.nombre}" (id=${creada.id}).`)
        return
      }
      if (pendiente.name === "editar_empresa") {
        const input = pendiente.input as unknown as EntradaEditarEmpresa
        const original = empresas.find((e) => e.id === input.empresa_id)
        if (!original) {
          await responderHerramienta(`No encontré ninguna empresa con id=${input.empresa_id}.`)
          return
        }
        await editarEmpresa.mutateAsync({
          id: input.empresa_id,
          nombre: input.nombre ?? original.nombre,
          ruc: input.ruc ?? original.ruc,
          ciudad: input.ciudad ?? original.ciudad,
          sector: input.sector ?? original.sector,
          responsable: input.responsable ?? original.responsable ?? "",
          cargo_responsable: input.cargo_responsable ?? original.cargo_responsable,
          email_contacto: input.email_contacto ?? null,
          peso_funciones: original.peso_funciones,
          peso_comportamientos: original.peso_comportamientos,
          peso_indicadores: original.peso_indicadores,
        })
        toast.success("Empresa actualizada")
        await responderHerramienta(`Empresa "${original.nombre}" actualizada correctamente.`)
        return
      }
      if (pendiente.name === "eliminar_empresa") {
        const input = pendiente.input as unknown as EntradaEliminarEmpresa
        const objetivo = empresas.find((e) => e.id === input.empresa_id)
        if (!objetivo) {
          await responderHerramienta(`No encontré ninguna empresa con id=${input.empresa_id}.`)
          return
        }
        setEmpresaAEliminar(objetivo)
        await responderHerramienta(
          `Abrí el diálogo real de confirmación para eliminar "${objetivo.nombre}". Es una acción seria (desaparece del panel y sus links dejan de funcionar), así que el admin tiene que escribir el nombre exacto de la empresa ahí para confirmarla — todavía no se hizo nada.`
        )
        return
      }
      if (pendiente.name === "vincular_jefe") {
        const input = pendiente.input as unknown as EntradaVincularJefe
        const empleado = empresaSeleccionada?.empleados.find((e) => e.id === input.empleado_id)
        await vincularJefe.mutateAsync({ empleadoId: input.empleado_id, jefeId: input.jefe_id })
        toast.success("Jefe actualizado")
        await responderHerramienta(
          input.jefe_id
            ? `Listo, vinculé a ${empleado?.nombre ?? "el empleado"} con su jefe.`
            : `Listo, marqué a ${empleado?.nombre ?? "el empleado"} como sin jefe dentro de esta empresa.`
        )
        return
      }
    } catch (e) {
      await responderHerramienta(e instanceof Error ? e.message : "Error al ejecutar la acción.")
    }
  }

  return (
    <>
      {/* Backdrop solo en mobile: sin esto, el panel (que en pantallas
          chicas ocupa casi toda la altura) dejaba una franja del
          contenido de atrás asomando en los bordes, confuso y todavía
          "clicable" debajo de un panel que se supone tiene el foco. En
          sm+ el panel es una tarjeta chica flotante, no hace falta. */}
      {abierto && (
        <div
          className="fixed inset-0 z-30 bg-foreground/20 sm:hidden"
          onClick={() => setAbierto(false)}
          aria-hidden="true"
        />
      )}

      {/* Solo visible cuando el panel está cerrado. Abierto, quedaba fijo
          (z-50, arriba del panel) justo en la esquina donde el
          formulario tiene su propio botón de enviar — tapándolo con un
          ícono de X que parecía un segundo "cerrar" al lado del que ya
          tiene el header del panel. El panel ya tiene su propio botón
          de cerrar; este de acá solo hace falta para abrirlo. */}
      {!abierto && (
        <Button
          className="fixed right-5 bottom-5 z-50 size-12 rounded-full p-0 shadow-lg"
          onClick={() => setAbierto(true)}
          title="Asistente SISDEC"
        >
          <Bot className="size-5" />
        </Button>
      )}

      {abierto && (
        // Mobile: hoja casi de pantalla completa (deja ver el header de
        // arriba). Desktop (sm+): la tarjeta chica flotante de antes.
        <Card className="fixed inset-x-4 top-20 bottom-4 z-40 flex flex-col overflow-hidden p-0 shadow-xl sm:inset-x-auto sm:top-auto sm:right-5 sm:bottom-20 sm:h-[min(560px,70vh)] sm:w-[380px]">
          <div className="flex items-center gap-2 border-b border-border bg-muted/40 px-4 py-3">
            <Sparkles className="size-4 text-brand-foreground" />
            <div className="font-heading text-sm text-foreground">Asistente SISDEC</div>
            <Button
              variant="ghost"
              size="icon-xs"
              className="ml-auto max-sm:size-10"
              title="Cerrar"
              onClick={() => setAbierto(false)}
            >
              <X className="size-4" />
            </Button>
          </div>

          <CardContent className="flex-1 space-y-3 overflow-y-auto p-4">
            {!mensajes.length && (
              <p className="text-sm text-muted-foreground">
                Pregúntame sobre tus empresas y empleados, o pídeme que
                cree una empresa, edite datos, o vincule un jefe. Cada
                acción la confirmas tú antes de que se guarde algo.
              </p>
            )}
            {mensajes.map((m, i) => {
              const t = textoDeMensaje(m)
              if (!t) return null
              return (
                <div
                  key={i}
                  className={`max-w-[85%] rounded-xl px-3 py-2 text-sm ${
                    m.role === "user"
                      ? "ml-auto bg-foreground text-background"
                      : "bg-muted text-foreground"
                  }`}
                >
                  {t}
                </div>
              )
            })}

            {pendiente && (
              <div className="rounded-xl border border-brand-border bg-brand-soft p-3 text-sm">
                <div className="mb-2 font-medium text-foreground">
                  Quiere: <TarjetaAccion nombre={pendiente.name} input={pendiente.input} />
                </div>
                <div className="flex gap-2">
                  <Button size="sm" onClick={ejecutarPendiente} disabled={cargando}>
                    <Check className="size-3.5" /> Confirmar
                  </Button>
                  <Button size="sm" variant="ghost" onClick={cancelar} disabled={cargando}>
                    <Ban className="size-3.5" /> Cancelar
                  </Button>
                </div>
              </div>
            )}

            {cargando && (
              <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                <span className="size-1.5 animate-pulse rounded-full bg-muted-foreground" />
                Pensando…
              </div>
            )}
            {error && <p className="text-sm font-medium text-destructive">{error}</p>}
          </CardContent>

          <form onSubmit={onSubmit} className="flex items-center gap-2 border-t border-border p-3">
            <Input
              value={texto}
              onChange={(e) => setTexto(e.target.value)}
              placeholder="Escribe tu pregunta o pedido…"
              disabled={cargando || !!pendiente}
            />
            <Button type="submit" size="icon" disabled={cargando || !!pendiente || !texto.trim()}>
              <Send className="size-4" />
            </Button>
          </form>
        </Card>
      )}

      {empresaAEliminar && (
        <EliminarEmpresaDialog
          empresa={empresaAEliminar}
          open={!!empresaAEliminar}
          onOpenChange={(open) => {
            if (!open) setEmpresaAEliminar(null)
          }}
        />
      )}
    </>
  )
}

function TarjetaAccion({ nombre, input }: { nombre: string; input: Record<string, unknown> }) {
  if (nombre === "crear_empresa") {
    return (
      <>
        crear la empresa <strong>{String(input.nombre)}</strong>
        {input.ciudad ? ` en ${String(input.ciudad)}` : ""}
        {input.responsable ? `, responsable: ${String(input.responsable)}` : ""}.
      </>
    )
  }
  if (nombre === "editar_empresa") {
    const campos = Object.entries(input)
      .filter(([k]) => k !== "empresa_id")
      .map(([k, v]) => `${k}: ${String(v)}`)
      .join(", ")
    return <>editar la empresa ({campos || "sin cambios detectados"}).</>
  }
  if (nombre === "eliminar_empresa") {
    return <>eliminar una empresa (vas a tener que confirmarlo escribiendo su nombre).</>
  }
  if (nombre === "vincular_jefe") {
    return (
      <>
        {input.jefe_id
          ? "vincular a este empleado con su jefe."
          : "marcar a este empleado como sin jefe en esta empresa."}
      </>
    )
  }
  return <>{nombre}</>
}
