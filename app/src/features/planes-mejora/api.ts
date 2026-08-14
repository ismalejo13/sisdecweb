import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { supabase } from "@/lib/supabase"

export type AccionPlan = { accion: string; fecha: string; responsable: string }

export function usePlan(evaluacionId: string | null) {
  return useQuery({
    queryKey: ["plan-mejoramiento", evaluacionId],
    enabled: !!evaluacionId,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("planes_mejoramiento")
        .select("*")
        .eq("evaluacion_id", evaluacionId as string)
        .maybeSingle()
      if (error) throw error
      return data
    },
  })
}

export function useGuardarPlan(evaluacionId: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (input: { tipo: "mejora" | "desarrollo"; analisis: string; acciones: AccionPlan[] }) => {
      const { error } = await supabase.from("planes_mejoramiento").upsert(
        {
          evaluacion_id: evaluacionId,
          tipo: input.tipo,
          analisis: input.analisis,
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          acciones: input.acciones as any,
        },
        { onConflict: "evaluacion_id" }
      )
      if (error) throw error
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["plan-mejoramiento", evaluacionId] }),
  })
}
