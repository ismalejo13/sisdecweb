import { useQuery } from "@tanstack/react-query"
import { supabase } from "@/lib/supabase"

export function useEmpleadosDeEmpresaSimple(empresaId: string | null) {
  return useQuery({
    queryKey: ["empleados", "simple", empresaId],
    enabled: !!empresaId,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("empleados")
        .select("id, nombre, cargos(nombre)")
        .eq("empresa_id", empresaId as string)
        .order("nombre")
      if (error) throw error
      return data
    },
  })
}

export function useInformeDeEmpleado(empleadoId: string | null) {
  return useQuery({
    queryKey: ["informe", empleadoId],
    enabled: !!empleadoId,
    queryFn: async () => {
      const [
        { data: empleado, error: errEmp },
        { data: evals, error: errEv },
        { data: comps, error: errComp },
        { data: calFuncs, error: errCF },
        { data: inds, error: errInd },
      ] = await Promise.all([
          supabase
            .from("empleados")
            .select("*, cargos(nombre)")
            .eq("id", empleadoId as string)
            .single(),
          supabase
            .from("evaluaciones")
            .select("*, evaluacion_detalle(*)")
            .eq("empleado_id", empleadoId as string)
            .order("created_at"),
          supabase
            .from("evaluacion_comportamientos")
            .select("*, comportamiento_detalle(*, competencias(nombre))")
            .eq("empleado_id", empleadoId as string)
            .order("created_at"),
          supabase
            .from("calificacion_funciones")
            .select("*")
            .eq("empleado_id", empleadoId as string),
          supabase
            .from("evaluacion_indicadores")
            .select("*, indicador_detalle(*)")
            .eq("empleado_id", empleadoId as string)
            .order("created_at"),
        ])
      if (errEmp) throw errEmp
      if (errEv) throw errEv
      if (errComp) throw errComp
      if (errCF) throw errCF
      if (errInd) throw errInd

      return { 
        empleado, 
        evaluaciones: evals ?? [], 
        comportamientos: comps ?? [], 
        calificacionFunciones: calFuncs ?? [],
        indicadores: inds ?? []
      }
    },
  })
}
