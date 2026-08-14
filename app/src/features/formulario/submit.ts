import { supabase } from "@/lib/supabase"
import { buscarOCrearEmpleado } from "@/features/empleados/api"

export type FormularioInput = {
  empresaId: string
  cargoId: string | null // null = cargo nuevo, se crea con `cargoNombre` + `funcionesNuevas`
  cargoNombre: string
  funcionesNuevas: string[] // solo si cargoId es null
  nombreEmpleado: string
  fechaContrato: string
  horario: string
  nivelEducacion: string
  jefeInmediato: string
  cargoJefe: string
  personasCargo: string
  lugarTrabajo: string
  herramientas: string
  observaciones: string
}

export async function registrarAnalisisOcupacional(input: FormularioInput) {
  let cargoId = input.cargoId

  if (!cargoId) {
    const { data: cargoNuevo, error: errCargo } = await supabase
      .from("cargos")
      .insert({
        empresa_id: input.empresaId,
        nombre: input.cargoNombre,
        departamento: null,
        calificador: null,
        es_global: false,
        cargo_key: null,
      })
      .select()
      .single()
    if (errCargo) throw errCargo
    cargoId = cargoNuevo.id

    const filas = input.funcionesNuevas.map((descripcion, i) => ({
      cargo_id: cargoNuevo.id,
      numero: i + 1,
      descripcion,
    }))
    const { error: errFunciones } = await supabase.from("funciones").insert(filas)
    if (errFunciones) throw errFunciones
  }

  const { data: analisis, error: errAO } = await supabase
    .from("analisis_ocupacional")
    .insert({
      empresa_id: input.empresaId,
      cargo_id: cargoId,
      nombre_empleado: input.nombreEmpleado,
      fecha_contrato: input.fechaContrato || null,
      horario: input.horario || null,
      nivel_educacion: input.nivelEducacion || null,
      jefe_inmediato: input.jefeInmediato || null,
      cargo_jefe: input.cargoJefe || null,
      personas_cargo: input.personasCargo || null,
      lugar_trabajo: input.lugarTrabajo || null,
      herramientas: input.herramientas || null,
      observaciones: input.observaciones || null,
    })
    .select()
    .single()
  if (errAO) throw errAO

  const empleado = await buscarOCrearEmpleado({
    empresaId: input.empresaId,
    cargoId,
    nombre: input.nombreEmpleado,
    analisisOcupacionalId: analisis.id,
    jefeInmediatoTexto: input.jefeInmediato || null,
  })

  // Enlazar el empleado en su propia fila de analisis_ocupacional
  await supabase
    .from("analisis_ocupacional")
    .update({ empleado_id: empleado.id })
    .eq("id", analisis.id)

  return { empleadoId: empleado.id, cargoId }
}
