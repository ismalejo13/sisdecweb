-- =====================================================================
-- SISDEC - MIGRACION 02: Login real de admin (Supabase Auth) + RLS
-- =====================================================================
-- Qué hace:
--   1. Tabla `admin_usuarios`: lista blanca de quién es administrador,
--      atada a un usuario real de Supabase Auth (auth.users).
--   2. Función `public.es_admin()`: true si quien hace la consulta está
--      logueado y su auth.uid() está en admin_usuarios.
--   3. Políticas RLS NUEVAS para el rol `authenticated`, condicionadas a
--      es_admin(), en todas las tablas que hoy administra el panel.
--
-- Qué NO hace (a propósito):
--   - NO toca ni quita las políticas "anon_*_all" que ya existen. Las 9
--     páginas HTML de producción las siguen usando y siguen funcionando
--     exactamente igual que hoy. Esta migración solo AGREGA un segundo
--     camino de acceso (por sesión real, no por anon key) para que la
--     app en React lo use desde ahora.
--   - NO crea el usuario administrador — Supabase Auth no permite crear
--     usuarios por SQL plano (el password se maneja con hash especial
--     desde la API de Auth). Ver instrucciones al final del archivo.
--
-- Cuándo se quitan las políticas "anon_*_all" viejas: en la Fase 6,
-- cuando las páginas HTML del root se retiren y ya nada dependa de
-- ellas. Hacerlo antes rompería la producción actual.
-- =====================================================================

create table if not exists public.admin_usuarios (
  user_id    uuid primary key references auth.users(id) on delete cascade,
  email      text not null,
  created_at timestamptz not null default now()
);

comment on table public.admin_usuarios is
  'Lista blanca de administradores. Un usuario de Supabase Auth (auth.users) es admin del panel SISDEC si y solo si aparece acá.';

alter table public.admin_usuarios enable row level security;

-- Un admin puede ver la lista de admins (para mostrarla en el panel),
-- pero no auto-agregarse ni agregar a otros por su cuenta vía RLS
-- (eso se hace a mano por SQL, ver instrucciones al final).
create policy "admins_pueden_ver_admin_usuarios" on public.admin_usuarios
  for select to authenticated
  using (exists (select 1 from public.admin_usuarios au where au.user_id = auth.uid()));

create or replace function public.es_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.admin_usuarios where user_id = auth.uid()
  );
$$;

comment on function public.es_admin() is
  'true si el usuario autenticado actual está en admin_usuarios. Se usa en las políticas RLS de "authenticated" para dar acceso completo al panel admin.';

-- ---------------------------------------------------------------------
-- POLÍTICAS "authenticated" (nuevas, además de las "anon_*_all" que
-- ya existen y no se tocan). Mismo patrón en cada tabla que administra
-- el panel: acceso total si es_admin() es true.
-- ---------------------------------------------------------------------

create policy "admin_full_empresas" on public.empresas
  for all to authenticated using (public.es_admin()) with check (public.es_admin());

create policy "admin_full_cargos" on public.cargos
  for all to authenticated using (public.es_admin()) with check (public.es_admin());

create policy "admin_full_funciones" on public.funciones
  for all to authenticated using (public.es_admin()) with check (public.es_admin());

create policy "admin_full_calificaciones" on public.calificaciones
  for all to authenticated using (public.es_admin()) with check (public.es_admin());

create policy "admin_full_evaluaciones" on public.evaluaciones
  for all to authenticated using (public.es_admin()) with check (public.es_admin());

create policy "admin_full_evaluacion_detalle" on public.evaluacion_detalle
  for all to authenticated using (public.es_admin()) with check (public.es_admin());

create policy "admin_full_analisis_ocupacional" on public.analisis_ocupacional
  for all to authenticated using (public.es_admin()) with check (public.es_admin());

create policy "admin_full_planes_mejoramiento" on public.planes_mejoramiento
  for all to authenticated using (public.es_admin()) with check (public.es_admin());

create policy "admin_full_calificacion_funciones" on public.calificacion_funciones
  for all to authenticated using (public.es_admin()) with check (public.es_admin());

create policy "admin_full_competencias" on public.competencias
  for all to authenticated using (public.es_admin()) with check (public.es_admin());

create policy "admin_full_evaluacion_comportamientos" on public.evaluacion_comportamientos
  for all to authenticated using (public.es_admin()) with check (public.es_admin());

create policy "admin_full_comportamiento_detalle" on public.comportamiento_detalle
  for all to authenticated using (public.es_admin()) with check (public.es_admin());

-- empleados: quedó con RLS activo y CERO políticas en la migración 01
-- (nada la usaba todavía). Ahora sí necesita política: el admin logueado
-- puede leer y escribir (para la pantalla de "vincular jefe", fusionar
-- duplicados, etc).
create policy "admin_full_empleados" on public.empleados
  for all to authenticated using (public.es_admin()) with check (public.es_admin());

-- =====================================================================
-- CÓMO CREAR EL PRIMER ADMINISTRADOR (una sola vez, a mano)
-- =====================================================================
-- 1. Supabase Dashboard -> Authentication -> Users -> Add user.
--    Crea el usuario con el email y contraseña reales del admin.
--    (O bien: que el propio admin use un flujo de "olvidé mi
--    contraseña" / invitación por email, si prefieres no manejar la
--    contraseña inicial tú mismo.)
--
-- 2. Corre esto en el SQL Editor, reemplazando el email:
--
--      insert into public.admin_usuarios (user_id, email)
--      select id, email from auth.users
--      where email = 'admin@tuempresa.com'
--      on conflict (user_id) do nothing;
--
-- 3. Verifica:
--      select * from public.admin_usuarios;
--
-- Para agregar más administradores más adelante, repite el paso 1 y 2
-- con cada nuevo email.
-- =====================================================================
