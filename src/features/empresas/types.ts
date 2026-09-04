export type EmpresaConEstadisticas = {
  id: string
  nombre: string
  ruc: string | null
  ciudad: string | null
  sector: string | null
  responsable: string | null
  cargo_responsable: string | null
  email_contacto: string | null
  token_acceso: string
  created_at: string
  eliminada_en: string | null
  peso_funciones: number
  peso_comportamientos: number
  peso_indicadores: number
  totalEmpleadosEvaluados: number
  promedioEmpresa: number | null
  aprobados: number
  reprobados: number
}
