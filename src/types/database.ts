// Tipos de la base de datos de Supabase, escritos a mano a partir de
// supabase/migraciones/supabase-sisdec.sql +
// supabase/migraciones/supabase-migracion-01-empleados.sql +
// supabase/migraciones/supabase-migracion-02-auth-admin.sql.
//
// Esto es un puente temporal: en cuanto el proyecto esté vinculado con
// el CLI de Supabase, hay que regenerarlo con el comando real y borrar
// este comentario:
//
//   npx supabase gen types typescript --project-id <tu-project-id> > src/types/database.ts
//
// Mientras tanto, si se agrega una columna nueva en SQL, hay que
// reflejarla acá a mano o el tipado del cliente queda desactualizado.
//
// Nota: `Relationships: []` en cada tabla/vista no es decorativo — el
// tipado de @supabase/supabase-js 2.112+ exige esa forma exacta
// (GenericTable/GenericView) o el generic completo colapsa a `never`
// silenciosamente en cada `.from(...)`.

export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type TipoEvaluacion =
  | "auto"
  | "jefe"
  | "colaborador"
  | "colaborador1"
  | "colaborador2"
  | "colaborador3"
  | "colaborador4"
  | "promocion"

export type RolCalificacion = "jefe" | "colaborador" | "auto" | "aprobado"

