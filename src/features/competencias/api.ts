import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { supabase } from "@/lib/supabase"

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

export function useGuardarCompetencia(empresaId: string | null) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (input: { id?: string; nombre: string; descripcion: string; orden: number }) => {
      if (input.id) {
        const { error } = await supabase
          .from("competencias")
          .update({ nombre: input.nombre, descripcion: input.descripcion })
          .eq("id", input.id)
        if (error) throw error
      } else {
        const { error } = await supabase.from("competencias").insert({
          empresa_id: empresaId as string,
          nombre: input.nombre,
          descripcion: input.descripcion,
          orden: input.orden,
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
