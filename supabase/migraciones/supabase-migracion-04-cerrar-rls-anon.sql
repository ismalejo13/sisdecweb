-- =====================================================================
-- SISDEC - MIGRACION 04: cerrar el RLS abierto de `anon`
-- =====================================================================
-- Contexto: el schema original (`supabase-sisdec.sql`) le dio a TODAS
-- las tablas de negocio una política "anon_<tabla>_all ... using(true)"
-- — cualquiera con la anon key (pública, va en el bundle de JS) podía
-- leer/escribir/borrar los datos de CUALQUIER empresa cliente, no solo
-- la suya. Las migraciones 02 y 03 lo dejaron así a propósito ("Cuándo
-- se quitan las políticas anon_*_all viejas: en la Fase 6, cuando las
-- páginas HTML del root se retiren") porque esas 9 páginas dependían de
-- ese acceso abierto para funcionar. Esas páginas ya no existen en el
-- repo — este es ese cierre.
--
-- Cómo queda en vez de "using(true)": la app en React nunca tuvo un
-- login real para empleado/evaluador — se identifican con el
-- `token_acceso` de su empresa que viene en la URL (?empresa=<token>).
-- Ese token es un secreto real (`crypto.randomUUID()`, 122 bits, ver
-- `generarToken()` en src/features/empresas/api.ts), así que sirve como
-- límite de autorización: quien lo tenga puede operar los datos de ESA
-- empresa (que es la intención — es el link que el admin le comparte a
-- sus empleados), pero ya no puede leer ni tocar las demás.
--
-- El cliente de Supabase (un único singleton en src/lib/supabase.ts)
-- manda ese token en un header `x-token-acceso` en cada request desde
-- que se llama `setEmpresaToken(token)` (las 4 páginas públicas lo
-- hacen apenas leen el token de la URL, antes de cualquier consulta).
-- Estas políticas lo leen con `current_setting('request.headers',
-- true)::json->>'x-token-acceso'` — si el header no viene (por ejemplo,
-- en una request hecha por fuera de la app, directo a la REST API sin
-- ese header), da null y las políticas no devuelven ninguna fila.
--
-- El panel admin (autenticado con Supabase Auth) NO usa este header —
-- sigue funcionando exactamente igual, por las políticas
-- "admin_full_*"/"authenticated_*_all" de la migración 02, que dependen
-- de auth.uid()/es_admin(), no de esto.
--
-- Importante — esto no se puede probar en este entorno (no hay acceso
-- de service role ni CLI vinculado al proyecto real, solo la anon key
-- en .env). Correr esto en el SQL Editor de Supabase y verificar con
-- los pasos del final antes de darlo por bueno.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1) empresas — anon solo puede leer la fila de SU token, nunca
--    escribir (crear/editar empresas es admin-only, ya cubierto).
-- ---------------------------------------------------------------------
drop policy if exists "anon_empresas_all" on public.empresas;

create policy "anon_empresas_select_by_token" on public.empresas
  for select to anon
  using (token_acceso = (current_setting('request.headers', true)::json ->> 'x-token-acceso'));

-- ---------------------------------------------------------------------
-- 2) cargos — mezcla de cargos globales (es_global=true, sin empresa_id)
--    y cargos propios de una empresa. El formulario público crea un
--    cargo nuevo cuando el empleado no encuentra el suyo en la lista.
-- ---------------------------------------------------------------------
drop policy if exists "anon_cargos_all" on public.cargos;

create policy "anon_cargos_select" on public.cargos
  for select to anon
  using (
    es_global = true
    or empresa_id in (
      select id from public.empresas
      where token_acceso = (current_setting('request.headers', true)::json ->> 'x-token-acceso')
    )
  );

create policy "anon_cargos_insert" on public.cargos
  for insert to anon
  with check (
    es_global = false
    and empresa_id in (
      select id from public.empresas
      where token_acceso = (current_setting('request.headers', true)::json ->> 'x-token-acceso')
    )
  );

-- ---------------------------------------------------------------------
-- 3) funciones — no tiene empresa_id propio, cuelga de cargo_id.
-- ---------------------------------------------------------------------
drop policy if exists "anon_funciones_all" on public.funciones;

