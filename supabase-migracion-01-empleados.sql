-- =====================================================================
-- SISDEC - MIGRACION 01: Identidad real de empleado + estado de proceso
-- =====================================================================
-- Qué hace:
--   1. Crea la tabla `empleados` (una fila estable por persona, en vez
--      de cruzar todo por nombre_empleado + cargo_id como hasta ahora).
--   2. Agrega una columna `empleado_id` (nullable) a las tablas que hoy
--      identifican al empleado solo por texto: analisis_ocupacional,
--      evaluaciones, calificacion_funciones, evaluacion_comportamientos.
--   3. Rellena `empleados` y esos `empleado_id` a partir de los datos
--      que ya existen (backfill).
--   4. Intenta resolver la jerarquía (reporta_a_empleado_id) cruzando
--      analisis_ocupacional.jefe_inmediato contra los nombres ya
--      registrados. Lo que no calce queda marcado (jefe_vinculado=false)
--      para vincularlo a mano después desde el panel admin.
--   5. Crea la vista v_estado_proceso (reemplaza la inferencia ad-hoc
--      que hoy repite cada página HTML por su cuenta).
--
-- Qué NO hace (a propósito):
--   - No borra ni modifica ninguna columna existente.
--   - No toca las políticas RLS ni el login del admin. Eso se hace en
--     una migración aparte (02), en paralelo con el andamiaje de React
--     de la Fase 1, para no romper las 9 páginas HTML que hoy están en
--     producción mientras se construye su reemplazo.
--   - Es aditiva e idempotente: se puede correr más de una vez sin
--     duplicar datos ni fallar si ya se corrió antes.
--
-- Cómo correrla:
--   Recomendado: en un branch/proyecto de preview de Supabase primero,
--   no directo en producción. Luego repetir en producción cuando esté
--   verificada. Ver la sección de verificación al final de este archivo.
-- =====================================================================

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------------
-- 1. TABLA EMPLEADOS
-- ---------------------------------------------------------------------

create table if not exists public.empleados (
  id                       uuid        primary key default gen_random_uuid(),
  empresa_id               uuid        not null references public.empresas(id) on delete cascade,
  cargo_id                 uuid        references public.cargos(id) on delete set null,
  nombre                   text        not null,
  nombre_normalizado       text        generated always as (lower(trim(nombre))) stored,
  reporta_a_empleado_id    uuid        references public.empleados(id) on delete set null,
  jefe_inmediato_texto     text,
  jefe_vinculado           boolean     not null default false,
  analisis_ocupacional_id  uuid        references public.analisis_ocupacional(id) on delete set null,
  created_at               timestamptz not null default now(),
  constraint empleados_no_auto_referencia
    check (reporta_a_empleado_id is null or reporta_a_empleado_id <> id)
);

comment on table public.empleados is
  'Identidad estable por persona. Reemplaza el cruce por nombre_empleado+cargo_id usado hasta la migracion 01.';
comment on column public.empleados.jefe_vinculado is
  'true si reporta_a_empleado_id se resolvio automaticamente con confianza (nombre exacto). false = revisar a mano.';

-- Unicidad por empresa+nombre+cargo. Se separan los índices con/sin
-- cargo_id porque en un índice único normal, NULL nunca es igual a NULL
-- (dos empleados sin cargo con el mismo nombre no chocarían solos).
create unique index if not exists idx_empleados_unicidad_con_cargo
  on public.empleados (empresa_id, nombre_normalizado, cargo_id)
  where cargo_id is not null;
create unique index if not exists idx_empleados_unicidad_sin_cargo
  on public.empleados (empresa_id, nombre_normalizado)
  where cargo_id is null;

create index if not exists idx_empleados_empresa     on public.empleados (empresa_id);
create index if not exists idx_empleados_reporta_a    on public.empleados (reporta_a_empleado_id);
create index if not exists idx_empleados_cargo        on public.empleados (cargo_id);

-- RLS: se activa ya (tabla nueva, nada la usa todavía, así que no rompe
-- nada dejarla sin políticas). Las políticas de acceso (vía RPCs con
-- token) se agregan en la migración 02 / Fase 1-2, cuando se sepa la
-- forma exacta en que la app en React va a leer/escribir esta tabla.
alter table public.empleados enable row level security;

-- ---------------------------------------------------------------------
-- 2. COLUMNA empleado_id EN TABLAS EXISTENTES (nullable, aditiva)
-- ---------------------------------------------------------------------

alter table public.analisis_ocupacional
  add column if not exists empleado_id uuid references public.empleados(id) on delete set null;
