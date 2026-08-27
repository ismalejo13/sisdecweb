-- =====================================================================
-- SISDEC - MIGRACION 11: Empleado en dos cargos (cargo adicional)
-- =====================================================================
-- Permite asignar a un empleado un segundo cargo activo con autorizacion
-- del admin. La evaluacion puede hacerse bajo cualquiera de los dos cargos.
--
-- Diseno: no se toca empleados.cargo_id (cargo principal).
-- Se crea una tabla separada para cargos adicionales.
-- =====================================================================

create table if not exists public.empleado_cargos_adicionales (
  id              uuid        primary key default gen_random_uuid(),
  empleado_id     uuid        not null references public.empleados(id) on delete cascade,
  empresa_id      uuid        not null references public.empresas(id)  on delete cascade,
  cargo_id        uuid        not null references public.cargos(id)    on delete cascade,
  autorizado_por  text        not null,
  activo          boolean     not null default true,
  notas           text,
  created_at      timestamptz not null default now(),
  -- Un empleado no puede tener el mismo cargo adicional dos veces
  unique (empleado_id, cargo_id)
);

comment on table public.empleado_cargos_adicionales is
  'Cargos adicionales (no el principal) asignados a un empleado con autorizacion. Permite evaluarlo bajo ese segundo cargo.';

create index if not exists idx_eca_empleado on public.empleado_cargos_adicionales (empleado_id);
create index if not exists idx_eca_empresa  on public.empleado_cargos_adicionales (empresa_id);
create index if not exists idx_eca_activo   on public.empleado_cargos_adicionales (activo);

alter table public.empleado_cargos_adicionales enable row level security;

create policy if not exists "eca_anon_select"
  on public.empleado_cargos_adicionales for select to anon
  using (true);

create policy if not exists "eca_admin_all"
  on public.empleado_cargos_adicionales for all to authenticated
  using (true) with check (true);

-- =====================================================================
-- VERIFICACION
-- =====================================================================
--   select count(*) from public.empleado_cargos_adicionales;
-- =====================================================================
