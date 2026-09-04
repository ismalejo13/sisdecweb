import { useState } from "react"
import { useForm } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import { z } from "zod"
import { toast } from "sonner"
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form"
import { useCrearEmpresa } from "./api"

const schema = z.object({
  nombre: z.string().min(2, "Ingresa el nombre de la empresa."),
  ruc: z.string().optional(),
  ciudad: z.string().optional(),
  sector: z.string().optional(),
  responsable: z.string().min(2, "Ingresa quién es el responsable."),
  cargo_responsable: z.string().optional(),
  email_contacto: z.string().email("Correo inválido.").optional().or(z.literal("")),
  peso_funciones: z.number().min(0, "Mínimo 0%").max(100, "Máximo 100%"),
  peso_comportamientos: z.number().min(0, "Mínimo 0%").max(100, "Máximo 100%"),
  peso_indicadores: z.number().min(0, "Mínimo 0%").max(100, "Máximo 100%"),
}).superRefine((data, ctx) => {
  if (Math.round((data.peso_funciones + data.peso_comportamientos + data.peso_indicadores) * 100) / 100 !== 100) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      message: "Los pesos deben sumar exactamente 100%",
      path: ["peso_indicadores"],
    })
  }
})

type FormValues = z.infer<typeof schema>

export function NuevaEmpresaDialog({
  open,
  onOpenChange,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  const crear = useCrearEmpresa()
  const form = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: {
      nombre: "",
      ruc: "",
      ciudad: "",
      sector: "",
      responsable: "",
      cargo_responsable: "",
      email_contacto: "",
      peso_funciones: 33.33,
      peso_comportamientos: 33.33,
      peso_indicadores: 33.34,
    },
  })

  async function onSubmit(values: FormValues) {
    try {
      await crear.mutateAsync({
        nombre: values.nombre,
        ruc: values.ruc || null,
        ciudad: values.ciudad || null,
        sector: values.sector || null,
        responsable: values.responsable,
        cargo_responsable: values.cargo_responsable || null,
        email_contacto: values.email_contacto || null,
        peso_funciones: values.peso_funciones,
        peso_comportamientos: values.peso_comportamientos,
        peso_indicadores: values.peso_indicadores,
      })
      toast.success("Empresa creada")
      form.reset()
      onOpenChange(false)
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Error al crear la empresa")
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Nueva empresa</DialogTitle>
          <DialogDescription>
            Se genera automáticamente un link único de acceso al proceso.
          </DialogDescription>
        </DialogHeader>
        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
            <div className="grid grid-cols-2 gap-3">
              <FormField
                control={form.control}
                name="nombre"
                render={({ field }) => (
                  <FormItem className="col-span-2">
                    <FormLabel>Nombre *</FormLabel>
                    <FormControl>
                      <Input placeholder="Ej: Maderas del Valle S.A." {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="ruc"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>RUC</FormLabel>
                    <FormControl>
                      <Input {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="ciudad"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Ciudad</FormLabel>
                    <FormControl>
                      <Input {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="sector"
                render={({ field }) => (
                  <FormItem className="col-span-2">
                    <FormLabel>Sector</FormLabel>
                    <FormControl>
                      <Input placeholder="Ej: Manufactura" {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="responsable"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Responsable *</FormLabel>
                    <FormControl>
                      <Input {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="cargo_responsable"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Cargo del responsable</FormLabel>
                    <FormControl>
                      <Input {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="email_contacto"
                render={({ field }) => (
                  <FormItem className="col-span-2">
                    <FormLabel>Correo de contacto</FormLabel>
                    <FormControl>
                      <Input type="email" {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <div className="col-span-2 mt-2">
                <FormLabel className="font-semibold text-foreground">Matriz de Relación (Pesos %)</FormLabel>
                <DialogDescription className="mb-3 text-xs">
                  Asigna el peso porcentual de cada categoría para la calificación final (deben sumar 100).
                </DialogDescription>
                <div className="grid grid-cols-3 gap-3">
                  <FormField
                    control={form.control}
                    name="peso_funciones"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel className="text-xs">Funciones</FormLabel>
                        <FormControl>
                          <Input
                            type="number"
                            step="0.01"
                            {...field}
                            onChange={(e) => field.onChange(e.target.value === "" ? 0 : Number(e.target.value))}
                          />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  <FormField
                    control={form.control}
                    name="peso_comportamientos"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel className="text-xs">Comportamientos</FormLabel>
                        <FormControl>
                          <Input
                            type="number"
                            step="0.01"
                            {...field}
                            onChange={(e) => field.onChange(e.target.value === "" ? 0 : Number(e.target.value))}
                          />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  <FormField
                    control={form.control}
                    name="peso_indicadores"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel className="text-xs">Indicadores</FormLabel>
                        <FormControl>
                          <Input
                            type="number"
                            step="0.01"
                            {...field}
                            onChange={(e) => field.onChange(e.target.value === "" ? 0 : Number(e.target.value))}
                          />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                </div>
              </div>
            </div>
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => onOpenChange(false)}
              >
                Cancelar
              </Button>
              <Button type="submit" disabled={form.formState.isSubmitting}>
                {form.formState.isSubmitting ? "Creando…" : "Crear empresa"}
              </Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  )
}

// Estado local del diálogo abierto/cerrado, reutilizable desde
// dashboard-page.tsx sin repetir el useState ahí.
export function useNuevaEmpresaDialog() {
  const [open, setOpen] = useState(false)
  return { open, setOpen }
}
