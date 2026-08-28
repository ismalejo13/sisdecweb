import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { supabase } from "@/lib/supabase"

/** Todas las competencias de la empresa, generales + por cargo + por
 * área, sin filtrar — para el panel admin, donde se gestionan todas
 * juntas. Para el flujo del evaluador (que solo debe ver las que le
 * aplican a un empleado puntual) usar useCompetenciasAplicables. */
export function useCompetencias(empresaId: string | null) {
  return useQuery({
    queryKey: ["competencias", empresaId],
    enabled: !!empresaId,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("competencias")
        .select("*")
        .eq("empresa_id", empresaId as string)
        .order("orden", { ascending: true })
      if (error) throw error
      return data
    },
  })
}

/** Competencias que le aplican a un empleado puntual: las generales de
 * la empresa (sin cargo_id ni area) + las de su cargo específico + las
 * de su área (cargos.departamento). Esto es lo que se usa para
 * calificar comportamientos en la evaluación 360 — no todas las
 * competencias de la empresa, solo las relevantes para ese cargo. */
export function useCompetenciasAplicables(
  empresaId: string | null,
  cargoId: string | null,
  area: string | null
) {
  return useQuery({
    queryKey: ["competencias-aplicables", empresaId, cargoId, area],
    enabled: !!empresaId,
    queryFn: async () => {
      const condiciones = ["and(cargo_id.is.null,area.is.null)"]
      if (cargoId) condiciones.push(`cargo_id.eq.${cargoId}`)
      if (area) condiciones.push(`area.eq.${area}`)
      const { data, error } = await supabase
        .from("competencias")
        .select("*")
        .eq("empresa_id", empresaId as string)
        .or(condiciones.join(","))
        .order("orden", { ascending: true })
      if (error) throw error
      return data
    },
  })
}

export type AlcanceCompetencia =
  | { tipo: "general" }
  | { tipo: "cargo"; cargoId: string }
  | { tipo: "area"; area: string }

export function useGuardarCompetencia(empresaId: string | null) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (input: {
      id?: string
      nombre: string
      descripcion: string
      orden: number
      alcance: AlcanceCompetencia
    }) => {
      const scopeFields = {
        cargo_id: input.alcance.tipo === "cargo" ? input.alcance.cargoId : null,
        area: input.alcance.tipo === "area" ? input.alcance.area : null,
      }
      if (input.id) {
        const { error } = await supabase
          .from("competencias")
          .update({ nombre: input.nombre, descripcion: input.descripcion, ...scopeFields })
          .eq("id", input.id)
        if (error) throw error
      } else {
        const { error } = await supabase.from("competencias").insert({
          empresa_id: empresaId as string,
          nombre: input.nombre,
          descripcion: input.descripcion,
          orden: input.orden,
          ...scopeFields,
        })
        if (error) throw error
      }
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["competencias", empresaId] }),
  })
}

export function useEliminarCompetencia(empresaId: string | null) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("competencias").delete().eq("id", id)
      if (error) throw error
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["competencias", empresaId] }),
  })
}

/** Obtiene todas las evaluaciones de comportamiento de una empresa para mostrarlas en el dashboard. */
export function useResultadosComportamientos(empresaId: string | null) {
  return useQuery({
    queryKey: ["resultados-comportamientos", empresaId],
    enabled: !!empresaId,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("evaluacion_comportamientos")
        .select("empleado_id, empleado_nombre, evaluador_nombre, rol, promedio, empleados(cargos(nombre))")
        .eq("empresa_id", empresaId as string)
      if (error) throw error
      return data
    },
  })
}
