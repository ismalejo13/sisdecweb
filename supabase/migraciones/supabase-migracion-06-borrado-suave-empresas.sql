-- =====================================================================
-- SISDEC - MIGRACION 06: borrado suave de empresas
-- =====================================================================
-- Contexto: "Eliminar empresa" en el panel dejó de hacer un DELETE real
-- y ahora hace `update empresas set eliminada_en = now()` (ver
-- useEliminarEmpresa en src/features/empresas/api.ts). La empresa
-- desaparece del panel y sus links públicos dejan de funcionar, pero
-- los datos (empleados, evaluaciones, informes) se quedan en la base
-- por si hace falta recuperarlos — no hay botón de "restaurar" en el
-- panel, pero queda a un UPDATE de distancia en el SQL Editor:
--   update empresas set eliminada_en = null where id = '...';
--
-- Esto NO reemplaza la migración 05 (que arregla el cascade real para
-- cuando alguna vez SÍ haga falta un borrado definitivo, a mano, desde
-- el SQL Editor) — son cosas distintas: 05 es "si borro de verdad, que
-- se lleve todo"; 06 es "el botón del panel ya no borra de verdad".
--
-- Qué hace acá:
--   1. Agrega `eliminada_en` a empresas.
--   2. Un helper (`empresa_id_activa()`) que resuelve el token del
--      header x-token-acceso a un id de empresa, SOLO si no está
--      eliminada — así una empresa "eliminada" deja de ser accesible
--      para sus empleados/evaluadores de una, sin tener que tocar cada
--      política de la migración 04 a mano.
--   3. Reemplaza esas políticas para que usen el helper en vez de la
--      subconsulta repetida.
--   4. Actualiza v_kpis para que no cuente empresas eliminadas.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1) Columna nueva
-- ---------------------------------------------------------------------
alter table public.empresas add column if not exists eliminada_en timestamptz;

comment on column public.empresas.eliminada_en is
  'Borrado suave: no-null = "eliminada" desde el panel. La fila y todo lo asociado se conservan; null = para restaurar.';

-- ---------------------------------------------------------------------
-- 2) Helper: token del header -> id de empresa, solo si sigue activa.
-- ---------------------------------------------------------------------
create or replace function public.empresa_id_activa()
returns uuid
language sql
stable
security definer
set search_path = public
as $$
  select id from public.empresas
  where token_acceso = (current_setting('request.headers', true)::json ->> 'x-token-acceso')
    and eliminada_en is null
  limit 1;
$$;

comment on function public.empresa_id_activa() is
  'Resuelve el header x-token-acceso al id de la empresa, o null si el token no existe o la empresa fue "eliminada" (borrado suave). Todas las políticas anon_* de la migración 04 pasan a usar esto en vez de repetir la subconsulta.';

-- ---------------------------------------------------------------------
-- 3) Reemplazar las políticas anon_* de la migración 04 para que usen
--    el helper (y por lo tanto respeten eliminada_en).
-- ---------------------------------------------------------------------

-- empresas
drop policy if exists "anon_empresas_select_by_token" on public.empresas;
create policy "anon_empresas_select_by_token" on public.empresas
  for select to anon
  using (id = public.empresa_id_activa());

-- cargos
drop policy if exists "anon_cargos_select" on public.cargos;
create policy "anon_cargos_select" on public.cargos
  for select to anon
  using (es_global = true or empresa_id = public.empresa_id_activa());

drop policy if exists "anon_cargos_insert" on public.cargos;
create policy "anon_cargos_insert" on public.cargos
  for insert to anon
  with check (es_global = false and empresa_id = public.empresa_id_activa());

-- funciones
drop policy if exists "anon_funciones_select" on public.funciones;
create policy "anon_funciones_select" on public.funciones
  for select to anon
  using (
    cargo_id in (
      select c.id from public.cargos c
      where c.es_global = true or c.empresa_id = public.empresa_id_activa()
    )
  );

drop policy if exists "anon_funciones_insert" on public.funciones;
create policy "anon_funciones_insert" on public.funciones
  for insert to anon
  with check (
    cargo_id in (select c.id from public.cargos c where c.empresa_id = public.empresa_id_activa())
  );

