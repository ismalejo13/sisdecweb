import { useQuery } from "@tanstack/react-query"
import { supabase } from "@/lib/supabase"

export function useEmpleado(empleadoId: string | null) {
  return useQuery({
    queryKey: ["empleado", empleadoId],
    enabled: !!empleadoId,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("empleados")
        .select("*, cargos(id, nombre, cargo_key)")
        .eq("id", empleadoId as string)
        .single()
      if (error) throw error
      return data
    },
  })
}

export function useAutoevaluacionExistente(empleadoId: string | null) {
  return useQuery({
    queryKey: ["autoevaluacion-existente", empleadoId],
    enabled: !!empleadoId,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("evaluaciones")
        .select("id, promedio_auto, promedio")
        .eq("empleado_id", empleadoId as string)
        .eq("tipo", "auto")
        .maybeSingle()
      if (error) throw error
      return data
    },
  })
}

export type FuncionCalificada = {
  idx: number
  descripcion_funcion: string
  frecuencia: number
  consecuencia: number
  complejidad: number
  puntaje_prioridad: number
  incluida: boolean
  calificacion_auto?: number
}

export function calcularPrioridad(
  funciones: string[],
  califs: Record<number, { frecuencia: number; consecuencia: number; complejidad: number }>
): FuncionCalificada[] {
  const base = funciones.map((descripcion_funcion, idx) => {
    const c = califs[idx] ?? { frecuencia: 0, consecuencia: 0, complejidad: 0 }
    const puntaje_prioridad = c.frecuencia + c.consecuencia * c.complejidad
    return {
      idx,
      descripcion_funcion,
      frecuencia: c.frecuencia,
      consecuencia: c.consecuencia,
      complejidad: c.complejidad,
      puntaje_prioridad,
      incluida: false,
    }
  })
  const conPuntaje = base.filter((f) => f.puntaje_prioridad > 0)
  const promedio = conPuntaje.length
    ? conPuntaje.reduce((a, b) => a + b.puntaje_prioridad, 0) / conPuntaje.length
    : 0
  return base.map((f) => ({
    ...f,
    incluida: promedio > 0 ? f.puntaje_prioridad >= promedio : true,
  }))
}

export async function guardarAutoevaluacion(input: {
  empresaId: string
  empleadoId: string
  cargoId: string | null
  nombreEmpleado: string
  nombreEvaluador: string
  funciones: FuncionCalificada[]
  calificaciones: Record<number, number>
}) {
  const incluidas = input.funciones.filter((f) => f.incluida)
  const notas = incluidas.map((f) => input.calificaciones[f.idx]).filter(Boolean)
  const promedio = notas.length ? notas.reduce((a, b) => a + b, 0) / notas.length : 0
  const nivel = promedio >= 8 ? "Aprobado" : "Reprobado"

  const funcionesPriorizadas = incluidas.map((f) => ({
    idx: f.idx,
    descripcion_funcion: f.descripcion_funcion,
    frecuencia: f.frecuencia,
    consecuencia: f.consecuencia,
    complejidad: f.complejidad,
    puntaje_prioridad: f.puntaje_prioridad,
    calificacion_auto: input.calificaciones[f.idx] ?? null,
    incluida: true,
  }))

  const { data: evalData, error: evalErr } = await supabase
    .from("evaluaciones")
    .insert({
      empresa_id: input.empresaId,
      empleado_id: input.empleadoId,
      cargo_id: input.cargoId,
      nombre_empleado: input.nombreEmpleado,
      nombre_evaluador: input.nombreEvaluador || "Autoevaluación",
      tipo: "auto",
      promedio: Number(promedio.toFixed(2)),
      promedio_auto: Number(promedio.toFixed(2)),
      funciones_priorizadas: funcionesPriorizadas,
      nivel_desempeno: nivel,
    })
    .select()
    .single()
  if (evalErr) throw evalErr

  const detalle = incluidas.map((f) => ({
    evaluacion_id: evalData.id,
    descripcion_funcion: f.descripcion_funcion,
    calificacion: input.calificaciones[f.idx] ?? null,
  }))
  if (detalle.length) {
    const { error: detErr } = await supabase.from("evaluacion_detalle").insert(detalle)
    if (detErr) throw detErr
  }

  return { evaluacionId: evalData.id, promedio, nivel }
}