alter table public.evaluaciones
  add column if not exists empleado_id uuid references public.empleados(id) on delete set null;
alter table public.calificacion_funciones
  add column if not exists empleado_id uuid references public.empleados(id) on delete set null;
alter table public.evaluacion_comportamientos
  add column if not exists empleado_id uuid references public.empleados(id) on delete set null;

create index if not exists idx_ao_empleado                    on public.analisis_ocupacional (empleado_id);
create index if not exists idx_evaluaciones_empleado          on public.evaluaciones (empleado_id);
create index if not exists idx_calificacion_funciones_empleado on public.calificacion_funciones (empleado_id);
create index if not exists idx_eval_comportamientos_empleado  on public.evaluacion_comportamientos (empleado_id);

-- ---------------------------------------------------------------------
-- 3. BACKFILL: crear empleados a partir de los datos existentes
-- ---------------------------------------------------------------------
-- Nota: si el mismo nombre quedó con cargo_id distinto en distintas
-- tablas (posible por la "bifurcación de cargos" ya diagnosticada:
-- autoevaluacion.html a veces copia un cargo global a uno propio de la
-- empresa), este backfill puede crear más de un `empleado` para la
-- misma persona real. Es preferible a fusionarlos mal: después de
-- correr esto, conviene revisar en el admin si hay nombres repetidos
-- con cargo_id distinto para la misma empresa y decidir si el cargo
-- hay que unificarlo (tema aparte, de catálogo de cargos).

insert into public.empleados (empresa_id, cargo_id, nombre)
select base.empresa_id, base.cargo_id, base.nombre
from (
  select empresa_id, cargo_id, trim(nombre_empleado) as nombre
  from public.analisis_ocupacional
  where nombre_empleado is not null and trim(nombre_empleado) <> '' and empresa_id is not null
  union
  select empresa_id, cargo_id, trim(nombre_empleado) as nombre
  from public.evaluaciones
  where nombre_empleado is not null and trim(nombre_empleado) <> '' and empresa_id is not null
  union
  select empresa_id, cargo_id, trim(empleado_nombre) as nombre
  from public.calificacion_funciones
  where empleado_nombre is not null and trim(empleado_nombre) <> '' and empresa_id is not null
  union
  select empresa_id, null::uuid as cargo_id, trim(empleado_nombre) as nombre
  from public.evaluacion_comportamientos
  where empleado_nombre is not null and trim(empleado_nombre) <> '' and empresa_id is not null
) base
where not exists (
  select 1 from public.empleados e
  where e.empresa_id = base.empresa_id
    and e.nombre_normalizado = lower(trim(base.nombre))
    and (
      (e.cargo_id is not null and e.cargo_id = base.cargo_id) or
      (e.cargo_id is null and base.cargo_id is null)
    )
);

-- Enlazar empleado_id en las 4 tablas de origen (match por nombre+cargo)
update public.analisis_ocupacional ao
set empleado_id = e.id
from public.empleados e
where ao.empleado_id is null
  and ao.empresa_id = e.empresa_id
  and ao.nombre_empleado is not null
  and lower(trim(ao.nombre_empleado)) = e.nombre_normalizado
  and ((ao.cargo_id is not null and ao.cargo_id = e.cargo_id) or (ao.cargo_id is null and e.cargo_id is null));

update public.evaluaciones ev
set empleado_id = e.id
from public.empleados e
where ev.empleado_id is null
  and ev.empresa_id = e.empresa_id
  and ev.nombre_empleado is not null
  and lower(trim(ev.nombre_empleado)) = e.nombre_normalizado
  and ((ev.cargo_id is not null and ev.cargo_id = e.cargo_id) or (ev.cargo_id is null and e.cargo_id is null));

update public.calificacion_funciones cf
set empleado_id = e.id
from public.empleados e
where cf.empleado_id is null
  and cf.empresa_id = e.empresa_id
  and cf.empleado_nombre is not null
  and lower(trim(cf.empleado_nombre)) = e.nombre_normalizado
  and ((cf.cargo_id is not null and cf.cargo_id = e.cargo_id) or (cf.cargo_id is null and e.cargo_id is null));

update public.evaluacion_comportamientos ec
set empleado_id = e.id
from public.empleados e
where ec.empleado_id is null
  and ec.empresa_id = e.empresa_id
  and ec.empleado_nombre is not null
  and lower(trim(ec.empleado_nombre)) = e.nombre_normalizado;

