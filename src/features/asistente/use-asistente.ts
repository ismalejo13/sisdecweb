import { useState } from "react"
import { supabase } from "@/lib/supabase"
import type { ContextoAsistente, Mensaje, ToolCall } from "./types"
import { HERRAMIENTAS_SOLO_LECTURA, type NombreHerramienta } from "./tools"

type LlamadaPendiente = {
  id: string
  name: NombreHerramienta
  input: Record<string, unknown>
}

async function pedirAsistente(mensajes: Mensaje[], contexto: ContextoAsistente): Promise<Mensaje> {
  // El servidor exige una sesión real de admin (ver api/asistente.ts) —
  // sin este header, cualquiera que conociera la URL podía gastar las
  // GROQ_API_KEY reales sin haber iniciado sesión. `getSession()` lee
  // de memoria/localStorage, no pega a la red salvo que haga falta
  // refrescar el token.
  const { data: sesion } = await supabase.auth.getSession()
  const token = sesion.session?.access_token
  if (!token) throw new Error("Tu sesión venció — recargá la página e iniciá sesión de nuevo.")

  const res = await fetch("/api/asistente", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ messages: mensajes, contexto }),
  })
  const respuesta = await res.json()
  if (!res.ok) throw new Error(respuesta.error || "Error al hablar con el asistente.")
  return respuesta.message as Mensaje
}

function textoDeMensaje(m: Mensaje): string {
  return typeof m.content === "string" ? m.content : ""
}

/**
 * Maneja la conversación con el asistente de IA del panel admin.
 *
 * Dos tipos de herramienta se tratan distinto:
 * - Herramientas de ESCRITURA (crear/editar/eliminar empresa, vincular
 *   jefe): nunca se ejecutan solas. Quedan en `pendiente` para que el
 *   componente las muestre como tarjeta de confirmación, y quien la use
 *   decide cómo ejecutarla de verdad (mutación real o diálogo real de
 *   borrado) — recién ahí llama a `responderHerramienta(...)`.
 * - Herramientas de SOLO LECTURA (HERRAMIENTAS_SOLO_LECTURA en
 *   tools.ts — ej: buscar empleados de una empresa que no es la
 *   seleccionada): no piden confirmación. Se ejecutan solas vía
 *   `ejecutarLectura` (que pasa el componente) y la conversación sigue
 *   de una — frenar al admin a confirmar una simple consulta sería
 *   solo fricción de más.
 */
export function useAsistente(
  contexto: ContextoAsistente,
  opciones?: {
    ejecutarLectura?: (nombre: NombreHerramienta, input: Record<string, unknown>) => Promise<string>
  }
) {
  const [mensajes, setMensajes] = useState<Mensaje[]>([])
  const [cargando, setCargando] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [pendiente, setPendiente] = useState<LlamadaPendiente | null>(null)

  async function continuarConversacion(historial: Mensaje[]) {
    setCargando(true)
    try {
      const respuesta = await pedirAsistente(historial, contexto)
      setMensajes((prev) => [...prev, respuesta])
      if (respuesta.role === "assistant" && respuesta.tool_calls?.length) {
        await manejarLlamada(respuesta.tool_calls[0], [...historial, respuesta])
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Error al hablar con el asistente.")
    } finally {
      setCargando(false)
    }
  }

  async function manejarLlamada(llamada: ToolCall, historialConRespuesta: Mensaje[]) {
    let input: Record<string, unknown> = {}
    try {
      input = JSON.parse(llamada.function.arguments || "{}")
    } catch {
      input = {}
    }
    const nombre = llamada.function.name as NombreHerramienta

    if (HERRAMIENTAS_SOLO_LECTURA.has(nombre) && opciones?.ejecutarLectura) {
      let resultado: string
      try {
        resultado = await opciones.ejecutarLectura(nombre, input)
      } catch (e) {
        resultado = e instanceof Error ? e.message : "Error al buscar los datos."
      }
      const mensajeResultado: Mensaje = { role: "tool", tool_call_id: llamada.id, content: resultado }
      setMensajes((prev) => [...prev, mensajeResultado])
      await continuarConversacion([...historialConRespuesta, mensajeResultado])
      return
    }

    setPendiente({ id: llamada.id, name: nombre, input })
  }

  async function enviarMensaje(texto: string) {
    if (!texto.trim() || cargando) return
    setError(null)
    const nuevoUsuario: Mensaje = { role: "user", content: texto }
    const historial = [...mensajes, nuevoUsuario]
    setMensajes(historial)
    await continuarConversacion(historial)
  }

  async function responderHerramienta(resultado: string) {
    if (!pendiente) return
    setError(null)
    const mensajeResultado: Mensaje = {
      role: "tool",
      tool_call_id: pendiente.id,
      content: resultado,
    }
    const historial = [...mensajes, mensajeResultado]
    setMensajes(historial)
    setPendiente(null)
    await continuarConversacion(historial)
  }

  async function cancelar() {
    await responderHerramienta("El admin canceló esta acción, no se hizo ningún cambio.")
  }

  return {
    mensajes,
    cargando,
    error,
    pendiente,
    enviarMensaje,
    responderHerramienta,
    cancelar,
    textoDeMensaje,
  }
}
