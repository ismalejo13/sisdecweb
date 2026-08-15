import { useState } from "react"
import type { ContextoAsistente, Mensaje } from "./types"
import type { NombreHerramienta } from "./tools"

type LlamadaPendiente = {
  id: string
  name: NombreHerramienta
  input: Record<string, unknown>
}

async function pedirAsistente(mensajes: Mensaje[], contexto: ContextoAsistente): Promise<Mensaje> {
  const res = await fetch("/api/asistente", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ messages: mensajes, contexto }),
  })
  const data = await res.json()
  if (!res.ok) throw new Error(data.error || "Error al hablar con el asistente.")
  return data.message as Mensaje
}

function textoDeMensaje(m: Mensaje): string {
  return typeof m.content === "string" ? m.content : ""
}

/**
 * Maneja la conversación con el asistente de IA del panel admin. No
 * ejecuta ninguna herramienta por su cuenta: cuando la respuesta trae
 * un `tool_calls`, lo deja en `pendiente` para que el componente lo
 * muestre como tarjeta de confirmación. Quien la use decide cómo
 * ejecutarla de verdad (llamando a la mutación real, o abriendo el
 * diálogo real de borrado) y avisa acá con `responderHerramienta(...)`
 * para que la conversación siga — o con `cancelar()` si el admin no
 * quiere.
 */
export function useAsistente(contexto: ContextoAsistente) {
  const [mensajes, setMensajes] = useState<Mensaje[]>([])
  const [cargando, setCargando] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [pendiente, setPendiente] = useState<LlamadaPendiente | null>(null)

  function procesarRespuesta(respuesta: Mensaje) {
    setMensajes((prev) => [...prev, respuesta])
    if (respuesta.role === "assistant" && respuesta.tool_calls?.length) {
      const llamada = respuesta.tool_calls[0]
      let input: Record<string, unknown> = {}
      try {
        input = JSON.parse(llamada.function.arguments || "{}")
      } catch {
        input = {}
      }
      setPendiente({ id: llamada.id, name: llamada.function.name as NombreHerramienta, input })
    }
  }

  async function enviarMensaje(texto: string) {
    if (!texto.trim() || cargando) return
    setError(null)
    const nuevoUsuario: Mensaje = { role: "user", content: texto }
    const historial = [...mensajes, nuevoUsuario]
    setMensajes(historial)
    setCargando(true)
    try {
      const respuesta = await pedirAsistente(historial, contexto)
      procesarRespuesta(respuesta)
    } catch (e) {
      setError(e instanceof Error ? e.message : "Error al hablar con el asistente.")
    } finally {
      setCargando(false)
    }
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
    setCargando(true)
    try {
      const respuesta = await pedirAsistente(historial, contexto)
      procesarRespuesta(respuesta)
    } catch (e) {
      setError(e instanceof Error ? e.message : "Error al hablar con el asistente.")
    } finally {
      setCargando(false)
    }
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