-- Completar analisis_ocupacional_id y jefe_inmediato_texto en empleados
-- que se hayan creado a partir de evaluaciones/calificacion_funciones/
-- comportamientos (sin pasar primero por analisis_ocupacional).
update public.empleados e
set analisis_ocupacional_id = ao.id,
    jefe_inmediato_texto    = ao.jefe_inmediato
from public.analisis_ocupacional ao
where e.analisis_ocupacional_id is null
  and ao.empleado_id = e.id;

-- ---------------------------------------------------------------------
-- 4. RESOLVER JERARQUÍA (best-effort; lo no resuelto se marca para
--    vincular a mano desde el panel admin en la Fase 2)
-- ---------------------------------------------------------------------

update public.empleados e
set reporta_a_empleado_id = jefe.id,
    jefe_vinculado         = true
from public.empleados jefe
where e.reporta_a_empleado_id is null
  and e.jefe_inmediato_texto is not null
  and trim(e.jefe_inmediato_texto) <> ''
  and jefe.empresa_id = e.empresa_id
  and jefe.nombre_normalizado = lower(trim(e.jefe_inmediato_texto))
  and jefe.id <> e.id;

-- ---------------------------------------------------------------------
-- 5. VISTA: ESTADO DE PROCESO POR EMPLEADO
-- ---------------------------------------------------------------------
-- Se agrega cada fuente en un subquery agregado antes de unirla, para
-- no inflar los conteos con un join cruzado (evaluaciones x
-- calificacion_funciones x comportamientos) si un empleado tiene varias
-- filas en más de una tabla a la vez.

create or replace view public.v_estado_proceso as
select
  e.id          as empleado_id,
  e.empresa_id,
  e.nombre,
  e.cargo_id,
  (e.analisis_ocupacional_id is not null) as tiene_analisis,
  coalesce(ev.tiene_autoeval, false)        as tiene_autoeval,
  coalesce(ev.tiene_eval_jefe, false)       as tiene_eval_jefe,
  coalesce(ev.num_colaboradores, 0)         as num_eval_colaboradores,
  coalesce(cf.tiene_calif_funciones, false) as tiene_calif_funciones,
  coalesce(ec.tiene_comportamientos, false) as tiene_comportamientos,
  e.jefe_vinculado,
  e.reporta_a_empleado_id
from public.empleados e
left join (
  select
    empleado_id,
    bool_or(tipo = 'auto') as tiene_autoeval,
    bool_or(tipo = 'jefe') as tiene_eval_jefe,
    count(*) filter (where tipo like 'colaborador%') as num_colaboradores
  from public.evaluaciones
  where empleado_id is not null
  group by empleado_id
) ev on ev.empleado_id = e.id
left join (
  select empleado_id, true as tiene_calif_funciones
  from public.calificacion_funciones
  where empleado_id is not null
  group by empleado_id
) cf on cf.empleado_id = e.id
left join (
  select empleado_id, true as tiene_comportamientos
  from public.evaluacion_comportamientos
  where empleado_id is not null
  group by empleado_id
) ec on ec.empleado_id = e.id;

grant select on public.v_estado_proceso to anon, authenticated;

-- =====================================================================
-- VERIFICACIÓN
-- =====================================================================
-- 1) Conteo de empleados creados (compáralo a ojo contra lo que sabes
--    que tiene cada empresa cliente):
--      select em.nombre as empresa, count(*) as num_empleados
--      from public.empleados e join public.empresas em on em.id = e.empresa_id
--      group by em.nombre order by em.nombre;
--
-- 2) Empleados cuyo jefe NO se pudo vincular automáticamente (van a la
--    pantalla de "vincular jefe" que se construye en la Fase 2):
--      select em.nombre as empresa, e.nombre as empleado, e.jefe_inmediato_texto
--      from public.empleados e join public.empresas em on em.id = e.empresa_id
--      where e.jefe_inmediato_texto is not null and trim(e.jefe_inmediato_texto) <> ''
--        and e.jefe_vinculado = false
--      order by empresa, empleado;
--
-- 3) Posibles cargos bifurcados (mismo nombre normalizado, misma
--    empresa, más de un cargo_id -> revisar si es la misma persona):
--      select empresa_id, nombre_normalizado, count(distinct cargo_id) as cargos_distintos
--      from public.empleados
--      group by empresa_id, nombre_normalizado
--      having count(distinct cargo_id) > 1;
--
-- 4) Confirmar que las 9 páginas HTML actuales siguen funcionando: no
--    se tocó ninguna columna ni tabla que ya existiera, solo se
--    agregaron columnas nuevas (empleado_id) que nadie en el HTML
--    actual lee ni escribe todavía.
-- =====================================================================
