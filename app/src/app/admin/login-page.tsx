import { useState } from "react"
import { useNavigate } from "react-router-dom"
import { useForm } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import { z } from "zod"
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
  const { signIn } = useAuth()
  const navigate = useNavigate()
  const [errorGeneral, setErrorGeneral] = useState<string | null>(null)

  const form = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: { email: "", password: "" },
  })

  async function onSubmit(values: FormValues) {
    setErrorGeneral(null)
    const { error } = await signIn(values.email, values.password)
    if (error) {
      setErrorGeneral(
        error === "Invalid login credentials"
          ? "Correo o contraseña incorrectos."
          : error
      )
      return
    }
    navigate("/admin", { replace: true })
  }

  return (
    <div className="flex min-h-svh items-center justify-center bg-background p-5">
      <Card className="w-[min(420px,100%)]">
        <CardHeader className="items-center text-center">
          <Logo className="mb-2 size-16" />
          <span className="mb-1 inline-flex items-center gap-1 rounded-full border border-brand-border bg-brand-soft px-3 py-1 text-xs font-bold text-brand-foreground">
            🔐 Panel Administrador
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
                disabled={form.formState.isSubmitting}
              >
                {form.formState.isSubmitting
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
