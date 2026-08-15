// Herramientas que el asistente de IA puede "usar" — cada una mapea 1:1
// a una mutación que YA existe y ya está probada (useCrearEmpresa,
// useEditarEmpresa, useEliminarEmpresa, useVincularJefe). El asistente
// nunca toca Supabase directo: solo PROPONE una llamada a herramienta:
// el navegador la muestra como tarjeta de confirmación y, recién si el
// humano confirma, se ejecuta la mutación real — con la misma sesión
// autenticada de admin y las mismas políticas RLS de siempre. No hay
// ninguna ruta nueva de escritura a la base, solo una forma nueva de
// llegar a las que ya existían.
//
// Formato "function calling" estilo OpenAI (el que habla Groq) — cada
// herramienta es `{ type: "function", function: { name, description,
// parameters } }`, no el `{ name, input_schema }` de Anthropic.
//
// `eliminar_empresa` es la excepción a propósito: en vez de borrar
// directo, abre el diálogo real de "Eliminar empresa" (el que exige
// escribir el nombre para confirmar) — la IA puede proponerlo, pero no
// puede saltarse esa fricción.

export const HERRAMIENTAS = [
  {
    type: "function",
    function: {
      name: "buscar_empleados_empresa",
      description:
        "Devuelve la lista de empleados de UNA empresa cualquiera de las registradas, no solo la que está seleccionada ahora en pantalla. Úsala siempre que te pregunten por empleados, ranking o promedios de una empresa que NO aparece en la sección \"Empleados de la empresa seleccionada\" de tu contexto — no asumas que no tienes acceso, primero buscá con esta herramienta. Es de solo lectura: no cambia nada, se ejecuta sola y la conversación sigue sin pedirle confirmación al admin.",
      parameters: {
        type: "object",
        properties: {
          empresa_id: { type: "string", description: "Id de la empresa (de la lista de empresas del contexto)." },
        },
        required: ["empresa_id"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "crear_empresa",
      description:
        "Crea una empresa cliente nueva en SISDEC. Se le genera automáticamente un link único de acceso al proceso (token_acceso) — no hay que pedirlo ni inventarlo.",
      parameters: {
        type: "object",
        properties: {
          nombre: { type: "string", description: "Nombre de la empresa (obligatorio)." },
          ruc: { type: "string", description: "RUC, si lo dieron." },
          ciudad: { type: "string" },
          sector: { type: "string", description: 'Ej: "Manufactura", "Retail".' },
          responsable: { type: "string", description: "Persona de contacto en la empresa (obligatorio)." },
          cargo_responsable: { type: "string" },
          email_contacto: { type: "string" },
        },
        required: ["nombre", "responsable"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "editar_empresa",
      description:
        "Edita los datos de una empresa que ya existe. El link de acceso (token_acceso) nunca cambia acá — ya está compartido con empleados y evaluadores. Solo se mandan los campos que cambian; el resto se completa con lo que ya tiene.",
      parameters: {
        type: "object",
        properties: {
          empresa_id: { type: "string", description: "Id de la empresa a editar (de la lista de empresas del contexto)." },
          nombre: { type: "string" },
          ruc: { type: "string" },
          ciudad: { type: "string" },
          sector: { type: "string" },
          responsable: { type: "string" },
          cargo_responsable: { type: "string" },
          email_contacto: { type: "string" },
        },
        required: ["empresa_id"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "eliminar_empresa",
      description:
        "Prepara la eliminación de una empresa. Es un borrado suave: la empresa desaparece del panel y sus links dejan de funcionar, pero sus datos (empleados, evaluaciones, informes) se conservan en la base. Igual es una acción seria — esta herramienta no la ejecuta directo, abre el diálogo real de confirmación donde el humano tiene que escribir el nombre de la empresa a mano.",
      parameters: {
        type: "object",
        properties: {
          empresa_id: { type: "string", description: "Id de la empresa a eliminar." },
        },
        required: ["empresa_id"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "vincular_jefe",
      description:
        "Vincula a un empleado con su jefe real dentro del organigrama de la empresa, o lo marca explícitamente sin jefe (jefe_id null, cuando no aplica). Los ids salen de la lista de empleados del contexto — nunca inventar uno.",
      parameters: {
        type: "object",
        properties: {
          empleado_id: { type: "string", description: "Id del empleado cuyo jefe se está resolviendo." },
          jefe_id: {
            type: ["string", "null"],
            description: "Id del empleado que es su jefe real, o null si no aplica (no tiene jefe dentro de esta empresa).",
          },
        },
        required: ["empleado_id", "jefe_id"],
      },
    },
  },
] as const

export type NombreHerramienta = (typeof HERRAMIENTAS)[number]["function"]["name"]

/** Herramientas que se ejecutan solas apenas la IA las pide, sin
 * mostrarle al admin la tarjeta de "Confirmar / Cancelar" — son de
 * solo lectura, no cambian nada, así que frenarlo a confirmar una
 * simple consulta sería solo fricción de más. Todo lo que no está acá
 * (crear/editar/eliminar empresa, vincular jefe) sigue pidiendo
 * confirmación siempre. */
export const HERRAMIENTAS_SOLO_LECTURA = new Set<NombreHerramienta>(["buscar_empleados_empresa"])

export type EntradaBuscarEmpleadosEmpresa = { empresa_id: string }

export type EntradaCrearEmpresa = {
  nombre: string
  ruc?: string
  ciudad?: string
  sector?: string
  responsable: string
  cargo_responsable?: string
  email_contacto?: string
}
export type EntradaEditarEmpresa = EntradaCrearEmpresa extends infer T
  ? { empresa_id: string } & Partial<T>
  : never
export type EntradaEliminarEmpresa = { empresa_id: string }
export type EntradaVincularJefe = { empleado_id: string; jefe_id: string | null }
