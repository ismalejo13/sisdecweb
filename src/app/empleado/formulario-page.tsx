import { useMemo, useState } from "react"
import { useSearchParams, Link } from "react-router-dom"
import { Lock, CircleCheck, TriangleAlert, X, ArrowRight, Plus } from "lucide-react"
import { useForm, useFieldArray } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import { z } from "zod"
import { useQuery } from "@tanstack/react-query"
import { supabase, setEmpresaToken } from "@/lib/supabase"
import { useCargosDeEmpresa } from "@/features/cargos/api"
import { parsearFunciones } from "@/features/cargos/parse-funciones"
import { registrarAnalisisOcupacional } from "@/features/formulario/submit"
import { PageShell } from "@/components/shared/page-shell"
import { Card, CardContent } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
  FormDescription,
} from "@/components/ui/form"

const NIVELES_EDUCACION = [
  "Primaria",
  "Secundaria",
  "Técnico/Tecnológico",
  "Universitario",
  "Postgrado",
]

// Sentinel para "cargo nuevo" en el Select — tiene que ser distinto de
// "" (que es el estado real de "todavía no elegiste nada" mientras el
// Select muestra el placeholder). Antes los dos usaban "", así que el
// bloque de "cargo nuevo" aparecía apenas se cargaba el formulario, sin
// que la persona hubiera elegido nada todavía.
const CARGO_NUEVO = "__cargo_nuevo__"

const schema = z.object({
  cargoId: z.string().min(1, "Selecciona tu cargo."),
  cargoNombreNuevo: z.string().optional(),
  funcionesNuevas: z
    .array(z.object({ valor: z.string() }))
    .optional(),
  nombreEmpleado: z.string().min(2, "Ingresa tu nombre completo."),
  fechaContrato: z.string().optional(),
  horarioInicio: z.string().optional(),
  horarioFin: z.string().optional(),
  nivelEducacion: z.string().optional(),
  jefeInmediato: z.string().min(2, "Ingresa el nombre de tu jefe inmediato."),
  cargoJefe: z.string().optional(),
  personasCargo: z.array(z.object({ valor: z.string() })).optional(),
  lugarTrabajo: z.string().min(1, "Selecciona dónde trabajás."),
  herramientas: z.string().min(2, "Este campo es obligatorio."),
  observaciones: z.string().min(2, "Este campo es obligatorio."),
})

type FormValues = z.infer<typeof schema>

function useEmpresaPorToken(token: string | null) {
  return useQuery({
    queryKey: ["empresa", "por-token", token],
    enabled: !!token,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("empresas")
        .select("*")
        .eq("token_acceso", token as string)
        .single()
      if (error) throw error
      return data
    },
    retry: false,
  })
}

export function FormularioPage() {
  const [params] = useSearchParams()
  const token = params.get("empresa") || params.get("e")
  setEmpresaToken(token)
  const empresaQuery = useEmpresaPorToken(token)

  if (!token) {
    return (
      <ErrorScreen
        titulo="Link inválido"
        mensaje="Este enlace no tiene un identificador de empresa. Contacta a tu administrador."
      />
    )
  }
  if (empresaQuery.isLoading) {
    return <LoadingScreen />
  }
  if (empresaQuery.isError || !empresaQuery.data) {
    return (
      <ErrorScreen
        titulo="Empresa no encontrada"
        mensaje="El enlace no corresponde a ninguna empresa registrada."
      />
    )
  }

  return <FormularioContenido empresa={empresaQuery.data} />
}

