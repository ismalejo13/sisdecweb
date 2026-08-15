import type { Database, TipoEvaluacion } from "@/types/database"

type EvaluacionRow = Pick<
  Database["public"]["Tables"]["evaluaciones"]["Row"],
  "tipo" | "promedio" | "promedio_auto"
>

export type NivelDesempeno = {
  letra: "A" | "F"
  label: "Aprobado" | "Reprobado"
}

/**
 * Fórmula ÚNICA de promedio consolidado por empleado.
 *
 * Antes existían DOS fórmulas distintas para lo mismo:
 *  - index.html (consolidarEvaluaciones): promediaba TODOS los
 *    registros por igual (1 auto + 4 colaboradores pesaba igual que
 *    1 auto + 1 jefe), sin distinguir el tipo de evaluador.
 *  - informe.html (promGlobal): promediaba 3 "baldes" (auto / jefe /
 *    promedio de colaboradores), que es más justo pero se calculaba
 *    de forma completamente separada e independiente.
 *
 * Esta función es la que ambas pantallas (dashboard e informe) deben
 * usar de acá en adelante, para que el mismo empleado tenga siempre
 * el mismo número en todas partes.
 *
 * Regla: promedio de 3 baldes (auto, jefe, promedio-de-colaboradores),
 * ignorando los baldes vacíos. Si en el futuro se quiere ponderar
 * distinto (ej. jefe pesa más que colaboradores), este es el único
 * lugar que hay que tocar.
 */
export function calcularPromedioConsolidado(
  evaluaciones: EvaluacionRow[]
): number | null {
  const puntaje = (ev: EvaluacionRow) => {
    const esAuto = ev.tipo === "auto"
    const v = esAuto ? (ev.promedio_auto ?? ev.promedio) : ev.promedio
    const num = typeof v === "number" ? v : parseFloat(String(v ?? ""))
    return Number.isFinite(num) && num > 0 ? num : null
  }

  const auto = evaluaciones.find((e) => e.tipo === "auto")
  const jefe = evaluaciones.find((e) => e.tipo === "jefe")
  const colaboradores = evaluaciones.filter((e) =>
    String(e.tipo ?? "").startsWith("colaborador")
  )

  const pAuto = auto ? puntaje(auto) : null
  const pJefe = jefe ? puntaje(jefe) : null
  const puntajesColab = colaboradores
    .map(puntaje)
    .filter((v): v is number => v !== null)
  const pColabProm = puntajesColab.length
    ? puntajesColab.reduce((a, b) => a + b, 0) / puntajesColab.length
    : null

  const baldes = [pAuto, pJefe, pColabProm].filter(
    (v): v is number => v !== null
  )
  if (!baldes.length) return null
  return baldes.reduce((a, b) => a + b, 0) / baldes.length
}

/** Umbral único aprobado/reprobado (≥ 8). Un solo lugar si cambia. */
export function nivelDesempeno(promedio: number): NivelDesempeno {
  return promedio >= 8
    ? { letra: "A", label: "Aprobado" }
    : { letra: "F", label: "Reprobado" }
}

export function etiquetaTipoEvaluacion(tipo: TipoEvaluacion | null): string {
  if (!tipo || tipo === "auto") return "Autoevaluación"
  if (tipo === "jefe") return "Jefe directo"
  if (tipo === "colaborador") return "Colaborador"
  if (tipo.startsWith("colaborador"))
    return "Colaborador " + tipo.replace("colaborador", "")
  return tipo
}