create policy "anon_funciones_select" on public.funciones
  for select to anon
  using (
    cargo_id in (
      select c.id from public.cargos c
      where c.es_global = true
         or c.empresa_id in (
           select id from public.empresas
           where token_acceso = (current_setting('request.headers', true)::json ->> 'x-token-acceso')
         )
    )
  );

create policy "anon_funciones_insert" on public.funciones
  for insert to anon
  with check (
    cargo_id in (
      select c.id from public.cargos c
      where c.empresa_id in (
        select id from public.empresas
        where token_acceso = (current_setting('request.headers', true)::json ->> 'x-token-acceso')
      )
    )
  );

-- ---------------------------------------------------------------------
-- 4) calificaciones — tabla del schema original, la app en React no la
--    usa (la reemplazó `calificacion_funciones`, jsonb). Se le quita el
--    acceso anon del todo; el admin autenticado la conserva por si
--    hiciera falta consultarla a mano.
-- ---------------------------------------------------------------------
drop policy if exists "anon_calificaciones_all" on public.calificaciones;

-- ---------------------------------------------------------------------
-- 5) evaluaciones
-- ---------------------------------------------------------------------
drop policy if exists "anon_evaluaciones_all" on public.evaluaciones;

create policy "anon_evaluaciones_select" on public.evaluaciones
  for select to anon
  using (
    empresa_id in (
      select id from public.empresas
      where token_acceso = (current_setting('request.headers', true)::json ->> 'x-token-acceso')
    )
  );

create policy "anon_evaluaciones_insert" on public.evaluaciones
  for insert to anon
  with check (
    empresa_id in (
      select id from public.empresas
      where token_acceso = (current_setting('request.headers', true)::json ->> 'x-token-acceso')
    )
  );

-- ---------------------------------------------------------------------
-- 6) evaluacion_detalle — cuelga de evaluacion_id, sin empresa_id propio.
-- ---------------------------------------------------------------------
drop policy if exists "anon_eval_detalle_all" on public.evaluacion_detalle;

create policy "anon_eval_detalle_select" on public.evaluacion_detalle
  for select to anon
  using (
    evaluacion_id in (
      select ev.id from public.evaluaciones ev
      where ev.empresa_id in (
        select id from public.empresas
        where token_acceso = (current_setting('request.headers', true)::json ->> 'x-token-acceso')
      )
    )
  );

create policy "anon_eval_detalle_insert" on public.evaluacion_detalle
  for insert to anon
  with check (
    evaluacion_id in (
      select ev.id from public.evaluaciones ev
      where ev.empresa_id in (
        select id from public.empresas
        where token_acceso = (current_setting('request.headers', true)::json ->> 'x-token-acceso')
      )
    )
  );

-- ---------------------------------------------------------------------
-- 7) analisis_ocupacional — necesita update además de insert/select:
--    el formulario enlaza `empleado_id` en un segundo paso, después de
--    crear (o encontrar) al empleado.
-- ---------------------------------------------------------------------
drop policy if exists "anon_ao_all" on public.analisis_ocupacional;

create policy "anon_ao_select" on public.analisis_ocupacional
  for select to anon
  using (
    empresa_id in (
      select id from public.empresas
      where token_acceso = (current_setting('request.headers', true)::json ->> 'x-token-acceso')
    )
  );

create policy "anon_ao_insert" on public.analisis_ocupacional
  for insert to anon
  with check (
    empresa_id in (
      select id from public.empresas
      where token_acceso = (current_setting('request.headers', true)::json ->> 'x-token-acceso')
    )
  );

create policy "anon_ao_update" on public.analisis_ocupacional
  for update to anon
  using (
    empresa_id in (
      select id from public.empresas
      where token_acceso = (current_setting('request.headers', true)::json ->> 'x-token-acceso')
    )
  )
  with check (
    empresa_id in (
      select id from public.empresas
      where token_acceso = (current_setting('request.headers', true)::json ->> 'x-token-acceso')
    )
  );

