import {
  createContext,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react"
import type { Session } from "@supabase/supabase-js"
import { supabase } from "@/lib/supabase"

type AuthStatus = "loading" | "signed-out" | "signed-in" | "not-admin"

type AuthContextValue = {
  status: AuthStatus
  session: Session | null
  signIn: (email: string, password: string) => Promise<{ error: string | null }>
  signOut: () => Promise<void>
}

const AuthContext = createContext<AuthContextValue | null>(null)

// Sesión real de Supabase Auth para el panel admin. "Admin" no es solo
// "tiene sesión": además tiene que existir en admin_usuarios (RLS lo
// exige para leer/escribir datos; acá lo confirmamos también en el
// cliente para poder redirigir con un mensaje claro en vez de que
// todas las queries fallen en silencio con "permission denied").
export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null)
  const [status, setStatus] = useState<AuthStatus>("loading")

  useEffect(() => {
    let activo = true

    async function evaluarSesion(nuevaSesion: Session | null) {
      if (!activo) return
      setSession(nuevaSesion)
      if (!nuevaSesion) {
        setStatus("signed-out")
        return
      }
      const { data, error } = await supabase
        .from("admin_usuarios")
        .select("user_id")
        .eq("user_id", nuevaSesion.user.id)
        .maybeSingle()
      if (!activo) return
      setStatus(!error && data ? "signed-in" : "not-admin")
    }

    supabase.auth.getSession().then(({ data }) => evaluarSesion(data.session))

    const { data: subscription } = supabase.auth.onAuthStateChange(
      (_event, nuevaSesion) => {
        evaluarSesion(nuevaSesion)
      }
    )

    return () => {
      activo = false
      subscription.subscription.unsubscribe()
    }
  }, [])

  async function signIn(email: string, password: string) {
    const { error } = await supabase.auth.signInWithPassword({
      email,
      password,
    })
    return { error: error?.message ?? null }
  }

  async function signOut() {
    await supabase.auth.signOut()
  }

  return (
    <AuthContext.Provider value={{ status, session, signIn, signOut }}>
      {children}
    </AuthContext.Provider>
  )
}

export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error("useAuth debe usarse dentro de <AuthProvider>")
  return ctx
}
