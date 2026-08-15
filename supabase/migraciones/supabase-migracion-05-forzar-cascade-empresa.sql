-- =====================================================================
-- SISDEC - MIGRACION 05: forzar ON DELETE CASCADE real + limpiar huérfanos
-- =====================================================================
-- Contexto: al borrar una empresa de prueba desde el panel (Eliminar
-- empresa), sus evaluaciones quedaron sin borrar. Eso no debería pasar
-- — supabase-sisdec.sql define `empresa_id ... on delete cascade` en
-- evaluaciones, empleados, analisis_ocupacional, calificacion_funciones,
-- competencias, evaluacion_comportamientos y cargos. La explicación más
-- probable: esas tablas se crearon en la base real en algún momento
-- anterior a que ese archivo tuviera el cascade bien puesto, y como un
-- `create table` no se puede "re-correr" sobre una tabla que ya existe,
-- la restricción real en Supabase puede seguir siendo la vieja (sin
-- cascade) aunque el archivo del repo ya diga otra cosa.
--
-- Este script no asume nada — primero DIAGNOSTICA cómo está cada FK
-- ahora mismo, después las reconstruye todas con ON DELETE CASCADE sin
-- importar cómo estaban (así quedan garantizadas, no solo "deberían
-- estarlo"), y por último limpia las filas que ya quedaron huérfanas de
-- la empresa de prueba que se borró antes de este arreglo.
--
-- Idempotente: se puede correr más de una vez sin romper nada.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1) DIAGNÓSTICO — correr esto primero y mirar la columna delete_rule.
--    "CASCADE" está bien. "NO ACTION" o "RESTRICT" es la causa del bug.
-- ---------------------------------------------------------------------
select
  tc.table_name,
  kcu.column_name,
  rc.delete_rule
from information_schema.table_constraints tc
join information_schema.key_column_usage kcu
  on tc.constraint_name = kcu.constraint_name and tc.table_schema = kcu.table_schema
join information_schema.referential_constraints rc
  on tc.constraint_name = rc.constraint_name and tc.table_schema = rc.constraint_schema
where tc.constraint_type = 'FOREIGN KEY'
  and kcu.column_name = 'empresa_id'
  and tc.table_schema = 'public'
order by tc.table_name;

-- ---------------------------------------------------------------------
-- 2) REPARAR — recrea cada FK de empresa_id con ON DELETE CASCADE, sin
--    importar cómo estaba antes.
-- ---------------------------------------------------------------------
do $$
declare
  r record;
begin
  for r in
    select tc.table_name, tc.constraint_name
    from information_schema.table_constraints tc
    join information_schema.key_column_usage kcu
      on tc.constraint_name = kcu.constraint_name and tc.table_schema = kcu.table_schema
    where tc.constraint_type = 'FOREIGN KEY'
      and kcu.column_name = 'empresa_id'
      and tc.table_schema = 'public'
  loop
    execute format(
      'alter table public.%I drop constraint %I',
      r.table_name, r.constraint_name
    );
    execute format(
      'alter table public.%I add constraint %I foreign key (empresa_id) references public.empresas(id) on delete cascade',
      r.table_name, r.constraint_name
    );
    raise notice 'Arreglado: %.empresa_id -> ON DELETE CASCADE', r.table_name;
  end loop;
end $$;

-- ---------------------------------------------------------------------
-- 3) LIMPIAR huérfanos que ya quedaron de la empresa de prueba borrada
--    antes de este arreglo (empresa_id que apunta a una empresa que ya
--    no existe). De acá en adelante, con el cascade ya reparado, esto
--    no debería volver a hacer falta — un DELETE de empresas se va a
--    llevar todo lo suyo solo.
--    Orden: evaluaciones antes que empleados (evaluaciones.empleado_id
--    es "on delete set null", así que el orden no rompe nada, pero es
--    más prolijo borrar el detalle antes que la persona).
-- ---------------------------------------------------------------------
delete from public.evaluaciones            where empresa_id not in (select id from public.empresas);
delete from public.analisis_ocupacional    where empresa_id not in (select id from public.empresas);
delete from public.calificacion_funciones  where empresa_id not in (select id from public.empresas);
delete from public.competencias            where empresa_id not in (select id from public.empresas);
delete from public.evaluacion_comportamientos where empresa_id not in (select id from public.empresas);
delete from public.cargos                  where empresa_id is not null and empresa_id not in (select id from public.empresas);
delete from public.empleados               where empresa_id not in (select id from public.empresas);

-- =====================================================================
-- VERIFICACIÓN
-- =====================================================================
-- 1) Repetir la consulta del paso 1 — TODAS las filas deben decir
--    "CASCADE" en delete_rule.
--
-- 2) Esto debe devolver 0 en las 5 columnas:
select
  (select count(*) from public.evaluaciones           where empresa_id not in (select id from public.empresas)) as evaluaciones_huerfanas,
  (select count(*) from public.empleados              where empresa_id not in (select id from public.empresas)) as empleados_huerfanos,
  (select count(*) from public.analisis_ocupacional   where empresa_id not in (select id from public.empresas)) as ao_huerfanos,
  (select count(*) from public.calificacion_funciones where empresa_id not in (select id from public.empresas)) as calif_huerfanas,
  (select count(*) from public.evaluacion_comportamientos where empresa_id not in (select id from public.empresas)) as comport_huerfanos;
--
-- 3) Prueba real: crea una empresa de prueba nueva, cárgale una
--    evaluación cualquiera (o usa la de asistente de IA: "crea la
--    empresa X"), bórrala desde el panel (Eliminar empresa), y
--    confirma en el SQL Editor que sus evaluaciones también
--    desaparecieron:
--      select count(*) from evaluaciones where empresa_id = '<id de la empresa que borraste>';
--    Debe dar 0 (de hecho, el `where` ni va a encontrar esa empresa
--    porque ya no existe — pero si guardaste el id antes de borrar,
--    esto confirma que el cascade nuevo funciona de verdad).
-- =====================================================================
