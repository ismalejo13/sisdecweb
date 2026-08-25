-- =====================================================================
-- SISDEC - MIGRACION 08: comportamientos generales + por cargo + por área
-- =====================================================================
-- Contexto: hoy `competencias` es un solo set por empresa — todos los
-- cargos se evalúan con las mismas competencias de comportamiento. El
-- admin pidió poder definir competencias que solo apliquen a UN cargo
-- puntual (ej: "Manejo de caja" solo para Cajero/a), o a toda una
-- área/departamento (ej: todas las competencias de "Bodega"), además
-- de las generales que ya existen (siguen aplicando a todos).
--
-- No hay tabla de "áreas" separada — "área" reutiliza el campo
-- `cargos.departamento` que ya existe (texto libre), no se crea nada
-- nuevo para eso.
-- =====================================================================

alter table public.competencias
  add column if not exists cargo_id uuid references public.cargos(id) on delete cascade,
  add column if not exists area text;

comment on column public.competencias.cargo_id is
  'null = general (aplica a todos los cargos). No-null = solo aplica a evaluaciones de empleados con ESTE cargo.';
comment on column public.competencias.area is
  'null = no filtra por área. No-null = solo aplica a empleados cuyo cargo tenga este mismo valor en cargos.departamento.';

-- Una competencia no debería ser "por cargo" y "por área" a la vez —
-- que sea una cosa o la otra (o general, si ambas son null).
alter table public.competencias
  add constraint competencias_cargo_o_area_no_ambos
  check (cargo_id is null or area is null);

create index if not exists idx_competencias_cargo on public.competencias (cargo_id);
create index if not exists idx_competencias_area on public.competencias (area);

-- =====================================================================
-- VERIFICACIÓN
-- =====================================================================
-- select column_name from information_schema.columns
--   where table_name = 'competencias' and column_name in ('cargo_id', 'area');
-- -- debe devolver las 2 filas.
-- =====================================================================
