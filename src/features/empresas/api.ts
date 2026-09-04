import { useQuery, useQueryClient, useMutation } from "@tanstack/react-query"
import { supabase } from "@/lib/supabase"
import { calcularPromedioConsolidado } from "@/lib/scoring"
import type { Database } from "@/types/database"
import type { EmpresaConEstadisticas } from "./types"

type EmpresaRow = Database["public"]["Tables"]["empresas"]["Row"]

function generarToken() {
  return crypto.randomUUID().replace(/-/g, "")
}

/** Lista de empresas + estadísticas agregadas (promedio consolidado por
 * empleado real, usando empleado_id en vez de nombre+cargo como texto). */
export function useEmpresasConEstadisticas() {
  return useQuery({
    queryKey: ["empresas", "con-estadisticas"],
    queryFn: async (): Promise<EmpresaConEstadisticas[]> => {
      const [{ data: empresas, error: errEmp }, { data: evaluaciones, error: errEv }] =
        await Promise.all([
          supabase
            .from("empresas")
            .select("*")
            .is("eliminada_en", null)
            .order("created_at", { ascending: false }),
          supabase
            .from("evaluaciones")
            .select("empresa_id, empleado_id, nombre_empleado, cargo_id, tipo, promedio, promedio_auto"),
        ])
      if (errEmp) throw errEmp
      if (errEv) throw errEv

      // Agrupar evaluaciones por empleado real (empleado_id). Si por
      // algún motivo una fila vieja todavía no tiene empleado_id
      // (no debería pasar tras la migración 01), se agrupa por
      // empresa+nombre+cargo como respaldo, igual que antes.
      const grupos = new Map<string, typeof evaluaciones>()
      for (const ev of evaluaciones ?? []) {
        const key =
          ev.empleado_id ??
          `${ev.empresa_id}::${(ev.nombre_empleado ?? "").trim().toLowerCase()}::${ev.cargo_id ?? ""}`
        if (!grupos.has(key)) grupos.set(key, [])
        grupos.get(key)!.push(ev)
      }

      const statsPorEmpresa = new Map<
        string,
        { proms: number[]; aprobados: number; reprobados: number }
      >()
      for (const grupo of grupos.values()) {
        const empresaId = grupo[0]?.empresa_id
        if (!empresaId) continue
        const consolidado = calcularPromedioConsolidado(grupo)
        if (consolidado === null) continue
        if (!statsPorEmpresa.has(empresaId)) {
          statsPorEmpresa.set(empresaId, { proms: [], aprobados: 0, reprobados: 0 })
        }
        const s = statsPorEmpresa.get(empresaId)!
        s.proms.push(consolidado)
        if (consolidado >= 8) s.aprobados++
        else s.reprobados++
      }

      return (empresas ?? []).map((emp) => {
        const s = statsPorEmpresa.get(emp.id)
        const promedioEmpresa =
          s && s.proms.length
            ? s.proms.reduce((a, b) => a + b, 0) / s.proms.length
            : null
        return {
          ...emp,
          totalEmpleadosEvaluados: s?.proms.length ?? 0,
          promedioEmpresa,
          aprobados: s?.aprobados ?? 0,
          reprobados: s?.reprobados ?? 0,
        }
      })
    },
  })
}

export function useKpis() {
  return useQuery({
    queryKey: ["kpis"],
    queryFn: async () => {
      const { data, error } = await supabase.from("v_kpis").select("*").single()
      if (error) throw error
      return data
    },
  })
}

export type NuevaEmpresaInput = Pick<
  EmpresaRow,
  | "nombre"
  | "ruc"
  | "ciudad"
  | "sector"
  | "responsable"
  | "cargo_responsable"
  | "email_contacto"
  | "peso_funciones"
  | "peso_comportamientos"
  | "peso_indicadores"
>

export function useCrearEmpresa() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (input: NuevaEmpresaInput) => {
      const { data, error } = await supabase
        .from("empresas")
        .insert({ ...input, token_acceso: generarToken() })
        .select()
        .single()
      if (error) throw error
      return data
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["empresas"] })
      queryClient.invalidateQueries({ queryKey: ["kpis"] })
    },
  })
}

/** Edita los datos de una empresa ya existente. No toca `token_acceso`
 * — cambiarlo invalidaría todos los links ya compartidos con
 * empleados/evaluadores. */
export function useEditarEmpresa() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async ({ id, ...input }: NuevaEmpresaInput & { id: string }) => {
      const { data, error } = await supabase
        .from("empresas")
        .update(input)
        .eq("id", id)
        .select()
        .single()
      if (error) throw error
      return data
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["empresas"] })
    },
  })
}

/** "Elimina" una empresa — en realidad un borrado SUAVE (marca
 * `eliminada_en`, no hace un DELETE real). Desaparece del panel y sus
 * links públicos dejan de funcionar (RLS de la migración 06 lo exige),
 * pero los datos (empleados, evaluaciones, informes) se quedan en la
 * base por si hace falta recuperarlos — no hay botón de "restaurar" en
 * el panel todavía, pero queda a un UPDATE de distancia en el SQL
 * Editor: `update empresas set eliminada_en = null where id = '...'`.
 * Por eso el diálogo que la llama igual pide confirmación escribiendo
 * el nombre — sigue siendo una acción seria, solo que ya no es
 * irreversible sin ayuda técnica. */
export function useEliminarEmpresa() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase
        .from("empresas")
        .update({ eliminada_en: new Date().toISOString() })
        .eq("id", id)
      if (error) throw error
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["empresas"] })
      queryClient.invalidateQueries({ queryKey: ["kpis"] })
    },
  })
}
