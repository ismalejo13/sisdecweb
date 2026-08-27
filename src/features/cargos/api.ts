import { useQuery } from "@tanstack/react-query"
import { supabase } from "@/lib/supabase"
import cargosSeed from "@/data/cargos-seed.json"

export function useCargosDeEmpresa(empresaId: string | null) {
  return useQuery({
    queryKey: ["cargos", "de-empresa", empresaId],
    enabled: !!empresaId,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("cargos")
        .select("*")
        .or(`es_global.eq.true,empresa_id.eq.${empresaId}`)
        .order("nombre")
      if (error) throw error
      return data
    },
  })
}

/**
 * Funciones de un cargo: primero intenta la BD (funciones reales,
 * incluye las que un admin haya editado); si el cargo es uno de los 5
 * globales y todavía no tiene funciones cargadas en BD, usa
 * cargos-seed.json como respaldo — SOLO para mostrarlas, sin crear
 * ninguna copia de cargo ni escribir nada. Esto es lo que reemplaza el
 * patrón viejo de autoevaluacion.html, que ante ese mismo caso copiaba
 * el cargo global a uno propio de la empresa (la causa de la
 * bifurcación de cargo/identidad que encontramos en producción).
 */
export function useFuncionesDeCargo(cargoId: string | null, cargoKey?: string | null) {
  return useQuery({
    queryKey: ["funciones", "de-cargo", cargoId],
    enabled: !!cargoId,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("funciones")
        .select("*")
        .eq("cargo_id", cargoId as string)
        .order("numero")
      if (error) throw error
      if (data.length) return data.map((f) => f.descripcion)

      const seed = cargoKey
        ? cargosSeed.cargos.find((c) => c.cargo_key === cargoKey)
        : undefined
      return seed?.funciones ?? []
    },
  })
}

/** Como useFuncionesDeCargo pero devuelve los objetos completos
 * (id, numero, descripcion) para poder editarlos/eliminarlos. */
export function useFuncionesCompletasDeCargo(cargoId: string | null) {
  return useQuery({
    queryKey: ["funciones", "completas", cargoId],
    enabled: !!cargoId,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("funciones")
        .select("id, numero, descripcion")
        .eq("cargo_id", cargoId as string)
        .order("numero")
      if (error) throw error
      return data
    },
  })
}
