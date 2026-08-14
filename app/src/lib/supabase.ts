import { createClient } from "@supabase/supabase-js"
import type { Database } from "@/types/database"

const url = import.meta.env.VITE_SUPABASE_URL
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY

if (!url || !anonKey) {
  throw new Error(
    "Faltan VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY. Copia .env.example a .env y complétalo."
  )
}

// Cliente único de Supabase para toda la app (reemplaza la inicialización
// que hasta la Fase 0 se repetía copiada en cada una de las 9 páginas
// HTML). Todo acceso a datos pasa por acá.
export const supabase = createClient<Database>(url, anonKey)
