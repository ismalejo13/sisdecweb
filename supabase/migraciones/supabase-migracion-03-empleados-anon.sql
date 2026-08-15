-- =====================================================================
-- SISDEC - MIGRACION 03: acceso anon a `empleados`
-- =====================================================================
-- Por qué: la migración 01 dejó `empleados` con RLS activo y CERO
-- políticas anon a propósito, porque en ese momento nada la usaba
-- todavía. Ahora la Fase 3 (formulario de análisis ocupacional y
-- autoevaluación, ambos públicos — sin login, el empleado entra con el
-- link de su empresa) necesita crear y leer filas de `empleados` sin
-- sesión de Supabase Auth.
--
-- Nivel de acceso: el mismo patrón "anon ... using(true)" que ya tienen
-- TODAS las demás tablas de negocio desde el schema original. No es un
-- hueco nuevo — iguala a `empleados` con el resto, ni más ni menos
-- permisivo. El cierre real (acceso público solo vía RPCs con token)
-- sigue programado para la Fase 6, cuando se retiren las 9 páginas HTML
-- y se pueda cortar de una vez para toda la base, no tabla por tabla.
-- =====================================================================

create policy "anon_empleados_all" on public.empleados
  for all to anon using (true) with check (true);
