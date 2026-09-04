import { useQuery, useQueryClient, useMutation } from "@tanstack/react-query"
import { supabase } from "@/lib/supabase"
import { calcularPromedioConsolidado } from "@/lib/scoring"
import type { Database } from "@/types/database"

type EmpleadoRow = Database["public"]["Tables"]["empleados"]["Row"]
type EvaluacionRow = Database["public"]["Tables"]["evaluaciones"]["Row"]

export type EmpleadoConRanking = EmpleadoRow & {
  cargoNombre: string | null
  evaluaciones: Pick<EvaluacionRow, "id" | "tipo" | "promedio" | "promedio_auto" | "nombre_evaluador">[]
  promedioConsolidado: number | null
}

/** Misma consulta que usa el hook de abajo, pero como función suelta —
 * para poder llamarla imperativamente (ej: el asistente de IA buscando
 * empleados de una empresa que no es la seleccionada en pantalla) sin
 * tener que montar un hook nuevo cada vez. */
export async function obtenerEmpleadosDeEmpresa(empresaId: string): Promise<EmpleadoConRanking[]> {
  const [
    { data: empleados, error: errEmp }, 
    { data: evaluaciones, error: errEv },
    { data: comportamientos, error: errComp },
    { data: indicadores, error: errInd },
    { data: empresa, error: errEmpresa }
  ] = await Promise.all([
      supabase
        .from("empleados")
        .select("*, cargos(nombre)")
        .eq("empresa_id", empresaId)
        .order("nombre"),
      supabase
        .from("evaluaciones")
        .select("id, empleado_id, tipo, promedio, promedio_auto, nombre_evaluador")
        .eq("empresa_id", empresaId),
      supabase
        .from("evaluacion_comportamientos")
        .select("id, empleado_id, promedio")
        .eq("empresa_id", empresaId),
      supabase
        .from("evaluacion_indicadores")
        .select("id, empleado_id, promedio")
        .eq("empresa_id", empresaId),
      supabase
        .from("empresas")
        .select("peso_funciones, peso_comportamientos, peso_indicadores")
        .eq("id", empresaId)
        .single()
    ])
  if (errEmp) throw errEmp
  if (errEv) throw errEv
  if (errComp) throw errComp
  if (errInd) throw errInd
  if (errEmpresa) throw errEmpresa

  return (empleados ?? []).map((emp) => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const cargoNombre = (emp as any).cargos?.nombre ?? null
    const evalsDelEmpleado = (evaluaciones ?? []).filter(
      (e) => e.empleado_id === emp.id
    )
    const compsDelEmpleado = (comportamientos ?? []).filter((c) => c.empleado_id === emp.id)
    const indsDelEmpleado = (indicadores ?? []).filter((i) => i.empleado_id === emp.id)

    const promFunciones = calcularPromedioConsolidado(evalsDelEmpleado)
    const promComp = compsDelEmpleado.length 
      ? compsDelEmpleado.reduce((s, c) => s + (Number(c.promedio) || 0), 0) / compsDelEmpleado.length 
      : null
    const promInd = indsDelEmpleado.length
      ? indsDelEmpleado.reduce((s, i) => s + (Number(i.promedio) || 0), 0) / indsDelEmpleado.length
      : null

    const promPonderado = (promFunciones === null || promComp === null || promInd === null) 
      ? null 
      : (promFunciones * (empresa.peso_funciones / 100) * 3) + 
        (promComp * (empresa.peso_comportamientos / 100) * 3) + 
        (promInd * (empresa.peso_indicadores / 100) * 3)

    return {
      ...emp,
      cargoNombre,
      evaluaciones: evalsDelEmpleado,
      promedioConsolidado: promPonderado, // Usamos la propiedad existente pero con la nueva lógica (sobre 30)
    }
  })
}

/** Empleados de una empresa + sus evaluaciones + promedio consolidado
 * (misma fórmula única de lib/scoring.ts que usa el tab Empresas). */
export function useEmpleadosDeEmpresa(empresaId: string | null) {
  return useQuery({
    queryKey: ["empleados", "de-empresa", empresaId],
    enabled: !!empresaId,
    queryFn: () => obtenerEmpleadosDeEmpresa(empresaId as string),
  })
}

/**
 * Busca (o crea) la fila de `empleados` correspondiente, y de paso
 * intenta resolver la jerarquía en ambas direcciones:
 *  - hacia arriba: si el texto de "jefe inmediato" ya coincide con un
 *    empleado existente, lo vincula.
 *  - hacia abajo: si algún empleado registrado antes había puesto a
 *    ESTE nombre como su jefe (y todavía no se había podido resolver),
 *    también se vincula ahora.
 * Esto reemplaza el backfill por lotes de la migración 01 con
 * resolución en vivo cada vez que alguien pasa por el formulario o la
 * autoevaluación — así el organigrama se va completando solo a medida
 * que se registra gente, sin depender de que alguien corra el SQL de
 * nuevo.
 */
