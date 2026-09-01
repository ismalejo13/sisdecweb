import { supabase } from "@/lib/supabase"

export const ESCALA_INDICADORES = [
  { v: 2, l: "No cumple la meta nunca" },
  { v: 4, l: "Cumple la meta de manera esporádica" },
  { v: 6, l: "Cumple la meta con frecuencia" },
  { v: 8, l: "Cumple la meta siempre" },
  { v: 10, l: "La mayoría de las veces supera la meta" },
]

export async function yaExisteEvaluacionIndicadores(empleadoId: string) {
  const { data, error } = await supabase
    .from("evaluacion_indicadores")
    .select("id, promedio")
    .eq("empleado_id", empleadoId)
    .maybeSingle()
  if (error) throw error
  return data ? { id: data.id, promedio: data.promedio } : null
}

export async function guardarEvaluacionIndicadores(input: {
  empresaId: string
  empleadoId: string
  empleadoNombre: string
  evaluadorNombre: string
  indicadores: { nombre: string; valor: number }[]
}) {
  const calificaciones = input.indicadores.map(i => i.valor)
  const promedio = calificaciones.length
    ? calificaciones.reduce((a, b) => a + b, 0) / calificaciones.length
    : null

  const { data: cab, error: errCab } = await supabase
    .from("evaluacion_indicadores")
    .insert({
      empresa_id: input.empresaId,
      empleado_id: input.empleadoId,
      empleado_nombre: input.empleadoNombre,
      evaluador_nombre: input.evaluadorNombre,
      promedio,
    })
    .select()
    .single()
  if (errCab) throw errCab

  if (input.indicadores.length) {
    const detalle = input.indicadores.map((i) => ({
      evaluacion_id: cab.id,
      indicador_nombre: i.nombre,
      calificacion: i.valor,
    }))
    const { error: errDet } = await supabase.from("indicador_detalle").insert(detalle)
    if (errDet) throw errDet
  }

  return { promedio }
}
