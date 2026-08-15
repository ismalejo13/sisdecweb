// Formato de mensajes estilo OpenAI (el que habla Groq) — distinto del
// de Anthropic: acá una llamada a herramienta va en `tool_calls` sobre
// el mensaje del asistente (no como bloque dentro de `content`), y la
// respuesta de esa herramienta es un mensaje aparte con role "tool",
// no un bloque "tool_result".

export type ToolCall = {
  id: string
  type: "function"
  function: { name: string; arguments: string } // arguments viene como JSON en texto
}

export type Mensaje =
  | { role: "user"; content: string }
  | { role: "assistant"; content: string | null; tool_calls?: ToolCall[] }
  | { role: "tool"; tool_call_id: string; content: string }

/** Mismo resumen de datos que arma el system prompt del lado del
 * servidor (ver api/asistente.ts) — acá solo se construye a partir de
 * lo que el panel admin ya tiene cargado con React Query, sin
 * consultas nuevas a Supabase. */
export type ContextoAsistente = {
  empresas: {
    id: string
    nombre: string
    ciudad: string | null
    totalEmpleadosEvaluados: number
    promedioEmpresa: number | null
    aprobados: number
    reprobados: number
  }[]
  empresaSeleccionada?: {
    id: string
    nombre: string
    empleados: {
      id: string
      nombre: string
      cargoNombre: string | null
      promedioConsolidado: number | null
      jefeVinculado: boolean
      jefeInmediatoTexto: string | null
    }[]
  } | null
}
