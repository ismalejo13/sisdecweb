import { useEffect, useState } from "react"
import { useNavigate } from "react-router-dom"
import { useForm } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import { z } from "zod"
import { Lock } from "lucide-react"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form"
import { Input } from "@/components/ui/input"
import { Logo } from "@/components/shared/logo"
import { useAuth } from "@/features/auth/auth-context"

const schema = z.object({
  email: z.string().email("Ingresa un correo válido."),
  password: z.string().min(1, "Ingresa tu contraseña."),
})

type FormValues = z.infer<typeof schema>

export function LoginPage() {
  const { signIn, status } = useAuth()
  const navigate = useNavigate()
  const [errorGeneral, setErrorGeneral] = useState<string | null>(null)
  const [autenticando, setAutenticando] = useState(false)

  // AuthProvider resuelve `status` de forma asíncrona (hace su propia
  // consulta a admin_usuarios) DESPUÉS de que signIn() ya respondió. Si
  // navegáramos apenas signIn() resuelve, ProtectedRoute podía leer
  // todavía "signed-out" un instante y rebotar de vuelta acá — el bug
  // real era ese: el primer clic "no hacía nada" (rebotaba en silencio)
  // y el segundo sí entraba, porque para entonces `status` ya había
  // alcanzado a actualizarse en segundo plano. Navegar recién cuando
  // `status` llega a un estado terminal evita la carrera del todo.
  useEffect(() => {
    if (status === "signed-in" || status === "not-admin") {
      navigate("/admin", { replace: true })
    }
  }, [status, navigate])

  const form = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: { email: "", password: "" },
  })

  async function onSubmit(values: FormValues) {
    setErrorGeneral(null)
    setAutenticando(true)
    const { error } = await signIn(values.email, values.password)
    if (error) {
      setAutenticando(false)
      setErrorGeneral(
        error === "Invalid login credentials"
          ? "Correo o contraseña incorrectos."
          : error
      )
      return
    }
    // Sin error: se queda "autenticando" hasta que el efecto de arriba
    // navegue — no hace falta apagarlo acá.
  }

  return (
    <div className="flex min-h-svh items-center justify-center bg-background p-5">
      <Card className="w-[min(420px,100%)]">
        <CardHeader className="items-center text-center">
          <Logo className="mb-2 size-16" />
          <span className="mb-1 inline-flex items-center gap-1.5 rounded-full border border-brand-border bg-brand-soft px-3 py-1 text-xs font-bold text-brand-foreground">
            <Lock className="size-3.5" strokeWidth={2} /> Panel Administrador
          </span>
          <CardTitle className="font-heading text-2xl font-normal">
            SISDEC
          </CardTitle>
          <p className="text-sm text-muted-foreground">
            Ingresa con tu cuenta de administrador para continuar
          </p>
        </CardHeader>
        <CardContent>
          <Form {...form}>
            <form
              onSubmit={form.handleSubmit(onSubmit)}
              className="space-y-4 text-left"
            >
              <FormField
                control={form.control}
                name="email"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Correo</FormLabel>
                    <FormControl>
                      <Input
                        type="email"
                        autoComplete="username"
                        placeholder="tu@empresa.com"
                        {...field}
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="password"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Contraseña</FormLabel>
                    <FormControl>
                      <Input
                        type="password"
                        autoComplete="current-password"
                        placeholder="••••••••"
                        {...field}
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              {errorGeneral && (
                <p className="text-sm font-medium text-destructive">
                  {errorGeneral}
                </p>
              )}
              <Button
                type="submit"
                className="w-full"
                disabled={form.formState.isSubmitting || autenticando}
              >
                {form.formState.isSubmitting || autenticando
                  ? "Entrando…"
                  : "Entrar al panel →"}
              </Button>
            </form>
          </Form>
        </CardContent>
      </Card>
    </div>
  )
}
