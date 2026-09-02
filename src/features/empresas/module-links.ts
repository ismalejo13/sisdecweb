// La autoevaluación NO está acá: a diferencia de los otros 3 módulos,
// no existe un link genérico "por empresa" que funcione — la pantalla
// de autoevaluación siempre necesita, además del token de empresa, el
// id del empleado puntual (?empleado=...), porque es la autoevaluación
// DE alguien específico. Antes había un botón "2. Autoevaluación" acá
// que armaba el link sin ese id y por lo tanto SIEMPRE daba "Link
// inválido" — no era un caso raro, no podía funcionar nunca, para
// ninguna empresa. El link real y funcional se genera solo, personal
// para cada empleado, apenas termina de enviar su análisis ocupacional
// (botón "Iniciar autoevaluación" en formulario-page.tsx) — no hace
// falta compartirlo a mano desde acá.
export const MODULOS_PROCESO = [
  { label: "1. Análisis ocupacional", path: "/formulario" },
  { label: "2. Calificación de Funciones", path: "/calificacion" },
  { label: "3. Evaluación 360", path: "/evaluador" },
  { label: "4. Evaluación de Indicadores", path: "/indicadores" },
  { label: "5. Informe", path: "/informe" },
] as const

/** Link relativo dentro de la SPA (no una página HTML aparte). */
export function moduleUrl(path: string, token: string) {
  return `${path}?empresa=${encodeURIComponent(token)}`
}
