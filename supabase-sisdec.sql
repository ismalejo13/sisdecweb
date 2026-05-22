-- SISDEC - migracion Supabase
-- Ejecutar en el SQL Editor del proyecto uofkafuhgrhfbgyufyky.

create extension if not exists pgcrypto;

-- Evaluaciones de desempeño/autoevaluacion.
alter table public.evaluaciones
  add column if not exists tipo text,
  add column if not exists promedio numeric,
  add column if not exists promedio_auto numeric,
  add column if not exists funciones_priorizadas jsonb,
  add column if not exists autoevaluacion_id uuid references public.evaluaciones(id) on delete set null;

alter table public.evaluacion_detalle
  add column if not exists calificacion_auto numeric,
  add column if not exists promedio_funcion numeric,
  add column if not exists incluida boolean default true;

-- Normalizacion de datos previos.
update public.evaluaciones
set tipo = 'auto',
    promedio = coalesce(promedio, promedio_auto)
where tipo is null
  and promedio_auto is not null;

update public.evaluaciones
set tipo = 'jefe'
where tipo is null
  and promedio is not null
  and promedio_auto is null;

-- Paso 3: calificacion de funciones por jefe + colaborador.
create table if not exists public.calificacion_funciones (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null references public.empresas(id) on delete cascade,
  cargo_id uuid references public.cargos(id) on delete set null,
  empleado_nombre text not null,
  evaluador_nombre text not null,
  rol text not null check (rol in ('jefe','colaborador')),
  calificaciones jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists idx_calificacion_funciones_empresa_empleado
  on public.calificacion_funciones (empresa_id, lower(empleado_nombre));

create index if not exists idx_calificacion_funciones_cargo
  on public.calificacion_funciones (cargo_id);

-- Comportamientos / competencias fijas por empresa.
create table if not exists public.competencias (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null references public.empresas(id) on delete cascade,
  nombre text not null,
  descripcion text,
  orden integer not null default 0,
  created_at timestamptz not null default now()
);

create index if not exists idx_competencias_empresa_orden
  on public.competencias (empresa_id, orden, created_at);

create table if not exists public.evaluacion_comportamientos (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null references public.empresas(id) on delete cascade,
  empleado_nombre text not null,
  evaluador_nombre text not null,
  rol text not null check (
    rol in ('jefe','colaborador','colaborador1','colaborador2','colaborador3','colaborador4')
  ),
  promedio numeric,
  created_at timestamptz not null default now()
);

create index if not exists idx_eval_comportamientos_empresa_empleado
  on public.evaluacion_comportamientos (empresa_id, lower(empleado_nombre));

create index if not exists idx_eval_comportamientos_empresa_rol
  on public.evaluacion_comportamientos (empresa_id, lower(empleado_nombre), rol);

create table if not exists public.comportamiento_detalle (
  id uuid primary key default gen_random_uuid(),
  evaluacion_id uuid not null references public.evaluacion_comportamientos(id) on delete cascade,
  competencia_id uuid references public.competencias(id) on delete set null,
  calificacion numeric not null,
  created_at timestamptz not null default now()
);

create index if not exists idx_comportamiento_detalle_eval
  on public.comportamiento_detalle (evaluacion_id);

-- Indices utiles para el flujo autoevaluacion -> evaluador -> informe.
create index if not exists idx_evaluaciones_empresa_empleado
  on public.evaluaciones (empresa_id, lower(nombre_empleado));

create index if not exists idx_evaluaciones_empresa_tipo
  on public.evaluaciones (empresa_id, tipo);

create index if not exists idx_evaluacion_detalle_eval
  on public.evaluacion_detalle (evaluacion_id);