export interface Database {
  public: {
    Tables: {
      empresas: {
        Row: {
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
          /** Borrado suave: no-null = "eliminada" desde el panel. La fila
           * y todo lo asociado se quedan en la base (por si hace falta
           * recuperarlas) pero desaparecen del dashboard y de los links
           * públicos — ver supabase-migracion-06. */
          eliminada_en: string | null
          peso_funciones: number
          peso_comportamientos: number
          peso_indicadores: number
        }
        Insert: Partial<Database["public"]["Tables"]["empresas"]["Row"]> & {
          nombre: string
          token_acceso: string
        }
        Update: Partial<Database["public"]["Tables"]["empresas"]["Row"]>
        Relationships: []
      }
      cargos: {
        Row: {
          id: string
          empresa_id: string | null
          nombre: string
          departamento: string | null
          es_global: boolean
          cargo_key: string | null
          calificador: string | null
          created_at: string
        }
        Insert: Partial<Database["public"]["Tables"]["cargos"]["Row"]> & {
          nombre: string
        }
        Update: Partial<Database["public"]["Tables"]["cargos"]["Row"]>
        Relationships: []
      }
      funciones: {
        Row: {
          id: string
          cargo_id: string
          numero: number | null
          descripcion: string
        }
        Insert: Partial<Database["public"]["Tables"]["funciones"]["Row"]> & {
          cargo_id: string
          descripcion: string
        }
        Update: Partial<Database["public"]["Tables"]["funciones"]["Row"]>
        Relationships: []
      }
      calificaciones: {
        Row: {
          id: string
          funcion_id: string
          frecuencia: number | null
          consecuencia: number | null
          complejidad: number | null
          total: number | null
          calificador: string | null
          created_at: string
        }
        Insert: Partial<
          Database["public"]["Tables"]["calificaciones"]["Row"]
        > & { funcion_id: string }
        Update: Partial<Database["public"]["Tables"]["calificaciones"]["Row"]>
        Relationships: []
      }
      empleados: {
        Row: {
          id: string
          empresa_id: string
          cargo_id: string | null
          nombre: string
          nombre_normalizado: string
          reporta_a_empleado_id: string | null
          jefe_inmediato_texto: string | null
          jefe_vinculado: boolean
          analisis_ocupacional_id: string | null
          created_at: string
        }
        Insert: Partial<Database["public"]["Tables"]["empleados"]["Row"]> & {
          empresa_id: string
          nombre: string
        }
        Update: Partial<Database["public"]["Tables"]["empleados"]["Row"]>
        Relationships: [
          {
            foreignKeyName: "empleados_cargo_id_fkey"
            columns: ["cargo_id"]
            isOneToOne: false
            referencedRelation: "cargos"
            referencedColumns: ["id"]
          }
        ]
      }
      evaluaciones: {
        Row: {
          id: string
          empresa_id: string | null
          cargo_id: string | null
          empleado_id: string | null
          nombre_empleado: string
          nombre_evaluador: string
          tipo: TipoEvaluacion | null
          fecha: string | null
          promedio: number | null
          promedio_auto: number | null
          nivel_desempeno: string | null
          funciones_priorizadas: Json
          autoevaluacion_id: string | null
          created_at: string
        }
        Insert: Partial<Database["public"]["Tables"]["evaluaciones"]["Row"]> & {
          nombre_empleado: string
          nombre_evaluador: string
        }
        Update: Partial<Database["public"]["Tables"]["evaluaciones"]["Row"]>
        Relationships: []
      }
      evaluacion_detalle: {
        Row: {
          id: string
          evaluacion_id: string
          funcion_id: string | null
          descripcion_funcion: string | null
          calificacion: number | null
          calificacion_auto: number | null
          promedio_funcion: number | null
          incluida: boolean
          created_at: string
        }
        Insert: Partial<
          Database["public"]["Tables"]["evaluacion_detalle"]["Row"]
        > & { evaluacion_id: string }
        Update: Partial<
          Database["public"]["Tables"]["evaluacion_detalle"]["Row"]
        >
        Relationships: []
      }
      analisis_ocupacional: {
        Row: {
          id: string
          empresa_id: string | null
          cargo_id: string | null
          empleado_id: string | null
          nombre_empleado: string | null
          fecha_contrato: string | null
          horario: string | null
          nivel_educacion: string | null
          jefe_inmediato: string | null
          cargo_jefe: string | null
          personas_cargo: string | null
          lugar_trabajo: string | null
          herramientas: string | null
          observaciones: string | null
          created_at: string
        }
        Insert: Partial<
          Database["public"]["Tables"]["analisis_ocupacional"]["Row"]
        >
        Update: Partial<
          Database["public"]["Tables"]["analisis_ocupacional"]["Row"]
        >
        Relationships: []
      }
      planes_mejoramiento: {
        Row: {
          id: string
          evaluacion_id: string
          tipo: "mejora" | "desarrollo"
          analisis: string
          acciones: Json
          created_at: string
          updated_at: string
        }
        Insert: Partial<
          Database["public"]["Tables"]["planes_mejoramiento"]["Row"]
        > & { evaluacion_id: string }
        Update: Partial<
          Database["public"]["Tables"]["planes_mejoramiento"]["Row"]
        >
        Relationships: []
      }
      calificacion_funciones: {
        Row: {
          id: string
          empresa_id: string
          cargo_id: string | null
          empleado_id: string | null
          cargo_nombre: string | null
          empleado_nombre: string
          evaluador_nombre: string
          rol: RolCalificacion
          calificaciones: Json
          created_at: string
        }
        Insert: Partial<
          Database["public"]["Tables"]["calificacion_funciones"]["Row"]
        > & {
          empresa_id: string
          empleado_nombre: string
          evaluador_nombre: string
          rol: RolCalificacion
        }
        Update: Partial<
          Database["public"]["Tables"]["calificacion_funciones"]["Row"]
        >
        Relationships: []
      }
      competencias: {
        Row: {
          id: string
          empresa_id: string
          nombre: string
          descripcion: string | null
          orden: number
          created_at: string
          updated_at: string
          /** null = general (todos los cargos). No-null = solo ese cargo. */
          cargo_id: string | null
          /** null = no filtra por área. No-null = coincide con cargos.departamento. */
          area: string | null
        }
        Insert: Partial<
          Database["public"]["Tables"]["competencias"]["Row"]
        > & { empresa_id: string; nombre: string }
        Update: Partial<Database["public"]["Tables"]["competencias"]["Row"]>
        Relationships: []
      }
      evaluacion_comportamientos: {
        Row: {
          id: string
          empresa_id: string
          empleado_id: string | null
          empleado_nombre: string
          evaluador_nombre: string
          rol: TipoEvaluacion
          promedio: number | null
          created_at: string
        }
        Insert: Partial<
          Database["public"]["Tables"]["evaluacion_comportamientos"]["Row"]
        > & {
          empresa_id: string
          empleado_nombre: string
          evaluador_nombre: string
          rol: TipoEvaluacion
        }
        Update: Partial<
          Database["public"]["Tables"]["evaluacion_comportamientos"]["Row"]
        >
        Relationships: []
      }
      comportamiento_detalle: {
        Row: {
          id: string
          evaluacion_id: string
          competencia_id: string | null
          calificacion: number
          created_at: string
        }
        Insert: Partial<
          Database["public"]["Tables"]["comportamiento_detalle"]["Row"]
        > & { evaluacion_id: string; calificacion: number }
        Update: Partial<
          Database["public"]["Tables"]["comportamiento_detalle"]["Row"]
        >
        Relationships: []
      }
      admin_usuarios: {
        Row: {
          user_id: string
          email: string
          created_at: string
        }
        Insert: Partial<
          Database["public"]["Tables"]["admin_usuarios"]["Row"]
        > & { user_id: string; email: string }
        Update: Partial<Database["public"]["Tables"]["admin_usuarios"]["Row"]>
        Relationships: []
      }
      autorizaciones_promocion: {
        Row: {
          id: string
          empresa_id: string
          empleado_id: string
          cargo_origen_id: string | null
          cargo_destino_id: string
          autorizado_por: string
          notas: string | null
          activa: boolean
          created_at: string
        }
        Insert: Partial<
          Database["public"]["Tables"]["autorizaciones_promocion"]["Row"]
        > & {
          empresa_id: string
          empleado_id: string
          cargo_destino_id: string
          autorizado_por: string
        }
        Update: Partial<Database["public"]["Tables"]["autorizaciones_promocion"]["Row"]>
        Relationships: [
          {
            foreignKeyName: "autorizaciones_promocion_cargo_destino_id_fkey"
            columns: ["cargo_destino_id"]
            isOneToOne: false
            referencedRelation: "cargos"
            referencedColumns: ["id"]
          }
        ]
      }
      empleado_cargos_adicionales: {
        Row: {
          id: string
          empleado_id: string
          empresa_id: string
          cargo_id: string
          autorizado_por: string
          activo: boolean
          notas: string | null
          created_at: string
        }
        Insert: Partial<
          Database["public"]["Tables"]["empleado_cargos_adicionales"]["Row"]
        > & {
          empleado_id: string
          empresa_id: string
          cargo_id: string
          autorizado_por: string
        }
        Update: Partial<Database["public"]["Tables"]["empleado_cargos_adicionales"]["Row"]>
        Relationships: [
          {
            foreignKeyName: "empleado_cargos_adicionales_cargo_id_fkey"
            columns: ["cargo_id"]
            isOneToOne: false
            referencedRelation: "cargos"
            referencedColumns: ["id"]
          }
        ]
      }
      evaluacion_indicadores: {
        Row: {
          id: string
          empresa_id: string
          empleado_id: string | null
          empleado_nombre: string
          evaluador_nombre: string
          promedio: number | null
          created_at: string
        }
        Insert: Partial<
          Database["public"]["Tables"]["evaluacion_indicadores"]["Row"]
        > & {
          empresa_id: string
          empleado_nombre: string
          evaluador_nombre: string
        }
        Update: Partial<
          Database["public"]["Tables"]["evaluacion_indicadores"]["Row"]
        >
        Relationships: []
      }
      indicador_detalle: {
        Row: {
          id: string
          evaluacion_id: string
          indicador_nombre: string
          calificacion: number
          created_at: string
        }
        Insert: Partial<
          Database["public"]["Tables"]["indicador_detalle"]["Row"]
        > & { evaluacion_id: string; indicador_nombre: string; calificacion: number }
        Update: Partial<
          Database["public"]["Tables"]["indicador_detalle"]["Row"]
        >
        Relationships: []
      }
    }
    Views: {
      v_estado_proceso: {
        Row: {
          empleado_id: string
          empresa_id: string
          nombre: string
          cargo_id: string | null
          tiene_analisis: boolean
          tiene_autoeval: boolean
          tiene_eval_jefe: boolean
          num_eval_colaboradores: number
          tiene_calif_funciones: boolean
          tiene_comportamientos: boolean
          jefe_vinculado: boolean
          reporta_a_empleado_id: string | null
        }
        Relationships: []
      }
      v_kpis: {
        Row: {
          total_empresas: number | null
          total_evaluaciones: number | null
          total_cargos_custom: number | null
          total_calificaciones_funciones: number | null
          total_evaluaciones_comportamientos: number | null
          promedio_global: number | null
        }
        Relationships: []
      }
    }
    Functions: {
      get_empresa_by_token: {
        Args: { p_token: string }
        Returns: Database["public"]["Tables"]["empresas"]["Row"][]
      }
      get_cargos_empresa: {
        Args: { p_empresa_id: string }
        Returns: Database["public"]["Tables"]["cargos"]["Row"][]
      }
      get_plan_by_evaluacion: {
        Args: { p_evaluacion_id: string }
        Returns: Database["public"]["Tables"]["planes_mejoramiento"]["Row"][]
      }
      es_admin: {
        Args: Record<string, never>
        Returns: boolean
      }
    }
  }
}
