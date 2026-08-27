import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query"
import { supabase } from "@/lib/supabase"
import type { Database } from "@/types/database"

type AutorizacionInsert =
  Database["public"]["Tables"]["autorizaciones_promocion"]["Insert"]

/** Todas las autorizaciones de promocion de una empresa. */
export function useAutorizacionesPromocion(empresaId: string | null) {
  return useQuery({
    queryKey: ["autorizaciones-promocion", empresaId],
    enabled: !!empresaId,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("autorizaciones_promocion")
        .select("*")
        .eq("empresa_id", empresaId as string)
        .order("created_at", { ascending: false })
      if (error) throw error
      return data
    },
  })
}

/** Solo la autorizacion activa de un empleado especifico (1 como maximo). */
export function usePromocionActivaDeEmpleado(empleadoId: string | null) {
  return useQuery({
    queryKey: ["promocion-activa", empleadoId],
    enabled: !!empleadoId,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("autorizaciones_promocion")
        .select(`
          *,
          cargo_destino:cargos!autorizaciones_promocion_cargo_destino_id_fkey(nombre)
        `)
        .eq("empleado_id", empleadoId as string)
        .eq("activa", true)
        .limit(1)
        .maybeSingle()
      if (error) throw error
      return data
    },
  })
}

/** Crear una nueva autorizacion de promocion. */
export function useCrearAutorizacionPromocion(empresaId: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (payload: AutorizacionInsert) => {
      const { data, error } = await supabase
        .from("autorizaciones_promocion")
        .insert(payload)
        .select()
        .single()
      if (error) throw error
      return data
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["autorizaciones-promocion", empresaId] })
    },
  })
}

/** Desactivar una autorizacion (marcarla como ya usada o cancelada). */
export function useDesactivarPromocion(empresaId: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase
        .from("autorizaciones_promocion")
        .update({ activa: false })
        .eq("id", id)
      if (error) throw error
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["autorizaciones-promocion", empresaId] })
    },
  })
}