function FormularioContenido({
  empresa,
}: {
  empresa: { id: string; nombre: string; token_acceso: string }
}) {
  const cargosQuery = useCargosDeEmpresa(empresa.id)
  const [enviado, setEnviado] = useState<{
    nombre: string
    cargoNombre: string
    empleadoId: string
    cargoId: string
  } | null>(null)
  const [errorGeneral, setErrorGeneral] = useState<string | null>(null)

  const blockKey = `formulario_enviado_${empresa.token_acceso}`
  const yaBloqueado = typeof window !== "undefined" && localStorage.getItem(blockKey) === "1"

  const form = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: {
      cargoId: "",
      cargoNombreNuevo: "",
      funcionesNuevas: [{ valor: "" }, { valor: "" }],
      nombreEmpleado: "",
      fechaContrato: "",
      horarioInicio: "",
      horarioFin: "",
      nivelEducacion: "",
      jefeInmediato: "",
      cargoJefe: "",
      personasCargo: [{ valor: "" }],
      lugarTrabajo: "",
      herramientas: "",
      observaciones: "",
    },
  })

  const funcionesArray = useFieldArray({
    control: form.control,
    name: "funcionesNuevas",
  })
  const personasCargoArray = useFieldArray({
    control: form.control,
    name: "personasCargo",
  })

  const cargoIdSeleccionado = form.watch("cargoId")
  const esCargoNuevo = cargoIdSeleccionado === CARGO_NUEVO
  const cargoSeleccionado = useMemo(
    () => cargosQuery.data?.find((c) => c.id === cargoIdSeleccionado),
    [cargosQuery.data, cargoIdSeleccionado]
  )

  async function onSubmit(values: FormValues) {
    setErrorGeneral(null)
    try {
      const cargoNombre = esCargoNuevo
        ? (values.cargoNombreNuevo || "").trim()
        : cargoSeleccionado?.nombre || ""
      if (esCargoNuevo && !cargoNombre) {
        form.setError("cargoNombreNuevo", { message: "Ingresa el nombre del cargo." })
        return
      }
      const funcionesNuevas = (values.funcionesNuevas || [])
        .map((f) => f.valor.trim())
        .filter(Boolean)
      if (esCargoNuevo && funcionesNuevas.length < 2) {
        setErrorGeneral("Ingresa al menos 2 funciones para el cargo nuevo.")
        return
      }

      const horario =
        values.horarioInicio && values.horarioFin
          ? `${values.horarioInicio} - ${values.horarioFin}`
          : values.horarioInicio || values.horarioFin || ""
      const personasCargo = (values.personasCargo || [])
        .map((p) => p.valor.trim())
        .filter(Boolean)
        .join("\n")

      const { empleadoId, cargoId } = await registrarAnalisisOcupacional({
        empresaId: empresa.id,
        cargoId: esCargoNuevo ? null : cargoIdSeleccionado,
        cargoNombre,
        funcionesNuevas,
        nombreEmpleado: values.nombreEmpleado,
        fechaContrato: values.fechaContrato || "",
        horario,
        nivelEducacion: values.nivelEducacion || "",
        jefeInmediato: values.jefeInmediato,
        cargoJefe: values.cargoJefe || "",
        personasCargo,
        lugarTrabajo: values.lugarTrabajo,
        herramientas: values.herramientas,
        observaciones: values.observaciones,
      })

      localStorage.setItem(blockKey, "1")
      setEnviado({
        nombre: values.nombreEmpleado,
        cargoNombre,
        empleadoId,
        cargoId,
      })
    } catch (e) {
      setErrorGeneral(e instanceof Error ? e.message : "Error al enviar el formulario.")
    }
  }

  if (yaBloqueado && !enviado) {
    return (
      <PageShell title="SISDEC" subtitle={empresa.nombre} pill="Empleado">
        <Card>
          <CardContent className="flex flex-col items-center gap-2 py-14 text-center">
            <Lock className="size-9 text-muted-foreground" strokeWidth={1.5} />
            <h2 className="font-heading text-xl">Formulario ya enviado</h2>
            <p className="max-w-sm text-sm text-muted-foreground">
              Este formulario ya fue completado desde este dispositivo. Si
              crees que hay un error, contacta a tu administrador.
            </p>
          </CardContent>
        </Card>
      </PageShell>
    )
  }

  if (enviado) {
    const autoLink = `/autoevaluacion?empresa=${encodeURIComponent(empresa.token_acceso)}&empleado=${encodeURIComponent(enviado.empleadoId)}`
    return (
      <PageShell title="SISDEC" subtitle={empresa.nombre} pill="Empleado">
        <Card>
          <CardContent className="flex flex-col items-center gap-3 py-14 text-center">
            <CircleCheck className="size-9 text-success" strokeWidth={1.5} />
            <h2 className="font-heading text-xl">
              ¡Gracias por enviar tu formulario!
            </h2>
            <p className="max-w-md text-sm text-muted-foreground">
              <strong>{enviado.nombre}</strong>, tu información para el cargo
              de <strong>{enviado.cargoNombre}</strong> quedó registrada.
            </p>
            <Button render={<Link to={autoLink} />} nativeButton={false} className="mt-2">
              Iniciar autoevaluación <ArrowRight className="size-4" />
            </Button>
          </CardContent>
        </Card>
      </PageShell>
    )
  }

  return (
    <PageShell
      title="SISDEC"
      subtitle={`Análisis ocupacional · ${empresa.nombre}`}
      pill="Empleado"
    >
      <Form {...form}>
        <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-5">
          <Card>
            <CardContent className="space-y-4 pt-6">
              <div className="grid gap-4 sm:grid-cols-2">
                <FormField
                  control={form.control}
                  name="nombreEmpleado"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Nombre completo *</FormLabel>
                      <FormControl>
                        <Input placeholder="Ej: Ana Torres" {...field} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="cargoId"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Cargo *</FormLabel>
                      <Select
                        value={field.value}
                        onValueChange={(v) => field.onChange(v ?? "")}
                        items={{
                          ...Object.fromEntries(
                            (cargosQuery.data ?? []).map((c) => [c.id, c.nombre])
                          ),
                          [CARGO_NUEVO]: "+ Mi cargo no está en la lista",
                        }}
                      >
                        <FormControl>
                          <SelectTrigger className="w-full">
                            <SelectValue placeholder="Selecciona tu cargo" />
                          </SelectTrigger>
                        </FormControl>
                        <SelectContent>
                          {(cargosQuery.data ?? []).map((c) => (
                            <SelectItem key={c.id} value={c.id}>
                              {c.nombre}
                            </SelectItem>
                          ))}
                          <SelectItem value={CARGO_NUEVO}>+ Mi cargo no está en la lista</SelectItem>
                        </SelectContent>
                      </Select>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </div>

              {esCargoNuevo && (
                <div className="space-y-3 rounded-xl border border-brand-border bg-brand-soft p-4">
                  <FormField
                    control={form.control}
                    name="cargoNombreNuevo"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Nombre del cargo nuevo *</FormLabel>
                        <FormControl>
                          <Input placeholder="Ej: Gerente General" {...field} />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  <div className="space-y-2">
                    <FormLabel>Funciones principales (mínimo 2) *</FormLabel>
                    {funcionesArray.fields.map((f, i) => (
                      <div key={f.id} className="flex gap-2">
                        <Input
                          placeholder={`Función ${i + 1}`}
                          {...form.register(`funcionesNuevas.${i}.valor` as const)}
                          onPaste={(e) => {
                            const text = e.clipboardData.getData("text")
                            if (!text) return
                            const parsed = parsearFunciones(text)
                            if (parsed.length > 1) {
                              e.preventDefault()
                              form.setValue(`funcionesNuevas.${i}.valor`, parsed[0], { shouldValidate: true })
                              const newItems = parsed.slice(1).map((v) => ({ valor: v }))
                              funcionesArray.insert(i + 1, newItems)
                            }
                          }}
                        />
                        {funcionesArray.fields.length > 2 && (
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            onClick={() => funcionesArray.remove(i)}
                          >
                            <X className="size-4" />
                          </Button>
                        )}
                      </div>
                    ))}
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => funcionesArray.append({ valor: "" })}
                    >
                      <Plus className="size-4" /> Agregar función
                    </Button>
                  </div>
                </div>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardContent className="grid gap-4 pt-6 sm:grid-cols-2">
              <FormField
                control={form.control}
                name="fechaContrato"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Fecha de contrato</FormLabel>
                    <FormControl>
                      <Input type="date" {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <div>
                <FormLabel>Horario de trabajo</FormLabel>
                <div className="mt-1.5 grid grid-cols-2 gap-2">
                  <FormField
                    control={form.control}
                    name="horarioInicio"
                    render={({ field }) => (
                      <FormItem>
                        <FormControl>
                          <Input type="time" aria-label="Hora de entrada" {...field} />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  <FormField
                    control={form.control}
                    name="horarioFin"
                    render={({ field }) => (
                      <FormItem>
                        <FormControl>
                          <Input type="time" aria-label="Hora de salida" {...field} />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                </div>
              </div>
              <FormField
                control={form.control}
                name="nivelEducacion"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Nivel de educación</FormLabel>
                    <Select value={field.value} onValueChange={field.onChange}>
                      <FormControl>
                        <SelectTrigger className="w-full">
                          <SelectValue placeholder="Selecciona" />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        {NIVELES_EDUCACION.map((n) => (
                          <SelectItem key={n} value={n}>
                            {n}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="lugarTrabajo"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Lugar de trabajo *</FormLabel>
                    <Select value={field.value} onValueChange={field.onChange}>
                      <FormControl>
                        <SelectTrigger className="w-full">
                          <SelectValue placeholder="Selecciona" />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        <SelectItem value="Campo">Campo</SelectItem>
                        <SelectItem value="Oficina">Oficina</SelectItem>
                      </SelectContent>
                    </Select>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="jefeInmediato"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Jefe inmediato *</FormLabel>
                    <FormControl>
                      <Input placeholder="Nombre completo de tu jefe" {...field} />
                    </FormControl>
                    <FormDescription>
                      Se usa para armar el organigrama — escribe el nombre
                      exactamente como tu jefe lo registró (o lo hará).
                    </FormDescription>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="cargoJefe"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Cargo de tu jefe</FormLabel>
                    <FormControl>
                      <Input {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <div className="sm:col-span-2">
                <div className="mb-1.5 flex items-center justify-between">
                  <FormLabel>Personas a tu cargo (si aplica)</FormLabel>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => personasCargoArray.append({ valor: "" })}
                  >
                    <Plus className="size-4" /> Agregar persona
                  </Button>
                </div>
                <div className="space-y-2">
                  {personasCargoArray.fields.map((p, i) => (
                    <div key={p.id} className="flex gap-2">
                      <Input
                        placeholder="Ej: Juan Pérez - Cajero"
                        {...form.register(`personasCargo.${i}.valor` as const)}
                      />
                      {personasCargoArray.fields.length > 1 && (
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          onClick={() => personasCargoArray.remove(i)}
                        >
                          <X className="size-4" />
                        </Button>
                      )}
                    </div>
                  ))}
                </div>
              </div>
              <FormField
                control={form.control}
                name="herramientas"
                render={({ field }) => (
                  <FormItem className="sm:col-span-2">
                    <FormLabel>Herramientas / equipos que usas *</FormLabel>
                    <FormControl>
                      <Textarea rows={2} {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="observaciones"
                render={({ field }) => (
                  <FormItem className="sm:col-span-2">
                    <FormLabel>Observaciones *</FormLabel>
                    <FormControl>
                      <Textarea rows={3} {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </CardContent>
          </Card>

          {errorGeneral && (
            <p className="text-sm font-medium text-destructive">{errorGeneral}</p>
          )}

          <Button type="submit" disabled={form.formState.isSubmitting} size="lg">
            {form.formState.isSubmitting ? "Enviando…" : "Enviar formulario"}
          </Button>
        </form>
      </Form>
    </PageShell>
  )
}

function LoadingScreen() {
  return (
    <div className="flex min-h-svh items-center justify-center bg-background">
      <div className="size-8 animate-spin rounded-full border-2 border-muted border-t-primary" />
    </div>
  )
}

function ErrorScreen({ titulo, mensaje }: { titulo: string; mensaje: string }) {
  return (
    <div className="flex min-h-svh flex-col items-center justify-center gap-3 bg-background p-6 text-center">
      <TriangleAlert className="size-9 text-warning" strokeWidth={1.5} />
      <h1 className="font-heading text-xl text-foreground">{titulo}</h1>
      <p className="max-w-sm text-sm text-muted-foreground">{mensaje}</p>
    </div>
  )
}