-- ---------------------------------------------------------------------
-- 8) planes_mejoramiento — cuelga de evaluacion_id. El informe público
--    hace upsert (insert si no existe, update si ya existe).
-- ---------------------------------------------------------------------
drop policy if exists "anon_pm_all" on public.planes_mejoramiento;

create policy "anon_pm_select" on public.planes_mejoramiento
  for select to anon
  using (
    evaluacion_id in (
      select ev.id from public.evaluaciones ev
      where ev.empresa_id in (
        select id from public.empresas
        where token_acceso = (current_setting('request.headers', true)::json ->> 'x-token-acceso')
      )
    )
  );

create policy "anon_pm_insert" on public.planes_mejoramiento
  for insert to anon
  with check (
    evaluacion_id in (
      select ev.id from public.evaluaciones ev
      where ev.empresa_id in (
        select id from public.empresas
        where token_acceso = (current_setting('request.headers', true)::json ->> 'x-token-acceso')
      )
    )
  );

create policy "anon_pm_update" on public.planes_mejoramiento
  for update to anon
  using (
    evaluacion_id in (
      select ev.id from public.evaluaciones ev
      where ev.empresa_id in (
        select id from public.empresas
        where token_acceso = (current_setting('request.headers', true)::json ->> 'x-token-acceso')
      )
    )
  )
  with check (
    evaluacion_id in (
      select ev.id from public.evaluaciones ev
      where ev.empresa_id in (
        select id from public.empresas
        where token_acceso = (current_setting('request.headers', true)::json ->> 'x-token-acceso')
      )
    )
  );

-- ---------------------------------------------------------------------
-- 9) calificacion_funciones
-- ---------------------------------------------------------------------
drop policy if exists "anon_calificacion_funciones_all" on public.calificacion_funciones;

create policy "anon_calificacion_funciones_select" on public.calificacion_funciones
  for select to anon
  using (
    empresa_id in (
      select id from public.empresas
      where token_acceso = (current_setting('request.headers', true)::json ->> 'x-token-acceso')
    )
  );

create policy "anon_calificacion_funciones_insert" on public.calificacion_funciones
  for insert to anon
  with check (
    empresa_id in (
      select id from public.empresas
      where token_acceso = (current_setting('request.headers', true)::json ->> 'x-token-acceso')
    )
  );

-- ---------------------------------------------------------------------
-- 10) competencias — el evaluador público las lee (para armar las
--     preguntas de comportamientos) pero nunca las crea/edita/borra;
--     eso es solo del panel admin (ya cubierto por admin_full_competencias).
-- ---------------------------------------------------------------------
drop policy if exists "anon_competencias_all" on public.competencias;

create policy "anon_competencias_select" on public.competencias
  for select to anon
  using (
    empresa_id in (
      select id from public.empresas
      where token_acceso = (current_setting('request.headers', true)::json ->> 'x-token-acceso')
    )
  );

-- ---------------------------------------------------------------------
-- 11) evaluacion_comportamientos
-- ---------------------------------------------------------------------
drop policy if exists "anon_eval_comportamientos_all" on public.evaluacion_comportamientos;

create policy "anon_eval_comportamientos_select" on public.evaluacion_comportamientos
  for select to anon
  using (
    empresa_id in (
      select id from public.empresas
      where token_acceso = (current_setting('request.headers', true)::json ->> 'x-token-acceso')
    )
  );

create policy "anon_eval_comportamientos_insert" on public.evaluacion_comportamientos
  for insert to anon
  with check (
    empresa_id in (
      select id from public.empresas
      where token_acceso = (current_setting('request.headers', true)::json ->> 'x-token-acceso')
    )
  );

-- ---------------------------------------------------------------------
-- 12) comportamiento_detalle — cuelga de evaluacion_id (de
--     evaluacion_comportamientos, no de evaluaciones).
-- ---------------------------------------------------------------------
drop policy if exists "anon_comportamiento_detalle_all" on public.comportamiento_detalle;

