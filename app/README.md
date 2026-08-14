# SISDEC — app (React)

Reemplazo en React de las 9 páginas HTML del root del repo. Mientras se
construye módulo por módulo (Fases 2-5 del plan), las páginas HTML
originales siguen siendo las que están en producción — este proyecto
vive aparte y no las toca.

## Stack

- [Vite](https://vite.dev) + React 19 + TypeScript
- [Tailwind CSS v4](https://tailwindcss.com) (vía `@tailwindcss/vite`, sin `tailwind.config.js`)
- [shadcn/ui](https://ui.shadcn.com) sobre [Base UI](https://base-ui.com) (no Radix — los componentes usan la prop `render`, no `asChild`)
- React Router, TanStack Query, react-hook-form + zod
- [Supabase](https://supabase.com) como backend (`@supabase/supabase-js`)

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
  lib/            supabase.ts (cliente único), utils.ts
  types/          database.ts — tipos de la BD (ver comentario del archivo: regenerar con el CLI de Supabase en cuanto el proyecto esté vinculado)
  data/           cargos-seed.json — única fuente de los 5 cargos globales (antes duplicada en el SQL y en autoevaluacion.html)
  hooks/          hooks compartidos (por ahora vacío, se llena en las próximas fases)
  features/       lógica de negocio por dominio (por ahora vacío, se llena en las próximas fases)
```

## Estado

Este es el andamiaje (Fase 1 del plan). Las páginas bajo `src/app/*`
son maquetas — muestran la marca, el layout y el tema, pero la lógica
real (Supabase, formularios, cálculos) se conecta módulo por módulo en
las fases siguientes:

- Fase 2 — Admin (dashboard, login con Supabase Auth, organigrama, vincular jefes)
- Fase 3 — Empleado (formulario de análisis ocupacional, autoevaluación)
- Fase 4 — Evaluador (flujo guiado único: funciones, desempeño, comportamientos)
- Fase 5 — Informe y planes de mejora
- Fase 6 — Deploy (Vercel)

## Deploy (Vercel)

Este repo ya tiene remoto en GitHub (`ismalejo13/sisdecweb`). Pasos para
desplegar (requieren tu cuenta — no se pueden automatizar sin acceso a
ella):

1. `git add -A && git commit -m "..."` y `git push` desde la raíz del
   repo (o dime y lo hago yo, pero prefiero que confirmes antes de un
   push tan grande).
2. En [vercel.com](https://vercel.com), **Add New → Project**, importa
   el repo `ismalejo13/sisdecweb`.
3. **Root Directory**: `app` (el proyecto de Vite vive en el subdirectorio,
   no en la raíz del repo — la raíz todavía tiene las 9 páginas HTML viejas).
4. **Framework Preset**: Vite (debería detectarse solo).
5. **Environment Variables**: agrega `VITE_SUPABASE_URL` y
   `VITE_SUPABASE_ANON_KEY` con los mismos valores de tu `.env` local.
6. Deploy. `vercel.json` ya incluye el rewrite para que las rutas de
   React Router (`/admin`, `/formulario`, etc.) funcionen recargando la
   página directamente, no solo navegando desde `/`.

Cuando el dominio de Vercel esté listo, los links que genera el panel
admin (`moduleUrl` en `src/features/empresas/module-links.ts`) van a
apuntar a ese dominio automáticamente (usan `window.location.origin`).

