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

/**
 * Los formularios públicos (sin sesión de Supabase Auth: formulario,
 * autoevaluación, evaluador, informe) identifican la empresa por el
 * `token_acceso` que viene en la URL (?empresa=<token>). Ese mismo token
 * viaja en este header en cada request desde que se llama esta función,
 * para que las políticas RLS de `anon` puedan limitar las filas a esa
 * empresa en vez del acceso abierto que tenían antes — ver
 * supabase/migraciones/supabase-migracion-04-cerrar-rls-anon.sql.
 *
 * Cada una de esas 4 páginas la llama apenas lee el token de la URL, en
 * el cuerpo del componente (no en un useEffect: los efectos de los hijos
 * — las queries que dependen de este header — pueden correr antes que
 * el de un padre, así que hay que fijarlo durante el render, antes de
 * que se dispare cualquier fetch).
 *
 * El panel admin no la usa: corre autenticado con una sesión real de
 * Supabase Auth, y esas políticas dependen de auth.uid()/es_admin(), no
 * de este header.
 *
 * `supabase-js` no tiene una forma pública de mandar un header dinámico
 * por request en un cliente ya creado (`.rest.headers` existe y es un
 * `Headers` real en runtime, pero está marcado `protected` en sus tipos).
 * Crear un cliente nuevo por cada token sería el camino "oficial", pero
 * obligaría a pasar el cliente por contexto a cada archivo `api.ts` en
 * vez de importar un singleton — mucho más cambio para el mismo
 * resultado. El cast de acá es intencional y acotado a esta función.
 */
type ClienteConHeadersInternos = { rest: { headers: Headers } }

export function setEmpresaToken(token: string | null | undefined) {
  ;(supabase as unknown as ClienteConHeadersInternos).rest.headers.set(
    "x-token-acceso",
    token ?? ""
  )
}
