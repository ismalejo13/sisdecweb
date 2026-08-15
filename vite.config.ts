import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { defineConfig, loadEnv, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

const dirname = path.dirname(fileURLToPath(import.meta.url))

// Solo para `npm run dev`: en producción, Vercel corre `api/*.ts` como
// función serverless por su cuenta — pero el servidor de Vite no sabe
// nada de esa carpeta. Este plugin monta el mismo handler acá,
// cargándolo con `ssrLoadModule` (que le aplica la misma
// transformación TS→JS que ya usa el resto del proyecto) para no
// mantener dos copias del código entre dev y producción.
function apiDevMiddleware(): Plugin {
  return {
    name: 'api-dev-middleware',
    configureServer(server) {
      server.middlewares.use('/api/asistente', async (req, res) => {
        try {
          const mod = await server.ssrLoadModule('/api/asistente.ts')
          await mod.default(req, res)
        } catch (e) {
          res.statusCode = 500
          res.setHeader('Content-Type', 'application/json')
          res.end(JSON.stringify({ error: e instanceof Error ? e.message : String(e) }))
        }
      })
    },
  }
}

// https://vite.dev/config/
export default defineConfig(({ mode }) => {
  // Vite solo expone al cliente las variables VITE_* (vía
  // import.meta.env). El handler del asistente corre en Node (acá en
  // dev, y como función serverless en Vercel) y lee sus variables
  // (GROQ_API_KEY_*, GROQ_MODEL) de `process.env` directo — así que
  // hay que cargarlas a mano desde el .env local para que el
  // middleware de dev las vea. En Vercel esto no hace falta: las
  // variables de entorno del proyecto ya llegan a `process.env` de la
  // función sin pasar por acá.
  //
  // Se copian TODAS las del .env (no una por una) porque la cantidad
  // de GROQ_API_KEY_N no está fija. Ojo con `||=` directo: si el valor
  // fuera undefined, Node igual "escribe" la asignación convirtiéndola
  // al STRING "undefined" (los valores de process.env siempre son
  // string), que después pasa cualquier chequeo `if (!apiKey)` por no
  // estar vacío — por eso el `if (v)` antes de tocar process.env.
  const env = loadEnv(mode, process.cwd(), '')
  for (const [k, v] of Object.entries(env)) {
    if (v) process.env[k] ||= v
  }

  return {
    plugins: [react(), tailwindcss(), apiDevMiddleware()],
    resolve: {
      alias: {
        '@': path.resolve(dirname, './src'),
      },
    },
  }
})
