# SISDEC

Sistema de evaluación de desempeño 360° para empresas cliente. Reescritura
completa en React del sistema original de 9 páginas HTML sueltas — las
páginas viejas ya se eliminaron del repo; esta app es lo único que queda.

## Stack

- [Vite](https://vite.dev) + React 19 + TypeScript
- [Tailwind CSS v4](https://tailwindcss.com) (vía `@tailwindcss/vite`, sin `tailwind.config.js`)
- [shadcn/ui](https://ui.shadcn.com) sobre [Base UI](https://base-ui.com) (no Radix — los componentes usan la prop `render`, no `asChild`)
- React Router, TanStack Query, react-hook-form + zod
- [Supabase](https://supabase.com) como backend (`@supabase/supabase-js`)
- `lucide-react` para iconos (sin emojis en la UI)
- `exceljs` (carga diferida) para exportar reportes a Excel; el PDF usa impresión del navegador con CSS dedicado
- Asistente de IA del panel admin (`api/asistente.ts`, función serverless de Vercel) — habla con [Groq](https://groq.com) vía `fetch` directo a su API compatible con OpenAI (sin SDK aparte)

## Setup

```bash
npm install
cp .env.example .env   # completar con la URL y anon key del proyecto de Supabase
npm run dev
```

- `npm run build` — type-check (`tsc -b`) + build de producción.
- `npm run lint` — oxlint.

## Estructura

```
src/
  app/            páginas por superficie: admin/, empleado/, evaluador/, informe/
  components/ui/  primitivos de shadcn/ui
  components/shared/  componentes propios reutilizados entre módulos (PageShell, Logo, ComingSoon...)
  lib/            supabase.ts (cliente único), scoring.ts (promedio consolidado), export.ts (Excel/PDF), utils.ts
  types/          database.ts — tipos de la BD (regenerar con el CLI de Supabase si cambia el esquema)
  data/           cargos-seed.json — única fuente de los 5 cargos globales
  features/       lógica de negocio por dominio (auth, empresas, empleados, autoevaluacion, evaluador, competencias, informe, planes-mejora)
```

Migraciones de base de datos y el esquema histórico viven en
`supabase/migraciones/` — son SQL, no parte del código de la app:

```
supabase/migraciones/
  supabase-sisdec.sql                     esquema base (schema inicial)
  supabase-migracion-01-empleados.sql     identidad real de empleado + jerarquía
  supabase-migracion-02-auth-admin.sql    login admin (Supabase Auth) + RLS authenticated
  supabase-migracion-03-empleados-anon.sql  acceso público a `empleados`
  supabase-migracion-04-cerrar-rls-anon.sql cierra el RLS abierto de `anon`
```

Se corren en ese orden, una sola vez cada una, desde el SQL Editor de
Supabase. Cada archivo trae en sus comentarios el porqué del cambio —
es la única forma de reconstruir el esquema si hiciera falta (no hay
CLI de Supabase vinculada a este repo).

## Seguridad: acceso público por token

Los formularios sin sesión (formulario, autoevaluación, evaluador,
informe) identifican la empresa por el `token_acceso` de la URL
(`?empresa=<token>`), no por login. `setEmpresaToken()` en
`src/lib/supabase.ts` manda ese token en un header en cada request, y
`supabase/migraciones/supabase-migracion-04-cerrar-rls-anon.sql` lo
exige en las políticas RLS de `anon` para que cada empresa solo pueda
ver/escribir sus propios
datos — reemplaza el `using(true)` abierto a cualquiera que tenían todas
las tablas desde el schema original (necesario mientras existían las 9
páginas HTML viejas; ya no).

## Asistente de IA (panel admin)

Botón flotante en el dashboard admin (`src/features/asistente/`). Responde
preguntas sobre las empresas/empleados que el panel ya tiene cargados en
pantalla (nunca inventa datos que no estén ahí) y puede proponer acciones
— crear/editar/eliminar una empresa, vincular un jefe — pero cada una se
muestra como tarjeta de confirmación antes de ejecutarse. La ejecución
real siempre pasa por las mismas mutaciones que ya usa el resto del panel
(`useCrearEmpresa`, `useEditarEmpresa`, `useVincularJefe`), con la misma
sesión autenticada de siempre; `eliminar_empresa` en particular abre el
diálogo real de borrado (el que exige escribir el nombre a mano) en vez
de saltárselo. El asistente nunca habla con Supabase directo.

Responde siempre en español neutro de Latinoamérica (se le indica
explícitamente en el system prompt, sin modismos regionales).

Ninguna API key puede vivir en el navegador, así que la llamada a la IA
pasa por `api/asistente.ts`, una función serverless de Vercel, que habla
con [Groq](https://console.groq.com) (API compatible con el formato de
OpenAI). Para que funcione:

1. Conseguir una API key en [console.groq.com/keys](https://console.groq.com/keys).
2. Local: agregarla al `.env` como `GROQ_API_KEY_2=gsk_...` (ver
   `.env.example`) — el plugin de `vite.config.ts` la carga para que
   `npm run dev` la vea, sin necesitar `vercel dev`. Se pueden agregar
   varias (`GROQ_API_KEY_3`, `_4`, ...) — el handler rota a la
   siguiente si una da rate-limit; el free tier de Groq tiene límites
   bajos por key.
3. Producción: las mismas variables en **Vercel → tu proyecto →
   Settings → Environment Variables**.

Groq tiene un free tier real (a diferencia de la API de Anthropic/OpenAI,
que cobra desde el primer token) — por eso tiene sentido para este
proyecto, aunque los límites por key son bajos, de ahí la rotación.

## Estado

Todas las fases del rediseño están implementadas y verificadas end-to-end
contra datos reales:

- Admin: dashboard con KPIs, login con Supabase Auth, organigrama (resuelto
  desde `reporta_a_empleado_id`), panel para vincular jefes no resueltos
  automáticamente, gestión de empresas y competencias.
- Empleado: formulario de análisis ocupacional + autoevaluación, ligados a
  una identidad real (`empleados.id`) en vez de cruzar por nombre.
- Evaluador: flujo guiado único (identificación → funciones → desempeño →
  comportamientos), reemplaza los 5 links sueltos del sistema viejo.
- Informe: usa una única función de promedio consolidado (antes había dos
  fórmulas distintas en `index.html` e `informe.html`), con letterhead y
  saltos de página listos para impresión/PDF.
- Export: Excel real con formato (encabezado con estilo, columnas
  dimensionadas) y PDF vía impresión del navegador.

## Deploy (Vercel)

Este repo tiene remoto en GitHub (`ismalejo13/sisdecweb`). Pasos para
desplegar (requieren tu cuenta — no se pueden automatizar sin acceso a
ella):

1. `git add -A && git commit -m "..."` y `git push` desde la raíz del
   repo (o dime y lo hago yo, pero prefiero que confirmes antes de un
   push tan grande, sobre todo porque hay datos reales en producción).
2. En [vercel.com](https://vercel.com), **Add New → Project**, importa
   el repo `ismalejo13/sisdecweb`.
3. **Root Directory**: dejar en blanco / raíz del repo — el proyecto de
   Vite ya vive en la raíz, no en un subdirectorio.
4. **Framework Preset**: Vite (debería detectarse solo).
5. **Environment Variables**: agrega `VITE_SUPABASE_URL` y
   `VITE_SUPABASE_ANON_KEY` con los mismos valores de tu `.env` local.
6. Deploy. `vercel.json` ya incluye el rewrite para que las rutas de
   React Router (`/admin`, `/formulario`, etc.) funcionen recargando la
   página directamente, no solo navegando desde `/`.

Cuando el dominio de Vercel esté listo, los links que genera el panel
admin (`moduleUrl` en `src/features/empresas/module-links.ts`) van a
apuntar a ese dominio automáticamente (usan `window.location.origin`).