export async function buscarOCrearEmpleado(input: {
  empresaId: string
  cargoId: string | null
  nombre: string
  analisisOcupacionalId?: string | null
  jefeInmediatoTexto?: string | null
}): Promise<EmpleadoRow> {
  const nombreNorm = input.nombre.trim().toLowerCase()

  const { data: existentes, error: errBuscar } = await supabase
    .from("empleados")
    .select("*")
    .eq("empresa_id", input.empresaId)
    .eq("nombre_normalizado", nombreNorm)
  if (errBuscar) throw errBuscar

  const existente = (existentes ?? []).find(
    (e) => (e.cargo_id ?? null) === (input.cargoId ?? null)
  )

  let empleado: EmpleadoRow
  if (existente) {
    const updates: Database["public"]["Tables"]["empleados"]["Update"] = {}
    if (input.analisisOcupacionalId && !existente.analisis_ocupacional_id) {
      updates.analisis_ocupacional_id = input.analisisOcupacionalId
    }
    if (input.jefeInmediatoTexto && !existente.jefe_inmediato_texto) {
      updates.jefe_inmediato_texto = input.jefeInmediatoTexto
    }
    if (Object.keys(updates).length) {
      const { data, error } = await supabase
        .from("empleados")
        .update(updates)
        .eq("id", existente.id)
        .select()
        .single()
      if (error) throw error
      empleado = data
    } else {
      empleado = existente
    }
  } else {
    const { data, error } = await supabase
      .from("empleados")
      .insert({
        empresa_id: input.empresaId,
        cargo_id: input.cargoId,
        nombre: input.nombre.trim(),
        analisis_ocupacional_id: input.analisisOcupacionalId ?? null,
        jefe_inmediato_texto: input.jefeInmediatoTexto ?? null,
      })
      .select()
      .single()
    if (error) throw error
    empleado = data
  }

  // Vincular hacia arriba (mi jefe ya existe)
  if (input.jefeInmediatoTexto && !empleado.jefe_vinculado) {
    const jefeNorm = input.jefeInmediatoTexto.trim().toLowerCase()
    const { data: jefe } = await supabase
      .from("empleados")
      .select("id")
      .eq("empresa_id", input.empresaId)
      .eq("nombre_normalizado", jefeNorm)
      .neq("id", empleado.id)
      .maybeSingle()
    if (jefe) {
      const { data: actualizado } = await supabase
        .from("empleados")
        .update({ reporta_a_empleado_id: jefe.id, jefe_vinculado: true })
        .eq("id", empleado.id)
        .select()
        .single()
      if (actualizado) empleado = actualizado
    }
  }

  // Vincular hacia abajo (alguien ya registrado me tenía como jefe pendiente)
  const { data: pendientes } = await supabase
    .from("empleados")
    .select("id, jefe_inmediato_texto")
    .eq("empresa_id", input.empresaId)
    .eq("jefe_vinculado", false)
    .not("jefe_inmediato_texto", "is", null)
  for (const p of pendientes ?? []) {
    if ((p.jefe_inmediato_texto ?? "").trim().toLowerCase() === nombreNorm) {
      await supabase
        .from("empleados")
        .update({ reporta_a_empleado_id: empleado.id, jefe_vinculado: true })
        .eq("id", p.id)
    }
  }

  return empleado
}

export function useVincularJefe() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async ({
      empleadoId,
      jefeId,
    }: {
      empleadoId: string
      jefeId: string | null
    }) => {
      // `jefe_vinculado: true` siempre — este panel solo se usa para
      // RESOLVER un caso pendiente, sea vinculando a un jefe real o
      // marcando "No aplica" (sin jefe dentro de la empresa). Antes acá
      // decía `jefe_vinculado: jefeId !== null`, así que "No aplica"
      // (jefeId = null) dejaba jefe_vinculado en false — el mismo campo
      // que el panel usa para decidir qué sigue "pendiente" — y la fila
      // nunca desaparecía aunque el botón sí guardara el cambio.
      const { error } = await supabase
        .from("empleados")
        .update({
          reporta_a_empleado_id: jefeId,
          jefe_vinculado: true,
        })
        .eq("id", empleadoId)
      if (error) throw error
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["empleados"] })
    },
  })
}

/** Cargos adicionales activos de un empleado (asignados con autorizacion).
 *  Se usa en el flujo de evaluacion para preguntar bajo que cargo se evalua. */
export function useEmpleadoCargosAdicionales(empleadoId: string | null) {
  return useQuery({
    queryKey: ["cargos-adicionales", empleadoId],
    enabled: !!empleadoId,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("empleado_cargos_adicionales")
        .select("*, cargos(id, nombre, departamento)")
        .eq("empleado_id", empleadoId as string)
        .eq("activo", true)
        .order("created_at")
      if (error) throw error
      return data
    },
  })
}