create policy "anon_comportamiento_detalle_select" on public.comportamiento_detalle
  for select to anon
  using (
    evaluacion_id in (
      select ec.id from public.evaluacion_comportamientos ec
      where ec.empresa_id in (
        select id from public.empresas
        where token_acceso = (current_setting('request.headers', true)::json ->> 'x-token-acceso')
      )
    )
  );

create policy "anon_comportamiento_detalle_insert" on public.comportamiento_detalle
  for insert to anon
  with check (
    evaluacion_id in (
      select ec.id from public.evaluacion_comportamientos ec
      where ec.empresa_id in (
        select id from public.empresas
        where token_acceso = (current_setting('request.headers', true)::json ->> 'x-token-acceso')
      )
    )
  );

-- ---------------------------------------------------------------------
-- 13) empleados — reemplaza la política abierta que agregó la
--     migración 03 (esa migración ya avisaba que este cierre venía acá).
-- ---------------------------------------------------------------------
drop policy if exists "anon_empleados_all" on public.empleados;

create policy "anon_empleados_select" on public.empleados
  for select to anon
  using (
    empresa_id in (
      select id from public.empresas
      where token_acceso = (current_setting('request.headers', true)::json ->> 'x-token-acceso')
    )
  );

create policy "anon_empleados_insert" on public.empleados
  for insert to anon
  with check (
    empresa_id in (
      select id from public.empresas
      where token_acceso = (current_setting('request.headers', true)::json ->> 'x-token-acceso')
    )
  );

create policy "anon_empleados_update" on public.empleados
  for update to anon
  using (
    empresa_id in (
      select id from public.empresas
      where token_acceso = (current_setting('request.headers', true)::json ->> 'x-token-acceso')
    )
  )
  with check (
    empresa_id in (
      select id from public.empresas
      where token_acceso = (current_setting('request.headers', true)::json ->> 'x-token-acceso')
    )
  );

-- ---------------------------------------------------------------------
-- 14) Vistas — ninguna la usa el flujo público (solo el dashboard admin,
--     autenticado, consulta v_kpis). Las otras 5 son código muerto del
--     schema original (nunca las llamó ni el HTML viejo ni la app en
--     React). Se les quita el acceso anon a todas.
-- ---------------------------------------------------------------------
revoke select on public.v_kpis from anon;
revoke select on public.v_evaluaciones_completo from anon;
revoke select on public.v_analisis_ocupacional from anon;
revoke select on public.v_planes_mejoramiento from anon;
revoke select on public.v_calificacion_funciones from anon;
revoke select on public.v_evaluacion_comportamientos from anon;
revoke select on public.v_estado_proceso from anon;

-- =====================================================================
-- VERIFICACIÓN (correr después, con la anon key en el header apikey,
-- SIN Authorization de sesión — o sea, tal cual la usa un visitante sin
-- cuenta):
-- =====================================================================
-- 1) Sin header x-token-acceso, no se puede leer nada de negocio:
--      curl "$SUPABASE_URL/rest/v1/empresas?select=*" \
--        -H "apikey: $ANON_KEY" -H "Authorization: Bearer $ANON_KEY"
--    Debe devolver `[]` (antes devolvía TODAS las empresas).
--
-- 2) Con el token de una empresa real, solo se ve esa empresa:
--      curl "$SUPABASE_URL/rest/v1/empresas?select=*" \
--        -H "apikey: $ANON_KEY" -H "Authorization: Bearer $ANON_KEY" \
--        -H "x-token-acceso: <token_acceso real de una empresa>"
--    Debe devolver exactamente 1 fila, la de esa empresa.
--
-- 3) Con un token de una empresa, tratar de leer evaluaciones de OTRA
--    empresa (por empresa_id, no por token) debe devolver `[]`.
--
-- 4) Probar el flujo público real desde la app (formulario, autoeval,
--    evaluador, informe) con el link de una empresa de prueba — debe
--    seguir funcionando exactamente igual que antes de esta migración.
--
-- 5) Confirmar que el panel admin (login con Supabase Auth) sigue
--    viendo y editando todas las empresas sin restricción — no debería
--    cambiar nada ahí, corre por las políticas "admin_full_*".
-- =====================================================================
