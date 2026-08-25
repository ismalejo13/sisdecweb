-- =====================================================================
-- SISDEC - MIGRACION 07: limpiar los 5 cargos globales precargados
-- =====================================================================
-- Contexto: el schema original (supabase-sisdec.sql) trae 5 cargos de
-- ejemplo precargados como "globales" (es_global = true): Asesor
-- Comercial, Cajero/a, Bodeguero de Sucursal, Cortador, Laminador — con
-- sus funciones ya cargadas. Eran de una empresa de referencia
-- distinta a la real; el admin pidió arrancar de cero para cargar los
-- suyos.
--
-- Seguro de correr:
--   - funciones.cargo_id es "on delete cascade" -> sus funciones se
--     borran solas con el cargo.
--   - analisis_ocupacional.cargo_id, evaluaciones.cargo_id y
--     empleados.cargo_id son "on delete set null" -> si alguna empresa
--     real ya tiene gente con uno de estos 5 cargos (poco probable,
--     pero por si acaso), esas filas NO se borran, solo quedan sin
--     cargo asignado (se puede reasignar a mano después).
-- =====================================================================

-- Diagnóstico antes de borrar: ¿hay algún empleado/análisis/evaluación
-- real usando alguno de estos 5 cargos? (debería dar 0 filas)
select 'empleados' as tabla, count(*) from public.empleados where cargo_id in (select id from public.cargos where es_global = true)
union all
select 'analisis_ocupacional', count(*) from public.analisis_ocupacional where cargo_id in (select id from public.cargos where es_global = true)
union all
select 'evaluaciones', count(*) from public.evaluaciones where cargo_id in (select id from public.cargos where es_global = true);

-- Borrado (cascade se lleva las funciones de estos 5 cargos con ellos).
delete from public.cargos where es_global = true;

-- =====================================================================
-- VERIFICACIÓN
-- =====================================================================
-- select count(*) from public.cargos where es_global = true; -- debe dar 0
-- select count(*) from public.funciones; -- debe haber bajado en ~90-100 filas (las de los 5 cargos)
-- =====================================================================
