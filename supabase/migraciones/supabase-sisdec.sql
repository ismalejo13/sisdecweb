-- =====================================================================
-- SISDEC - SQL COMPLETO PARA SUPABASE
-- Incluye: schema, datos base, indices, RLS, vistas y funciones helper.
--
-- IMPORTANTE:
-- Este script elimina y recrea las tablas. Usalo en una base nueva
-- o cuando quieras reiniciar los datos del proyecto.
-- =====================================================================

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------------
-- 0. LIMPIEZA
-- ---------------------------------------------------------------------

drop view if exists public.v_evaluaciones_completo cascade;
drop view if exists public.v_kpis cascade;
drop view if exists public.v_analisis_ocupacional cascade;
drop view if exists public.v_planes_mejoramiento cascade;
drop view if exists public.v_calificacion_funciones cascade;
drop view if exists public.v_evaluacion_comportamientos cascade;

drop table if exists
  public.comportamiento_detalle,
  public.evaluacion_comportamientos,
  public.competencias,
  public.calificacion_funciones,
  public.planes_mejoramiento,
  public.evaluacion_detalle,
  public.evaluaciones,
  public.calificaciones,
  public.funciones,
  public.analisis_ocupacional,
  public.cargos,
  public.empresas
cascade;

drop function if exists public.get_empresa_by_token(text);
drop function if exists public.get_cargos_empresa(uuid);
drop function if exists public.get_plan_by_evaluacion(uuid);
drop function if exists public.touch_updated_at();
drop function if exists public.fill_calificacion_funciones_cargo_nombre();

-- ---------------------------------------------------------------------
-- 1. SCHEMA - TABLAS
-- ---------------------------------------------------------------------

create table public.empresas (
  id                uuid        primary key default gen_random_uuid(),
  nombre            text        not null,
  ruc               text,
  ciudad            text,
  sector            text,
  responsable       text,
  cargo_responsable text,
  email_contacto    text,
  token_acceso      text        unique not null,
  created_at        timestamptz not null default now()
);

create table public.cargos (
  id           uuid        primary key default gen_random_uuid(),
  empresa_id   uuid        references public.empresas(id) on delete cascade,
  nombre       text        not null,
  departamento text,
  es_global    boolean     not null default false,
  cargo_key    text,
  calificador  text,
  created_at   timestamptz not null default now(),
  constraint cargos_globales_sin_empresa_chk
    check ((es_global = true and empresa_id is null) or (es_global = false and empresa_id is not null))
);

create table public.funciones (
  id          uuid primary key default gen_random_uuid(),
  cargo_id    uuid not null references public.cargos(id) on delete cascade,
  numero      int,
  descripcion text not null
);

create table public.calificaciones (
  id           uuid        primary key default gen_random_uuid(),
  funcion_id   uuid        not null references public.funciones(id) on delete cascade,
  frecuencia   int         check (frecuencia between 1 and 5),
  consecuencia int         check (consecuencia between 1 and 5),
  complejidad  int         check (complejidad between 1 and 5),
  total        int         generated always as (frecuencia + (consecuencia * complejidad)) stored,
  calificador  text,
  created_at   timestamptz not null default now()
);

create table public.evaluaciones (
  id                    uuid        primary key default gen_random_uuid(),
  empresa_id            uuid        references public.empresas(id) on delete cascade,
  cargo_id              uuid        references public.cargos(id) on delete set null,
  nombre_empleado       text        not null,
  nombre_evaluador      text        not null,
  tipo                  text        check (tipo in ('auto', 'jefe', 'colaborador', 'colaborador1', 'colaborador2', 'colaborador3', 'colaborador4')),
  fecha                 date        default current_date,
  promedio              numeric(6,2),
  promedio_auto         numeric(6,2),
  nivel_desempeno       text,
  funciones_priorizadas jsonb       not null default '[]'::jsonb,
  autoevaluacion_id     uuid        references public.evaluaciones(id) on delete set null,
  created_at            timestamptz not null default now()
);