-- evaluaciones
drop policy if exists "anon_evaluaciones_select" on public.evaluaciones;
create policy "anon_evaluaciones_select" on public.evaluaciones
  for select to anon
  using (empresa_id = public.empresa_id_activa());

drop policy if exists "anon_evaluaciones_insert" on public.evaluaciones;
create policy "anon_evaluaciones_insert" on public.evaluaciones
  for insert to anon
  with check (empresa_id = public.empresa_id_activa());

-- evaluacion_detalle
drop policy if exists "anon_eval_detalle_select" on public.evaluacion_detalle;
create policy "anon_eval_detalle_select" on public.evaluacion_detalle
  for select to anon
  using (
    evaluacion_id in (select ev.id from public.evaluaciones ev where ev.empresa_id = public.empresa_id_activa())
  );

drop policy if exists "anon_eval_detalle_insert" on public.evaluacion_detalle;
create policy "anon_eval_detalle_insert" on public.evaluacion_detalle
  for insert to anon
  with check (
    evaluacion_id in (select ev.id from public.evaluaciones ev where ev.empresa_id = public.empresa_id_activa())
  );

-- analisis_ocupacional
drop policy if exists "anon_ao_select" on public.analisis_ocupacional;
create policy "anon_ao_select" on public.analisis_ocupacional
  for select to anon
  using (empresa_id = public.empresa_id_activa());

drop policy if exists "anon_ao_insert" on public.analisis_ocupacional;
create policy "anon_ao_insert" on public.analisis_ocupacional
  for insert to anon
  with check (empresa_id = public.empresa_id_activa());

drop policy if exists "anon_ao_update" on public.analisis_ocupacional;
create policy "anon_ao_update" on public.analisis_ocupacional
  for update to anon
  using (empresa_id = public.empresa_id_activa())
  with check (empresa_id = public.empresa_id_activa());

-- planes_mejoramiento
drop policy if exists "anon_pm_select" on public.planes_mejoramiento;
create policy "anon_pm_select" on public.planes_mejoramiento
  for select to anon
  using (
    evaluacion_id in (select ev.id from public.evaluaciones ev where ev.empresa_id = public.empresa_id_activa())
  );

drop policy if exists "anon_pm_insert" on public.planes_mejoramiento;
create policy "anon_pm_insert" on public.planes_mejoramiento
  for insert to anon
  with check (
    evaluacion_id in (select ev.id from public.evaluaciones ev where ev.empresa_id = public.empresa_id_activa())
  );

drop policy if exists "anon_pm_update" on public.planes_mejoramiento;
create policy "anon_pm_update" on public.planes_mejoramiento
  for update to anon
  using (
    evaluacion_id in (select ev.id from public.evaluaciones ev where ev.empresa_id = public.empresa_id_activa())
  )
  with check (
    evaluacion_id in (select ev.id from public.evaluaciones ev where ev.empresa_id = public.empresa_id_activa())
  );

-- calificacion_funciones
drop policy if exists "anon_calificacion_funciones_select" on public.calificacion_funciones;
create policy "anon_calificacion_funciones_select" on public.calificacion_funciones
  for select to anon
  using (empresa_id = public.empresa_id_activa());

drop policy if exists "anon_calificacion_funciones_insert" on public.calificacion_funciones;
create policy "anon_calificacion_funciones_insert" on public.calificacion_funciones
  for insert to anon
  with check (empresa_id = public.empresa_id_activa());

-- competencias
drop policy if exists "anon_competencias_select" on public.competencias;
create policy "anon_competencias_select" on public.competencias
  for select to anon
  using (empresa_id = public.empresa_id_activa());

-- evaluacion_comportamientos
drop policy if exists "anon_eval_comportamientos_select" on public.evaluacion_comportamientos;
create policy "anon_eval_comportamientos_select" on public.evaluacion_comportamientos
  for select to anon
  using (empresa_id = public.empresa_id_activa());

