export const MODULOS_PROCESO = [
  { label: "1. Análisis ocupacional", path: "/formulario" },
  { label: "2. Autoevaluación", path: "/autoevaluacion" },
  { label: "3. Evaluación 360", path: "/evaluador" },
  { label: "4. Informe", path: "/informe" },
] as const

/** Link relativo dentro de la SPA (no una página HTML aparte). */
export function moduleUrl(path: string, token: string) {
  return `${path}?empresa=${encodeURIComponent(token)}`
}