create table public.evaluacion_detalle (
  id                  uuid        primary key default gen_random_uuid(),
  evaluacion_id       uuid        not null references public.evaluaciones(id) on delete cascade,
  funcion_id          uuid        references public.funciones(id) on delete set null,
  descripcion_funcion text,
  calificacion        numeric(6,2) check (calificacion in (2, 4, 6, 8, 10)),
  calificacion_auto   numeric(6,2),
  promedio_funcion    numeric(6,2),
  incluida            boolean     not null default true,
  created_at          timestamptz not null default now()
);

create table public.analisis_ocupacional (
  id              uuid        primary key default gen_random_uuid(),
  empresa_id      uuid        references public.empresas(id) on delete cascade,
  cargo_id        uuid        references public.cargos(id) on delete set null,
  nombre_empleado text,
  fecha_contrato  text,
  horario         text,
  nivel_educacion text,
  jefe_inmediato  text,
  cargo_jefe      text,
  personas_cargo  text,
  lugar_trabajo   text,
  herramientas    text,
  observaciones   text,
  created_at      timestamptz not null default now()
);

create table public.planes_mejoramiento (
  id             uuid        primary key default gen_random_uuid(),
  evaluacion_id  uuid        not null references public.evaluaciones(id) on delete cascade,
  tipo           text        not null default 'mejora'
                            check (tipo in ('mejora', 'desarrollo')),
  analisis       text        not null default '',
  acciones       jsonb       not null default '[]'::jsonb,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  unique (evaluacion_id)
);

create table public.calificacion_funciones (
  id               uuid        primary key default gen_random_uuid(),
  empresa_id       uuid        not null references public.empresas(id) on delete cascade,
  cargo_id         uuid        references public.cargos(id) on delete set null,
  cargo_nombre     text,
  empleado_nombre  text        not null,
  evaluador_nombre text        not null,
  rol              text        not null check (rol in ('jefe', 'colaborador', 'auto', 'aprobado')),
  calificaciones   jsonb       not null default '[]'::jsonb,
  created_at       timestamptz not null default now()
);

