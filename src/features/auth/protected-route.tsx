import type { ReactNode } from "react"
import { Navigate } from "react-router-dom"
import { Lock } from "lucide-react"
import { useAuth } from "@/features/auth/auth-context"
import { Button } from "@/components/ui/button"

export function ProtectedRoute({ children }: { children: ReactNode }) {
  const { status, signOut } = useAuth()

  if (status === "loading") {
    return (
      <div className="flex min-h-svh items-center justify-center bg-background">
        <div className="size-8 animate-spin rounded-full border-2 border-muted border-t-primary" />
      </div>
    )
  }

  if (status === "signed-out") {
    return <Navigate to="/admin/login" replace />
  }

  if (status === "not-admin") {
    return (
      <div className="flex min-h-svh flex-col items-center justify-center gap-3 bg-background p-6 text-center">
        <Lock className="size-9 text-muted-foreground" strokeWidth={1.5} />
        <h1 className="font-heading text-xl text-foreground">
          Tu cuenta no tiene acceso al panel
        </h1>
        <p className="max-w-sm text-sm text-muted-foreground">
          Iniciaste sesión correctamente, pero tu usuario no está en la
          lista de administradores de SISDEC. Pide que te agreguen desde
          la base de datos.
        </p>
        <Button variant="outline" onClick={() => signOut()}>
          Cerrar sesión
        </Button>
      </div>
    )
  }

  return <>{children}</>
}
