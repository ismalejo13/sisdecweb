import { useQuery } from "@tanstack/react-query"
import { supabase } from "@/lib/supabase"
import type { RolCalificacion, TipoEvaluacion } from "@/types/database"
import { calcularPrioridad, type FuncionCalificada } from "@/features/autoevaluacion/api"

/**
 * Prioridad "oficial" de las funciones para la evaluación de desempeño:
 * promedio entre lo que calificó el evaluador (jefe/colaborador) AHORA
 * y lo que ya había calificado el empleado en su autoevaluación (si
 * existe). Antes esto se reconciliaba por índice O por texto de la
 * descripción con match difuso; acá el índice siempre corresponde a la
 * misma lista de funciones (viene del mismo cargo_id), así que el
 * emparejamiento es exacto, no heurístico.
 */
export function calcularPrioridadCombinada(
  funciones: string[],
  califsEvaluador: Record<number, { frecuencia: number; consecuencia: number; complejidad: number }>,
  prioridadAuto: FuncionCalificada[]
): FuncionCalificada[] {
  const propia = calcularPrioridad(funciones, califsEvaluador)
  const autoPorIdx = new Map(prioridadAuto.map((f) => [f.idx, f.puntaje_prioridad]))

  const combinada = propia.map((f) => {
    const puntajeAuto = autoPorIdx.get(f.idx)
    const valores = [f.puntaje_prioridad, puntajeAuto].filter(
      (v): v is number => typeof v === "number" && v > 0
    )
    const promedio = valores.length ? valores.reduce((a, b) => a + b, 0) / valores.length : 0
    return { ...f, puntaje_prioridad: promedio }
  })

  const conPuntaje = combinada.filter((f) => f.puntaje_prioridad > 0)
  const corte = conPuntaje.length
    ? conPuntaje.reduce((a, b) => a + b.puntaje_prioridad, 0) / conPuntaje.length
    : 0
  return combinada.map((f) => ({
    ...f,
    incluida: corte > 0 ? f.puntaje_prioridad >= corte : true,
  }))
}

export function useEmpleadosParaEvaluar(empresaId: string | null) {
  return useQuery({
    queryKey: ["empleados", "para-evaluar", empresaId],
    enabled: !!empresaId,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("empleados")
        .select("id, nombre, cargo_id, cargos(id, nombre, cargo_key)")
        .eq("empresa_id", empresaId as string)
        .order("nombre")
      if (error) throw error
      return data
    },
  })
}

/** rol de UI (jefe/colaborador1-4) -> rol que acepta cada tabla. */
export function rolParaCalificacionFunciones(rol: TipoEvaluacion): RolCalificacion {
  return rol === "jefe" ? "jefe" : "colaborador"
}

export async function yaExisteEvaluacion(empleadoId: string, tipo: TipoEvaluacion) {
  const { data, error } = await supabase
    .from("evaluaciones")
    .select("id")
    .eq("empleado_id", empleadoId)
    .eq("tipo", tipo)
    .maybeSingle()
  if (error) throw error
  return !!data
}

export async function yaExisteComportamiento(empleadoId: string, rol: TipoEvaluacion) {
  const { data, error } = await supabase
    .from("evaluacion_comportamientos")
    .select("id")
    .eq("empleado_id", empleadoId)
    .eq("rol", rol)
    .maybeSingle()
  if (error) throw error
  return !!data
}

export async function obtenerPrioridadAuto(empleadoId: string): Promise<FuncionCalificada[]> {
  const { data } = await supabase
    .from("evaluaciones")
    .select("funciones_priorizadas")
    .eq("empleado_id", empleadoId)
    .eq("tipo", "auto")
    .maybeSingle()
  const raw = data?.funciones_priorizadas
  if (Array.isArray(raw)) return raw as unknown as FuncionCalificada[]
  return []
}

export async function guardarCalificacionFunciones(input: {
  empresaId: string
  empleadoId: string
  cargoId: string | null
  cargoNombre: string | null
  empleadoNombre: string
  evaluadorNombre: string
  rol: RolCalificacion
  calificaciones: { idx: number; funcion: string; frecuencia: number; consecuencia: number; complejidad: number; total: number }[]
}) {
  const { error } = await supabase.from("calificacion_funciones").insert({
    empresa_id: input.empresaId,
    empleado_id: input.empleadoId,
    cargo_id: input.cargoId,
    cargo_nombre: input.cargoNombre,
    empleado_nombre: input.empleadoNombre,
    evaluador_nombre: input.evaluadorNombre,
    rol: input.rol,
    calificaciones: input.calificaciones,
  })
  if (error) throw error
}

export async function guardarEvaluacionDesempeno(input: {
  empresaId: string
  empleadoId: string
  cargoId: string | null
  empleadoNombre: string
  evaluadorNombre: string
  tipo: TipoEvaluacion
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
    puntaje_prioridad: f.puntaje_prioridad,
    incluida: true,
  }))

  const { data: evalData, error: evalErr } = await supabase
    .from("evaluaciones")
    .insert({
      empresa_id: input.empresaId,
      empleado_id: input.empleadoId,
      cargo_id: input.cargoId,
      nombre_empleado: input.empleadoNombre,
      nombre_evaluador: input.evaluadorNombre,
      tipo: input.tipo,
      promedio: Number(promedio.toFixed(2)),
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

export async function guardarComportamientos(input: {
  empresaId: string
  empleadoId: string
  empleadoNombre: string
  evaluadorNombre: string
  rol: TipoEvaluacion
  calificaciones: { competenciaId: string; valor: number }[]
}) {
  const promedio = input.calificaciones.length
    ? input.calificaciones.reduce((a, b) => a + b.valor, 0) / input.calificaciones.length
    : null

  const { data: cab, error: errCab } = await supabase
    .from("evaluacion_comportamientos")
    .insert({
      empresa_id: input.empresaId,
      empleado_id: input.empleadoId,
      empleado_nombre: input.empleadoNombre,
      evaluador_nombre: input.evaluadorNombre,
      rol: input.rol,
      promedio,
    })
    .select()
    .single()
  if (errCab) throw errCab

  if (input.calificaciones.length) {
    const detalle = input.calificaciones.map((c) => ({
      evaluacion_id: cab.id,
      competencia_id: c.competenciaId,
      calificacion: c.valor,
    }))
    const { error: errDet } = await supabase.from("comportamiento_detalle").insert(detalle)
    if (errDet) throw errDet
  }

  return { promedio }
}