create table public.competencias (
  id          uuid        primary key default gen_random_uuid(),
  empresa_id  uuid        not null references public.empresas(id) on delete cascade,
  nombre      text        not null,
  descripcion text,
  orden       integer     not null default 0,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create table public.evaluacion_comportamientos (
  id               uuid        primary key default gen_random_uuid(),
  empresa_id       uuid        not null references public.empresas(id) on delete cascade,
  empleado_nombre  text        not null,
  evaluador_nombre text        not null,
  rol              text        not null check (rol in ('jefe', 'colaborador', 'colaborador1', 'colaborador2', 'colaborador3', 'colaborador4')),
  promedio         numeric(8,4),
  created_at       timestamptz not null default now()
);

create table public.comportamiento_detalle (
  id              uuid        primary key default gen_random_uuid(),
  evaluacion_id   uuid        not null references public.evaluacion_comportamientos(id) on delete cascade,
  competencia_id  uuid        references public.competencias(id) on delete set null,
  calificacion    numeric(6,2) not null,
  created_at      timestamptz not null default now()
);

comment on table public.planes_mejoramiento is 'Plan de mejoramiento o desarrollo por evaluacion';
comment on column public.planes_mejoramiento.tipo is '"mejora" = Plan de Mejoramiento | "desarrollo" = Plan de Desarrollo y Reconocimiento';
comment on column public.planes_mejoramiento.analisis is 'Texto libre: causas o factores del bajo desempeno';
comment on column public.planes_mejoramiento.acciones is 'Array JSON: [{accion, fecha, responsable}, ...]';

-- ---------------------------------------------------------------------
-- 2. CARGOS GLOBALES PRECARGADOS
-- ---------------------------------------------------------------------

insert into public.cargos (nombre, departamento, es_global, cargo_key, calificador, empresa_id) values
  ('Asesor Comercial',      'Ventas',     true, 'asesor',    'Jefa de Ventas y Marketing', null),
  ('Cajero/a',              'Ventas',     true, 'cajero',    'Jefa de Ventas y Marketing', null),
  ('Bodeguero de Sucursal', 'Bodega',     true, 'bodeguero', 'Administrador de Sucursal',  null),
  ('Cortador',              'Producción', true, 'cortador',  'Supervisora de Producción',  null),
  ('Laminador',             'Producción', true, 'laminador', 'Supervisora de Producción',  null);

-- FUNCIONES - ASESOR COMERCIAL
insert into public.funciones (cargo_id, numero, descripcion)
select c.id, v.numero, v.descripcion
from public.cargos c,
(values
  (1,  'Atender y asesorar a clientes de manera presencial o telefónica.'),
  (2,  'Elaborar cotizaciones, pedidos y órdenes de venta conforme a los lineamientos comerciales.'),
  (3,  'Cumplir con las metas de ventas asignadas.'),
  (4,  'Promover productos, promociones y nuevos lanzamientos de la empresa.'),
  (5,  'Realizar seguimiento a cotizaciones hasta su cierre, entrega o descarte.'),
  (6,  'Brindar una atención cordial, clara y oportuna antes, durante y después de la venta.'),
  (7,  'Resolver inquietudes, reclamos o solicitudes del cliente, coordinando con áreas internas.'),
  (8,  'Coordinar con producción, bodega y logística la disponibilidad y entrega de productos.'),
  (9,  'Elaborar planos para cortes de tableros en los programas habilitados por la empresa.'),
  (10, 'Manejar de manera correcta el Sistema SIAFYL aplicando el Manual de Procesos.'),
  (11, 'Verificar la correcta emisión y aprobación en el SRI de facturas y documentos asociados.'),
  (12, 'Mantener comunicación activa a través de los canales internos establecidos.'),
  (13, 'Registrar contactos realizados por WhatsApp y otros canales en dispositivos asignados.'),
  (14, 'Cuidar la imagen institucional de la empresa en todo momento.'),
  (15, 'Cuidar los recursos asignados por la empresa.'),
  (16, 'Participar en capacitaciones comerciales y de productos.'),
  (17, 'Velar por el orden, limpieza y adecuada presentación del área comercial asignada.'),
  (18, 'Cumplir las funciones de su cargo y procesos asignados.'),
  (19, 'Reportar resultados de indicadores de sus procesos a su jefe inmediato superior.'),
  (20, 'Otras que su Jefe inmediato le delegue.')
) as v(numero, descripcion)
where c.cargo_key = 'asesor' and c.es_global = true;

-- FUNCIONES - CAJERO/A
insert into public.funciones (cargo_id, numero, descripcion)
select c.id, v.numero, v.descripcion
from public.cargos c,
(values
  (1,  'Atender de manera cordial y eficiente a los clientes en el punto de venta.'),
  (2,  'Orientar al cliente respecto a pagos, facturación, créditos y despacho de materiales.'),
  (3,  'Coordinar con bodega la entrega de materiales cuando corresponda.'),
  (4,  'Realizar el cobro de facturas en efectivo, transferencias u otros medios de pago autorizados.'),
  (5,  'Respaldar correctamente los pagos recibidos con documentos físicos.'),
  (6,  'Gestionar correctamente las Notas de Crédito correspondientes a las facturas.'),
  (7,  'Implementar correctamente los procesos de pre pago y cancelación de facturas del cliente.'),
  (8,  'Emitir y entregar facturas.'),
  (9,  'Verificar la correcta aplicación de pagos según tipo de venta (contado o crédito).'),
  (10, 'Realizar el cierre de caja, entrega de valores e imprimir comprobante del sistema.'),
  (11, 'Mantener ordenada el área de caja y atención al cliente.'),
  (12, 'Organizar perchas asignadas y velar por la limpieza del espacio de trabajo.'),
  (13, 'Organizar y archivar documentos de caja: facturas, recibos de cobro y respaldos de pago.'),
  (14, 'Cumplir lo dispuesto en el Manual de Procesos para el uso del Sistema SIAFYL.'),
  (15, 'Cumplir las funciones de su cargo y procesos asignados.'),
  (16, 'Reportar resultados de indicadores de sus procesos a su jefe inmediato superior.'),
  (17, 'Otras que le asigne su Jefe inmediato superior.')
) as v(numero, descripcion)
where c.cargo_key = 'cajero' and c.es_global = true;

-- FUNCIONES - BODEGUERO DE SUCURSAL
insert into public.funciones (cargo_id, numero, descripcion)
select c.id, v.numero, v.descripcion
from public.cargos c,
(values
  (1,  'Recibir mercadería de proveedores.'),
  (2,  'Descargar y verificar físicamente los materiales recibidos.'),
  (3,  'Revisar cantidades, estado y tipo de producto conforme a guías y facturas.'),
  (4,  'Reportar faltantes, daños o inconsistencias que detecten.'),
  (5,  'Apoyar en el ingreso físico de mercadería al área de bodega.'),
  (6,  'Colocar el material en las ubicaciones asignadas.'),
  (7,  'Etiquetar y clasificar productos según tipo, medida y rotación.'),
  (8,  'Apoyar en conteos físicos periódicos.'),
  (9,  'Controlar fechas de vencimiento, deterioro o baja rotación.'),
  (10, 'Preparar pedidos para clientes, sucursales y producción cuando corresponda.'),
  (11, 'Definir tiempos de entrega de materiales que requieran corte o laminado.'),
  (12, 'Verificar cantidades y tipo de material antes de la entrega al cliente.'),
  (13, 'Entregar materiales contra documento autorizado.'),
  (14, 'Registrar la salida física del material.'),
  (15, 'Preparar y despachar transferencias de mercadería a otras sucursales.'),
  (16, 'Coordinar el envío y la recepción con otras bodegas.'),
  (17, 'Tener organizadas las perchas.'),
  (18, 'Asegurar que los materiales y las áreas estén correctamente identificados.'),
  (19, 'Mantener limpias, ordenadas y seguras las áreas de bodega.'),
  (20, 'Cumplir normas de seguridad y utilizar los equipos de protección.'),
  (21, 'Cumplir las funciones de su cargo y procesos asignados.'),
  (22, 'Reportar resultados de indicadores de sus procesos a su jefe inmediato superior.'),
  (23, 'Otras que le asigne su Jefe inmediato superior.')
) as v(numero, descripcion)
where c.cargo_key = 'bodeguero' and c.es_global = true;

-- FUNCIONES - CORTADOR
insert into public.funciones (cargo_id, numero, descripcion)
select c.id, v.numero, v.descripcion
from public.cargos c,
(values
  (1,  'Operar máquinas de corte de acuerdo con los procedimientos establecidos.'),
  (2,  'Encender, calibrar y ajustar parámetros básicos de las máquinas para garantizar calidad.'),
  (3,  'Realizar cortes de tableros, MDF, melamina y otros materiales conforme a especificaciones.'),
  (4,  'Ajustar parámetros básicos de la máquina para asegurar precisión en el corte.'),
  (5,  'Cortar la cantidad de planchas diarias asignadas por su inmediato superior.'),
  (6,  'Verificar que el material a cortar corresponda al Plano de Cortes requerido.'),
  (7,  'Llenar la hoja de Control de cortes, reportando cantidades y horas por proyecto.'),
  (8,  'Cargar, descargar y movilizar tableros y piezas dentro del área de trabajo.'),
  (9,  'Acomodar, clasificar y rotular el material cortado para su posterior proceso o despacho.'),
  (10, 'Revisar visualmente las piezas cortadas para asegurar medidas y acabado adecuados.'),
  (11, 'Detectar y reportar material defectuoso o inconsistencias en las órdenes de corte.'),
  (12, 'Minimizar desperdicios mediante el uso eficiente del material.'),
  (13, 'Colaborar con otros operarios y áreas productivas para cumplir tiempos de producción.'),
  (14, 'Seguir instrucciones del Bodeguero o Supervisora de Producción.'),
  (15, 'Realizar limpieza diaria del área de trabajo y de la maquinaria asignada.'),
  (16, 'Reportar fallas de las máquinas a su inmediato superior.'),
  (17, 'Ejecutar mantenimiento básico preventivo de la maquinaria.'),
  (18, 'Cumplir las normas de seguridad industrial y uso de elementos de protección personal.'),
  (19, 'Operar la maquinaria de forma segura evitando riesgos para sí mismo y para terceros.'),
  (20, 'Cumplir las funciones de su cargo y los procesos asignados.'),
  (21, 'Reportar resultados de indicadores de sus procesos a su jefe inmediato superior.'),
  (22, 'Otras que le asigne su Jefe inmediato superior.')
) as v(numero, descripcion)
where c.cargo_key = 'cortador' and c.es_global = true;

-- FUNCIONES - LAMINADOR
insert into public.funciones (cargo_id, numero, descripcion)
select c.id, v.numero, v.descripcion
from public.cargos c,
(values
  (1,  'Operar máquinas laminadoras de acuerdo con los procedimientos establecidos.'),
  (2,  'Encender, calibrar y ajustar parámetros básicos de las máquinas para laminado uniforme.'),
  (3,  'Preparar tableros y piezas previamente cortadas para el proceso de laminación.'),
  (4,  'Aplicar bordos o cubre cantos a las piezas asegurando correcta adherencia y terminación.'),
  (5,  'Laminar la cantidad de bordos diarias asignadas por su inmediato superior.'),
  (6,  'Cargar, descargar y movilizar material dentro del área de trabajo.'),
  (7,  'Acomodar, ordenar y clasificar piezas laminadas para su posterior proceso de despacho.'),
  (8,  'Verificar visualmente el acabado del laminado, detectando fallas o daños en el material.'),
  (9,  'Asegurar que las piezas laminadas cumplan con medidas, bordes y terminaciones requeridas.'),
  (10, 'Colaborar en la preparación, orden y movilización de pedidos.'),
  (11, 'Apoyar labores de limpieza y bodega cuando sea requerido.'),
  (12, 'Cumplir estrictamente las normas de seguridad industrial y uso de elementos de protección.'),
  (13, 'Operar maquinaria de forma segura, previniendo accidentes y daños a equipos o materiales.'),
  (14, 'Cumplir los procedimientos internos, políticas de la empresa y buenas prácticas operativas.'),
  (15, 'Realizar limpieza diaria del área de trabajo, máquinas y herramientas.'),
  (16, 'Ejecutar mantenimiento básico preventivo de la maquinaria.'),
  (17, 'Reportar oportunamente fallas, desperfectos o necesidades de mantenimiento mayor.'),
  (18, 'Clasificar y rotular el material terminado.'),
  (19, 'Cumplir las funciones de su cargo y procesos asignados.'),
  (20, 'Reportar resultados de indicadores de sus procesos a su jefe inmediato superior.'),
  (21, 'Otras que le asigne su Jefe inmediato superior.')
) as v(numero, descripcion)
where c.cargo_key = 'laminador' and c.es_global = true;

-- ---------------------------------------------------------------------
-- 3. INDICES
-- ---------------------------------------------------------------------

create unique index idx_empresas_token on public.empresas (token_acceso);

create index idx_cargos_empresa_id on public.cargos (empresa_id);
create index idx_cargos_es_global on public.cargos (es_global);
create index idx_cargos_empresa_global on public.cargos (empresa_id, es_global);
create unique index idx_cargos_global_cargokey
  on public.cargos (cargo_key)
  where es_global = true and cargo_key is not null;
create unique index idx_cargos_empresa_cargokey
  on public.cargos (empresa_id, cargo_key)
  where empresa_id is not null and cargo_key is not null;

create index idx_funciones_cargo_id on public.funciones (cargo_id);
create index idx_funciones_cargo_numero on public.funciones (cargo_id, numero);
create index idx_calificaciones_funcion_id on public.calificaciones (funcion_id);

create index idx_evaluaciones_empresa_id on public.evaluaciones (empresa_id);
create index idx_evaluaciones_cargo_id on public.evaluaciones (cargo_id);
create index idx_evaluaciones_created_at on public.evaluaciones (created_at desc);
create index idx_evaluaciones_empresa_empleado on public.evaluaciones (empresa_id, lower(nombre_empleado));
create index idx_evaluaciones_empresa_tipo on public.evaluaciones (empresa_id, tipo);
create index idx_evaluaciones_autoevaluacion_id on public.evaluaciones (autoevaluacion_id);

create index idx_eval_detalle_evaluacion_id on public.evaluacion_detalle (evaluacion_id);
create index idx_eval_detalle_funcion_id on public.evaluacion_detalle (funcion_id);

create index idx_ao_empresa_id on public.analisis_ocupacional (empresa_id);
create index idx_ao_cargo_id on public.analisis_ocupacional (cargo_id);
create index idx_ao_created_at on public.analisis_ocupacional (created_at desc);

create index idx_pm_evaluacion_id on public.planes_mejoramiento (evaluacion_id);
create index idx_pm_tipo on public.planes_mejoramiento (tipo);
create index idx_pm_updated_at on public.planes_mejoramiento (updated_at desc);

create index idx_calificacion_funciones_empresa_empleado
  on public.calificacion_funciones (empresa_id, lower(empleado_nombre));
create index idx_calificacion_funciones_empresa_rol
  on public.calificacion_funciones (empresa_id, lower(empleado_nombre), rol);
create index idx_calificacion_funciones_cargo
  on public.calificacion_funciones (cargo_id);

create index idx_competencias_empresa_orden
  on public.competencias (empresa_id, orden, created_at);

create index idx_eval_comportamientos_empresa_empleado
  on public.evaluacion_comportamientos (empresa_id, lower(empleado_nombre));
create index idx_eval_comportamientos_empresa_rol
  on public.evaluacion_comportamientos (empresa_id, lower(empleado_nombre), rol);

create index idx_comportamiento_detalle_eval
  on public.comportamiento_detalle (evaluacion_id);
create index idx_comportamiento_detalle_competencia
  on public.comportamiento_detalle (competencia_id);

-- ---------------------------------------------------------------------
-- 4. TRIGGERS
-- ---------------------------------------------------------------------

create or replace function public.touch_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create trigger trg_planes_mejoramiento_updated_at
before update on public.planes_mejoramiento
for each row execute function public.touch_updated_at();

create trigger trg_competencias_updated_at
before update on public.competencias
for each row execute function public.touch_updated_at();

create or replace function public.fill_calificacion_funciones_cargo_nombre()
returns trigger
language plpgsql
as $$
begin
  if new.cargo_id is not null and coalesce(new.cargo_nombre, '') = '' then
    select nombre
      into new.cargo_nombre
      from public.cargos
     where id = new.cargo_id
     limit 1;
  end if;

  return new;
end;
$$;

create trigger trg_calificacion_funciones_cargo_nombre
before insert or update of cargo_id, cargo_nombre on public.calificacion_funciones
for each row execute function public.fill_calificacion_funciones_cargo_nombre();

-- ---------------------------------------------------------------------
-- 5. HABILITAR RLS
-- ---------------------------------------------------------------------

alter table public.empresas enable row level security;
alter table public.cargos enable row level security;
alter table public.funciones enable row level security;
alter table public.calificaciones enable row level security;
alter table public.evaluaciones enable row level security;
alter table public.evaluacion_detalle enable row level security;
alter table public.analisis_ocupacional enable row level security;
alter table public.planes_mejoramiento enable row level security;
alter table public.calificacion_funciones enable row level security;
alter table public.competencias enable row level security;
alter table public.evaluacion_comportamientos enable row level security;
alter table public.comportamiento_detalle enable row level security;

-- ---------------------------------------------------------------------
-- 6. POLITICAS RLS
--
-- Las paginas HTML actuales usan la anon key de Supabase desde el cliente.
-- Por eso se permite acceso anon a las operaciones que la app ejecuta.
-- Para produccion con usuarios reales, conviene reemplazar estas politicas
-- por reglas ligadas a auth.uid() o RPCs con token de empresa.
-- ---------------------------------------------------------------------

create policy "authenticated_empresas_all" on public.empresas
  for all to authenticated using (true) with check (true);
create policy "anon_empresas_all" on public.empresas
  for all to anon using (true) with check (true);

create policy "authenticated_cargos_all" on public.cargos
  for all to authenticated using (true) with check (true);
create policy "anon_cargos_all" on public.cargos
  for all to anon using (true) with check (true);

create policy "authenticated_funciones_all" on public.funciones
  for all to authenticated using (true) with check (true);
create policy "anon_funciones_all" on public.funciones
  for all to anon using (true) with check (true);

create policy "authenticated_calificaciones_all" on public.calificaciones
  for all to authenticated using (true) with check (true);
create policy "anon_calificaciones_all" on public.calificaciones
  for all to anon using (true) with check (true);

create policy "authenticated_evaluaciones_all" on public.evaluaciones
  for all to authenticated using (true) with check (true);
create policy "anon_evaluaciones_all" on public.evaluaciones
  for all to anon using (true) with check (true);

create policy "authenticated_eval_detalle_all" on public.evaluacion_detalle
  for all to authenticated using (true) with check (true);
create policy "anon_eval_detalle_all" on public.evaluacion_detalle
  for all to anon using (true) with check (true);

create policy "authenticated_ao_all" on public.analisis_ocupacional
  for all to authenticated using (true) with check (true);
create policy "anon_ao_all" on public.analisis_ocupacional
  for all to anon using (true) with check (true);

create policy "authenticated_pm_all" on public.planes_mejoramiento
  for all to authenticated using (true) with check (true);
create policy "anon_pm_all" on public.planes_mejoramiento
  for all to anon using (true) with check (true);

create policy "authenticated_calificacion_funciones_all" on public.calificacion_funciones
  for all to authenticated using (true) with check (true);
create policy "anon_calificacion_funciones_all" on public.calificacion_funciones
  for all to anon using (true) with check (true);

create policy "authenticated_competencias_all" on public.competencias
  for all to authenticated using (true) with check (true);
create policy "anon_competencias_all" on public.competencias
  for all to anon using (true) with check (true);

create policy "authenticated_eval_comportamientos_all" on public.evaluacion_comportamientos
  for all to authenticated using (true) with check (true);
create policy "anon_eval_comportamientos_all" on public.evaluacion_comportamientos
  for all to anon using (true) with check (true);

create policy "authenticated_comportamiento_detalle_all" on public.comportamiento_detalle
  for all to authenticated using (true) with check (true);
create policy "anon_comportamiento_detalle_all" on public.comportamiento_detalle
  for all to anon using (true) with check (true);

-- ---------------------------------------------------------------------
-- 7. VISTAS AUXILIARES
-- ---------------------------------------------------------------------

create or replace view public.v_evaluaciones_completo as
select
  ev.id,
  ev.created_at,
  ev.fecha,
  ev.tipo,
  ev.nombre_empleado,
  ev.nombre_evaluador,
  ev.promedio,
  ev.promedio_auto,
  ev.nivel_desempeno,
  ev.funciones_priorizadas,
  ev.autoevaluacion_id,
  em.id         as empresa_id,
  em.nombre     as empresa_nombre,
  em.ciudad     as empresa_ciudad,
  ca.id         as cargo_id,
  ca.nombre     as cargo_nombre,
  ca.departamento
from public.evaluaciones ev
left join public.empresas em on em.id = ev.empresa_id
left join public.cargos ca on ca.id = ev.cargo_id;

create or replace view public.v_kpis as
select
  (select count(*) from public.empresas) as total_empresas,
  (select count(*) from public.evaluaciones) as total_evaluaciones,
  (select count(*) from public.cargos where es_global = false) as total_cargos_custom,
  (select count(*) from public.calificacion_funciones) as total_calificaciones_funciones,
  (select count(*) from public.evaluacion_comportamientos) as total_evaluaciones_comportamientos,
  (select round(avg(promedio), 2) from public.evaluaciones where promedio is not null) as promedio_global;

create or replace view public.v_analisis_ocupacional as
select
  ao.id,
  ao.created_at,
  ao.nombre_empleado,
  ao.fecha_contrato,
  ao.horario,
  ao.nivel_educacion,
  ao.jefe_inmediato,
  ao.cargo_jefe,
  ao.personas_cargo,
  ao.lugar_trabajo,
  ao.herramientas,
  ao.observaciones,
  em.id     as empresa_id,
  em.nombre as empresa_nombre,
  ca.id     as cargo_id,
  ca.nombre as cargo_nombre
from public.analisis_ocupacional ao
left join public.empresas em on em.id = ao.empresa_id
left join public.cargos ca on ca.id = ao.cargo_id;

create or replace view public.v_planes_mejoramiento as
select
  pm.id,
  pm.tipo,
  pm.analisis,
  pm.acciones,
  pm.created_at,
  pm.updated_at,
  ev.id               as evaluacion_id,
  ev.nombre_empleado,
  ev.nombre_evaluador,
  ev.promedio,
  ev.nivel_desempeno,
  em.id               as empresa_id,
  em.nombre           as empresa_nombre,
  ca.id               as cargo_id,
  ca.nombre           as cargo_nombre
from public.planes_mejoramiento pm
join public.evaluaciones ev on ev.id = pm.evaluacion_id
left join public.empresas em on em.id = ev.empresa_id
left join public.cargos ca on ca.id = ev.cargo_id;

create or replace view public.v_calificacion_funciones as
select
  cf.id,
  cf.created_at,
  cf.empleado_nombre,
  cf.evaluador_nombre,
  cf.rol,
  cf.calificaciones,
  em.id as empresa_id,
  em.nombre as empresa_nombre,
  ca.id as cargo_id,
  coalesce(cf.cargo_nombre, ca.nombre) as cargo_nombre
from public.calificacion_funciones cf
join public.empresas em on em.id = cf.empresa_id
left join public.cargos ca on ca.id = cf.cargo_id;

create or replace view public.v_evaluacion_comportamientos as
select
  ec.id,
  ec.created_at,
  ec.empleado_nombre,
  ec.evaluador_nombre,
  ec.rol,
  ec.promedio,
  em.id as empresa_id,
  em.nombre as empresa_nombre
from public.evaluacion_comportamientos ec
join public.empresas em on em.id = ec.empresa_id;

-- ---------------------------------------------------------------------
-- 8. FUNCIONES HELPER
-- ---------------------------------------------------------------------

create or replace function public.get_empresa_by_token(p_token text)
returns table (
  id uuid,
  nombre text,
  ruc text,
  ciudad text,
  sector text,
  responsable text,
  cargo_responsable text,
  email_contacto text,
  token_acceso text,
  created_at timestamptz
)
language sql
security definer
set search_path = public
as $$
  select
    e.id,
    e.nombre,
    e.ruc,
    e.ciudad,
    e.sector,
    e.responsable,
    e.cargo_responsable,
    e.email_contacto,
    e.token_acceso,
    e.created_at
  from public.empresas e
  where e.token_acceso = p_token
  limit 1;
$$;

create or replace function public.get_cargos_empresa(p_empresa_id uuid)
returns table (
  id uuid,
  empresa_id uuid,
  nombre text,
  departamento text,
  es_global boolean,
  cargo_key text,
  calificador text,
  created_at timestamptz
)
language sql
security definer
set search_path = public
as $$
  select
    c.id,
    c.empresa_id,
    c.nombre,
    c.departamento,
    c.es_global,
    c.cargo_key,
    c.calificador,
    c.created_at
  from public.cargos c
  where c.empresa_id = p_empresa_id or c.es_global = true
  order by c.es_global desc, c.nombre;
$$;

create or replace function public.get_plan_by_evaluacion(p_evaluacion_id uuid)
returns table (
  id uuid,
  evaluacion_id uuid,
  tipo text,
  analisis text,
  acciones jsonb,
  created_at timestamptz,
  updated_at timestamptz
)
language sql
security definer
set search_path = public
as $$
  select
    pm.id,
    pm.evaluacion_id,
    pm.tipo,
    pm.analisis,
    pm.acciones,
    pm.created_at,
    pm.updated_at
  from public.planes_mejoramiento pm
  where pm.evaluacion_id = p_evaluacion_id
  limit 1;
$$;

-- ---------------------------------------------------------------------
-- 9. GRANTS
-- ---------------------------------------------------------------------

grant usage on schema public to anon, authenticated;

grant select, insert, update, delete on all tables in schema public to anon, authenticated;
grant usage, select on all sequences in schema public to anon, authenticated;
grant execute on all functions in schema public to anon, authenticated;

grant select on public.v_evaluaciones_completo to anon, authenticated;
grant select on public.v_kpis to anon, authenticated;
grant select on public.v_analisis_ocupacional to anon, authenticated;
grant select on public.v_planes_mejoramiento to anon, authenticated;
grant select on public.v_calificacion_funciones to anon, authenticated;
grant select on public.v_evaluacion_comportamientos to anon, authenticated;
