import { Link } from "react-router-dom"
import { Button } from "@/components/ui/button"

export function NotFoundPage() {
  return (
    <div className="flex min-h-svh flex-col items-center justify-center gap-3 bg-background p-6 text-center">
      <div className="text-4xl">🧭</div>
      <h1 className="font-heading text-2xl text-foreground">
        Página no encontrada
      </h1>
      <p className="max-w-sm text-sm text-muted-foreground">
        El enlace no corresponde a ninguna sección de SISDEC.
      </p>
      <Button render={<Link to="/admin" />} nativeButton={false}>
        Ir al panel
      </Button>
    </div>
  )
}
