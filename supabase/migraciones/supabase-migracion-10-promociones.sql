-- =====================================================================
-- SISDEC - MIGRACION 10: Modulo de Promociones
-- =====================================================================
-- Permite evaluar a un empleado con las funciones de un cargo superior
-- (el cargo al que se lo quiere promover), con autorizacion del admin.
--
-- Lo que agrega:
--   1. Tabla `autorizaciones_promocion` — registra quién aprobó, el
--      cargo origen y el cargo destino.
--   2. Extiende `evaluaciones.tipo` para aceptar el valor 'promocion'.
--
-- Lo que NO toca:
--   - No modifica la tabla `empleados`.
--   - No modifica la logica de evaluaciones existentes.
--   - Es aditiva e idempotente.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. TABLA DE AUTORIZACIONES DE PROMOCIÓN
-- ---------------------------------------------------------------------

create table if not exists public.autorizaciones_promocion (
  id               uuid        primary key default gen_random_uuid(),
  empresa_id       uuid        not null references public.empresas(id)  on delete cascade,
  empleado_id      uuid        not null references public.empleados(id) on delete cascade,
  cargo_origen_id  uuid        references public.cargos(id) on delete set null,
  cargo_destino_id uuid        not null references public.cargos(id)    on delete cascade,
  autorizado_por   text        not null,
  notas            text,
  activa           boolean     not null default true,
  created_at       timestamptz not null default now()
);

comment on table public.autorizaciones_promocion is
  'Autoriza a un empleado a ser evaluado con las funciones de un cargo superior (promocion).';
comment on column public.autorizaciones_promocion.activa is
  'true = la promocion esta pendiente de evaluacion. false = ya se evaluo o fue cancelada.';

create index if not exists idx_autoprom_empresa   on public.autorizaciones_promocion (empresa_id);
create index if not exists idx_autoprom_empleado  on public.autorizaciones_promocion (empleado_id);
create index if not exists idx_autoprom_activa    on public.autorizaciones_promocion (activa);

alter table public.autorizaciones_promocion enable row level security;

-- Politica: lectura abierta para anon (via token de empresa) — igual
-- que el resto de tablas operativas.
create policy if not exists "autoprom_anon_select"
  on public.autorizaciones_promocion for select to anon
  using (true);

-- Admin puede escribir (insert/update/delete):
create policy if not exists "autoprom_admin_all"
  on public.autorizaciones_promocion for all to authenticated
  using (true) with check (true);

-- ---------------------------------------------------------------------
-- 2. EXTENDER evaluaciones.tipo PARA ACEPTAR 'promocion'
-- ---------------------------------------------------------------------
-- El tipo actual es un CHECK sobre texto libre, no un enum de PG,
-- por lo que basta con reemplazar el constraint.

-- Eliminar el constraint viejo si existe (nombre puede variar)
alter table public.evaluaciones
  drop constraint if exists evaluaciones_tipo_check;

-- Nuevo constraint que incluye 'promocion'
alter table public.evaluaciones
  add constraint evaluaciones_tipo_check
  check (
    tipo in (
      'auto',
      'jefe',
      'colaborador',
      'colaborador1',
      'colaborador2',
      'colaborador3',
      'colaborador4',
      'promocion'
    )
  );

-- =====================================================================
-- VERIFICACION
-- =====================================================================
-- Confirmar tabla creada:
--   select count(*) from public.autorizaciones_promocion;
--
-- Confirmar que el constraint acepta 'promocion':
--   select tipo, count(*) from public.evaluaciones group by tipo;
-- =====================================================================