drop policy if exists "anon_eval_comportamientos_insert" on public.evaluacion_comportamientos;
create policy "anon_eval_comportamientos_insert" on public.evaluacion_comportamientos
  for insert to anon
  with check (empresa_id = public.empresa_id_activa());

-- comportamiento_detalle
drop policy if exists "anon_comportamiento_detalle_select" on public.comportamiento_detalle;
create policy "anon_comportamiento_detalle_select" on public.comportamiento_detalle
  for select to anon
  using (
    evaluacion_id in (
      select ec.id from public.evaluacion_comportamientos ec where ec.empresa_id = public.empresa_id_activa()
    )
  );

drop policy if exists "anon_comportamiento_detalle_insert" on public.comportamiento_detalle;
create policy "anon_comportamiento_detalle_insert" on public.comportamiento_detalle
  for insert to anon
  with check (
    evaluacion_id in (
      select ec.id from public.evaluacion_comportamientos ec where ec.empresa_id = public.empresa_id_activa()
    )
  );

-- empleados
drop policy if exists "anon_empleados_select" on public.empleados;
create policy "anon_empleados_select" on public.empleados
  for select to anon
  using (empresa_id = public.empresa_id_activa());

drop policy if exists "anon_empleados_insert" on public.empleados;
create policy "anon_empleados_insert" on public.empleados
  for insert to anon
  with check (empresa_id = public.empresa_id_activa());

drop policy if exists "anon_empleados_update" on public.empleados;
create policy "anon_empleados_update" on public.empleados
  for update to anon
  using (empresa_id = public.empresa_id_activa())
  with check (empresa_id = public.empresa_id_activa());

-- ---------------------------------------------------------------------
-- 4) v_kpis: que no cuente empresas eliminadas (ni sus evaluaciones,
--    calificaciones, etc.) en los totales del dashboard. El admin
--    sigue viéndolas si consulta la tabla directo — solo esta vista
--    resumen las excluye.
-- ---------------------------------------------------------------------
create or replace view public.v_kpis as
select
  (select count(*) from public.empresas where eliminada_en is null) as total_empresas,
  (select count(*)
     from public.evaluaciones ev
     join public.empresas em on em.id = ev.empresa_id
    where em.eliminada_en is null) as total_evaluaciones,
  (select count(*) from public.cargos where es_global = false) as total_cargos_custom,
  (select count(*)
     from public.calificacion_funciones cf
     join public.empresas em on em.id = cf.empresa_id
    where em.eliminada_en is null) as total_calificaciones_funciones,
  (select count(*)
     from public.evaluacion_comportamientos ec
     join public.empresas em on em.id = ec.empresa_id
    where em.eliminada_en is null) as total_evaluaciones_comportamientos,
  (select round(avg(ev.promedio), 2)
     from public.evaluaciones ev
     join public.empresas em on em.id = ev.empresa_id
    where em.eliminada_en is null and ev.promedio is not null) as promedio_global;

-- =====================================================================
-- VERIFICACIÓN
-- =====================================================================
-- 1) Marca una empresa de prueba como eliminada (o usa el botón real
--    del panel) y confirma que, con SU token, ya no se puede leer nada:
--      update empresas set eliminada_en = now() where nombre = 'JNG'; -- ejemplo, no correr sobre datos reales
--      curl "$SUPABASE_URL/rest/v1/empresas?select=*" \
--        -H "apikey: $ANON_KEY" -H "Authorization: Bearer $ANON_KEY" \
--        -H "x-token-acceso: <token de esa empresa>"
--    Debe devolver [] (antes de este script, con el token correcto,
--    devolvía la fila igual).
--
-- 2) Restaurala y confirmá que vuelve a andar:
--      update empresas set eliminada_en = null where nombre = 'JNG';
--
-- 3) v_kpis ya no debe contarla mientras esté eliminada:
--      select * from v_kpis; -- comparar antes/después del paso 1
--
-- 4) El panel admin (autenticado) sigue viendo y pudiendo eliminar
--    empresas exactamente igual — esto no toca las políticas
--    "admin_full_*" de la migración 02, ni RLS para authenticated.
-- =====================================================================
