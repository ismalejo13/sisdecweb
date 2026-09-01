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

/** El empleado no puede autoevaluar su desempeño hasta que su jefe
 * directo haya calificado (priorizado) sus funciones primero — sin
 * eso no hay con qué promediar ni qué mostrarle como "sus funciones
 * claves". */
export function useJefeYaCalificoFunciones(empleadoId: string | null, cargoId: string | null) {
  return useQuery({
    queryKey: ["jefe-califico-funciones", empleadoId, cargoId],
    enabled: !!empleadoId,
    queryFn: async () => {
      let q = supabase
        .from("calificacion_funciones")
        .select("id")
        .eq("rol", "jefe")
      
      if (cargoId) q = q.eq("cargo_id", cargoId)
      else q = q.eq("empleado_id", empleadoId as string).is("cargo_id", null)

      const { data, error } = await q.maybeSingle()
      if (error) throw error
      return !!data
    },
  })
}

export function useEmpleadoYaCalificoFunciones(empleadoId: string | null, cargoId: string | null) {
  return useQuery({
    queryKey: ["empleado-califico-funciones", empleadoId, cargoId],
    enabled: !!empleadoId,
    queryFn: async () => {
      let q = supabase
        .from("calificacion_funciones")
        .select("id")
        .eq("rol", "auto")
      
      if (cargoId) q = q.eq("cargo_id", cargoId)
      else q = q.eq("empleado_id", empleadoId as string).is("cargo_id", null)

      const { data, error } = await q.maybeSingle()
      if (error) throw error
      return !!data
    },
  })
}

export function useFuncionesAprobadasYaExisten(empleadoId: string | null, cargoId: string | null) {
  return useQuery({
    queryKey: ["funciones-aprobadas-existen", empleadoId, cargoId],
    enabled: !!empleadoId,
    queryFn: async () => {
      let q = supabase
        .from("calificacion_funciones")
        .select("id")
        .eq("rol", "aprobado")
      
      if (cargoId) q = q.eq("cargo_id", cargoId)
      else q = q.eq("empleado_id", empleadoId as string).is("cargo_id", null)

      const { data, error } = await q.maybeSingle()
      if (error) throw error
      return !!data
    },
  })
}

/** Última calificación de funciones que hizo el jefe para este
 * empleado (frecuencia/consecuencia/complejidad, no el desempeño) —
 * para promediarla con lo que el empleado califique en su propia
 * autoevaluación. */
export function useCalificacionJefe(empleadoId: string | null, cargoId: string | null) {
  return useQuery({
    queryKey: ["calificacion-jefe", empleadoId, cargoId],
    enabled: !!empleadoId,
    queryFn: async (): Promise<FuncionCalificada[]> => {
      let q = supabase
        .from("calificacion_funciones")
        .select("calificaciones")
        .eq("rol", "jefe")

      if (cargoId) q = q.eq("cargo_id", cargoId)
      else q = q.eq("empleado_id", empleadoId as string).is("cargo_id", null)

      const { data, error } = await q.order("created_at", { ascending: false }).limit(1).maybeSingle()
      if (error) throw error
      const raw = data?.calificaciones
      if (!Array.isArray(raw)) return []
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      return (raw as any[]).map((c) => ({
        idx: c.idx,
        descripcion_funcion: c.funcion,
        frecuencia: c.frecuencia,
        consecuencia: c.consecuencia,
        complejidad: c.complejidad,
        puntaje_prioridad: c.total,
        incluida: c.total >= CORTE_PRIORIDAD,
      }))
    },
  })
}

export function useAutoevaluacionExistente(empleadoId: string | null, cargoId: string | null) {
  return useQuery({
    queryKey: ["autoevaluacion-existente", empleadoId, cargoId],
    enabled: !!empleadoId,
    queryFn: async () => {
      let q = supabase
        .from("evaluaciones")
        .select("id, promedio_auto, promedio")
        .eq("empleado_id", empleadoId as string)
        .eq("tipo", "auto")

      if (cargoId) q = q.eq("cargo_id", cargoId)
      else q = q.is("cargo_id", null)

      const { data, error } = await q.maybeSingle()
      if (error) throw error
      return data
    },
  })
}

export function useAutoevaluacionComportamientosExistente(empleadoId: string | null) {
  return useQuery({
    queryKey: ["autoevaluacion-comportamientos-existente", empleadoId],
    enabled: !!empleadoId,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("evaluacion_comportamientos")
        .select("id, promedio")
        .eq("empleado_id", empleadoId as string)
        .eq("rol", "auto")
        .maybeSingle()
      if (error) throw error
      return data
    },
  })
}

export function useFuncionesAprobadas(empleadoId: string | null, cargoId: string | null) {
  return useQuery({
    queryKey: ["funciones-aprobadas", empleadoId, cargoId],
    enabled: !!empleadoId,
    queryFn: async (): Promise<FuncionCalificada[]> => {
      let q = supabase
        .from("calificacion_funciones")
        .select("calificaciones")
        .eq("rol", "aprobado")

      if (cargoId) q = q.eq("cargo_id", cargoId)
      else q = q.eq("empleado_id", empleadoId as string).is("cargo_id", null)

      const { data, error } = await q.order("created_at", { ascending: false }).limit(1).maybeSingle()
      if (error) throw error
      const raw = data?.calificaciones
      if (!Array.isArray(raw)) return []
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      return (raw as any[]).map((c) => ({
        idx: c.idx,
        descripcion_funcion: c.funcion,
        frecuencia: c.frecuencia,
        consecuencia: c.consecuencia,
        complejidad: c.complejidad,
        puntaje_prioridad: c.total,
        incluida: c.incluida ?? true,
      }))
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

// frecuencia (1-5) + consecuencia (1-5) * complejidad (1-5) -> rango
// real 2 a 30, no 3 a 15 (no es una simple suma). El corte de 15 es
// justo debajo de la mitad de esa escala real — "clave" es quedar en
// la mitad de arriba, no ser matemáticamente el promedio del grupo
// (que es lo que hacía esto antes: un corte relativo que cambiaba según
// cuántas funciones tenía cada cargo, en vez de un criterio fijo).
export const CORTE_PRIORIDAD = 15

export function calcularPrioridad(
  funciones: string[],
  califs: Record<number, { frecuencia: number; consecuencia: number; complejidad: number }>
): FuncionCalificada[] {
  return funciones.map((descripcion_funcion, idx) => {
    const c = califs[idx] ?? { frecuencia: 0, consecuencia: 0, complejidad: 0 }
    const puntaje_prioridad = c.frecuencia + c.consecuencia * c.complejidad
    return {
      idx,
      descripcion_funcion,
      frecuencia: c.frecuencia,
      consecuencia: c.consecuencia,
      complejidad: c.complejidad,
      puntaje_prioridad,
      incluida: puntaje_prioridad >= CORTE_PRIORIDAD,
    }
  })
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
