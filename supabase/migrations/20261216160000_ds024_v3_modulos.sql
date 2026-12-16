-- v3: cinco módulos por área (Orden y limpieza, Inspección, VEO, IP, EPP) + IPERC continuo para trabajadores,
-- desviaciones con plazo y levantamiento, y cuotas semanales por categoría de cargo.
-- Todo pasa por Edge Functions con service_role (la app de campo no toca tablas) y el panel usa eval_pin_ok.

-- ── Áreas: entorno de trabajo (define qué variante de checklist aplica) ────────────
alter table public.ds024_areas add column if not exists entorno text not null default 'oficina'
  check (entorno in ('oficina', 'mina', 'planta', 'taller', 'almacen', 'campo', 'cantera', 'campamento'));
alter table public.ds024_areas add column if not exists orden int not null default 100;

-- ── Personas: cargo y categoría de cuota ────────────────────────────────────────────
alter table public.ds024_trabajadores add column if not exists cargo text;
alter table public.ds024_trabajadores add column if not exists categoria text not null default 'trabajador'
  check (categoria in ('campo', 'lider', 'trabajador'));
update public.ds024_trabajadores set categoria = case when rol = 'supervisor' then 'campo' else 'trabajador' end
where cargo is null;

create table if not exists public.ds024_cargos (
  nombre text primary key,
  categoria text not null check (categoria in ('campo', 'lider', 'trabajador')),
  orden int not null default 100
);

-- ── Banco de ítems por módulo ──────────────────────────────────────────────────────
-- alcance: 'GENERAL' | 'entorno:<entorno>' | 'area:<código>'; para: quién lo ve
create table if not exists public.ds024_m_items (
  codigo text primary key,
  modulo text not null check (modulo in ('OL', 'INSP', 'VEO', 'EPP')),
  alcance text not null,
  para text not null default 'todos' check (para in ('todos', 'supervisor', 'trabajador')),
  texto text not null,
  criticidad text not null default 'media' check (criticidad in ('alta', 'media', 'baja')),
  referencia text,
  orden int not null default 0,
  activo boolean not null default true
);

-- ── Procedimientos (VEO): pasos clave + banco de preguntas ─────────────────────────
create table if not exists public.ds024_m_procedimientos (
  id uuid primary key default gen_random_uuid(),
  codigo text not null unique,
  nombre text not null,
  version text,
  areas text[] not null default '{}',     -- códigos de área donde aplica ({} = todas)
  pasos jsonb not null default '[]',      -- ["paso 1", ...] máx. 10
  preguntas jsonb not null default '[]',  -- [{p, opciones:[a,b,c,d], correcta: 0..3}]
  activo boolean not null default true,
  actualizado_en timestamptz not null default now()
);

-- ── Registros de módulo (uno por checklist llenado) ────────────────────────────────
create table if not exists public.ds024_m_registros (
  uuid uuid primary key,
  trabajador_id uuid not null references public.ds024_trabajadores(id),
  area_id uuid not null references public.ds024_areas(id),
  modulo text not null check (modulo in ('OL', 'INSP', 'VEO', 'IP', 'EPP', 'IPERC')),
  categoria text not null,
  iniciado_en timestamptz not null,
  terminado_en timestamptz not null,
  reloj_envio timestamptz,
  recibido_en timestamptz not null default now(),
  fecha_local date not null,
  semana text not null,                       -- 'IYYY-WIW' (lunes a domingo, hora de Lima)
  gps jsonb,
  total_items int not null default 0,
  cumple int not null default 0,
  no_cumple int not null default 0,
  no_aplica int not null default 0,
  puntaje_quiz numeric,
  datos jsonb not null default '{}',
  fotos jsonb not null default '[]',          -- [{id, path, subida}]
  app_version text
);
create index if not exists ds024_m_registros_sem on public.ds024_m_registros (semana, trabajador_id);
create index if not exists ds024_m_registros_area on public.ds024_m_registros (area_id, fecha_local);

-- ── Desviaciones y su levantamiento ───────────────────────────────────────────────
create table if not exists public.ds024_m_desviaciones (
  id uuid primary key,
  registro_uuid uuid not null references public.ds024_m_registros(uuid) on delete cascade,
  trabajador_id uuid not null references public.ds024_trabajadores(id),
  area_id uuid not null references public.ds024_areas(id),
  modulo text not null,
  item_codigo text,
  item_texto text not null,
  descripcion text not null,
  criticidad text not null default 'media' check (criticidad in ('alta', 'media', 'baja')),
  plazo timestamptz not null,
  foto_path text not null,
  foto_subida boolean not null default false,
  creado_en timestamptz not null,
  estado text not null default 'abierta' check (estado in ('abierta', 'levantada')),
  levantado_en timestamptz,
  levantado_por uuid references public.ds024_trabajadores(id),
  levantamiento_desc text,
  levantamiento_foto_path text,
  levantamiento_foto_subida boolean not null default false
);
create index if not exists ds024_m_desv_trab on public.ds024_m_desviaciones (trabajador_id, estado);
create index if not exists ds024_m_desv_area on public.ds024_m_desviaciones (area_id, estado);

-- RLS: sin acceso directo (solo service_role y funciones security definer)
alter table public.ds024_cargos enable row level security;
alter table public.ds024_m_items enable row level security;
alter table public.ds024_m_procedimientos enable row level security;
alter table public.ds024_m_registros enable row level security;
alter table public.ds024_m_desviaciones enable row level security;
revoke all on public.ds024_cargos, public.ds024_m_items, public.ds024_m_procedimientos,
  public.ds024_m_registros, public.ds024_m_desviaciones from anon, authenticated;

-- ── Configuración de cuotas y plazos ───────────────────────────────────────────────
insert into public.ds024_configuracion (clave, valor) values
  ('cuota_campo', '5'), ('cuota_lider', '3'), ('cuota_lider_min', '2'), ('cuota_trabajador', '5'),
  ('plazo_horas_alta', '24'), ('plazo_horas_media', '48'), ('plazo_horas_baja', '48')
on conflict (clave) do nothing;

create or replace function public.ds024_semana(p_ts timestamptz)
returns text language sql immutable set search_path = '' as $$
  select to_char((p_ts at time zone 'America/Lima')::date, 'IYYY-"S"IW')
$$;

-- ── Ingreso idempotente de un registro de módulo ───────────────────────────────────
/*
  p = { uuid, area_id, modulo, iniciado_en, terminado_en, reloj_envio, gps, app_version,
        total_items, cumple, no_cumple, no_aplica, puntaje_quiz, datos,
        fotos: [{id}],
        desviaciones: [{id, item_codigo, item_texto, descripcion, criticidad, plazo, foto_id, creado_en}] }
*/
create or replace function public.ds024_m_ingresar(p jsonb, p_trabajador uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_uuid uuid := (p->>'uuid')::uuid;
  v_ini timestamptz := (p->>'iniciado_en')::timestamptz;
  v_fin timestamptz := (p->>'terminado_en')::timestamptz;
  v_mod text := p->>'modulo';
  v_cat text;
  v_max_h numeric := public.ds024_config_num('plazo_horas_media', 48);
  d jsonb;
begin
  if exists (select 1 from public.ds024_m_registros where uuid = v_uuid) then
    if (select trabajador_id from public.ds024_m_registros where uuid = v_uuid) <> p_trabajador then
      raise exception 'El registro pertenece a otra persona' using errcode = '42501';
    end if;
    return public.ds024_m_faltantes(v_uuid) || jsonb_build_object('duplicado', true);
  end if;

  select categoria into v_cat from public.ds024_trabajadores where id = p_trabajador and activo;
  if v_cat is null then raise exception 'Persona no activa' using errcode = '42501'; end if;
  if v_mod not in ('OL', 'INSP', 'VEO', 'IP', 'EPP', 'IPERC') then raise exception 'Módulo inválido'; end if;
  if v_cat = 'trabajador' and v_mod in ('INSP', 'IP') then
    raise exception 'Este módulo es para supervisión' using errcode = '42501';
  end if;
  if v_cat <> 'trabajador' and v_mod = 'IPERC' then
    raise exception 'El IPERC continuo se registra como trabajador' using errcode = '42501';
  end if;
  if v_fin < v_ini or v_fin > now() + interval '10 minutes' then raise exception 'Horas de llenado inválidas'; end if;

  insert into public.ds024_m_registros (uuid, trabajador_id, area_id, modulo, categoria, iniciado_en, terminado_en,
    reloj_envio, fecha_local, semana, gps, total_items, cumple, no_cumple, no_aplica, puntaje_quiz, datos, fotos, app_version)
  values (v_uuid, p_trabajador, (p->>'area_id')::uuid, v_mod, v_cat, v_ini, v_fin,
    (p->>'reloj_envio')::timestamptz, (v_fin at time zone 'America/Lima')::date, public.ds024_semana(v_fin),
    p->'gps', coalesce((p->>'total_items')::int, 0), coalesce((p->>'cumple')::int, 0),
    coalesce((p->>'no_cumple')::int, 0), coalesce((p->>'no_aplica')::int, 0), (p->>'puntaje_quiz')::numeric,
    coalesce(p->'datos', '{}'),
    coalesce((select jsonb_agg(jsonb_build_object('id', f->>'id', 'path', 'm/' || v_uuid || '/' || (f->>'id') || '.jpg', 'subida', false))
              from jsonb_array_elements(coalesce(p->'fotos', '[]')) f), '[]'),
    p->>'app_version');

  for d in select * from jsonb_array_elements(coalesce(p->'desviaciones', '[]')) loop
    if coalesce(trim(d->>'descripcion'), '') = '' or d->>'foto_id' is null then
      raise exception 'Cada desviación necesita descripción y foto';
    end if;
    insert into public.ds024_m_desviaciones (id, registro_uuid, trabajador_id, area_id, modulo, item_codigo, item_texto,
      descripcion, criticidad, plazo, foto_path, creado_en)
    values ((d->>'id')::uuid, v_uuid, p_trabajador, (p->>'area_id')::uuid, v_mod, d->>'item_codigo', d->>'item_texto',
      d->>'descripcion', coalesce(d->>'criticidad', 'media'),
      -- el plazo lo fija la persona, con tope de 48 h desde que lo registró
      least((d->>'plazo')::timestamptz, (d->>'creado_en')::timestamptz + make_interval(hours => v_max_h::int)),
      'm/' || v_uuid || '/' || (d->>'foto_id') || '.jpg', (d->>'creado_en')::timestamptz)
    on conflict (id) do nothing;
  end loop;

  return public.ds024_m_faltantes(v_uuid) || jsonb_build_object('duplicado', false);
end $$;

create or replace function public.ds024_m_faltantes(p_uuid uuid)
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('uuid', p_uuid, 'fotos',
    coalesce((select jsonb_agg(jsonb_build_object('id', f->>'id', 'path', f->>'path'))
              from public.ds024_m_registros r, jsonb_array_elements(r.fotos) f
              where r.uuid = p_uuid and not (f->>'subida')::boolean), '[]'))
$$;

create or replace function public.ds024_m_confirmar(p_uuid uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
begin
  update public.ds024_m_registros r set fotos = (
    select coalesce(jsonb_agg(f || jsonb_build_object('subida',
      exists (select 1 from storage.objects o where o.bucket_id = 'ds024-evidencias' and o.name = f->>'path'))), '[]')
    from jsonb_array_elements(r.fotos) f)
  where r.uuid = p_uuid;
  update public.ds024_m_desviaciones d set foto_subida = true
  where d.registro_uuid = p_uuid and exists (select 1 from storage.objects o where o.bucket_id = 'ds024-evidencias' and o.name = d.foto_path);
  return public.ds024_m_faltantes(p_uuid);
end $$;

-- ── Levantamiento (lo hace quien reportó la desviación) ────────────────────────────
create or replace function public.ds024_m_levantar(p jsonb, p_trabajador uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_id uuid := (p->>'id')::uuid;
  v_path text := 'm/levantamientos/' || v_id || '.jpg';
  v public.ds024_m_desviaciones;
begin
  select * into v from public.ds024_m_desviaciones where id = v_id;
  if not found then raise exception 'Desviación no encontrada (aún no sincronizada)' using errcode = 'P0002'; end if;
  if v.trabajador_id <> p_trabajador then raise exception 'Solo quien la reportó puede levantarla' using errcode = '42501'; end if;
  if coalesce(trim(p->>'descripcion'), '') = '' then raise exception 'Describe cómo se levantó'; end if;
  if v.estado = 'abierta' then
    update public.ds024_m_desviaciones set estado = 'levantada', levantado_en = (p->>'levantado_en')::timestamptz,
      levantado_por = p_trabajador, levantamiento_desc = p->>'descripcion', levantamiento_foto_path = v_path
    where id = v_id;
  end if;
  return jsonb_build_object('id', v_id, 'path', v_path, 'subida',
    exists (select 1 from storage.objects o where o.bucket_id = 'ds024-evidencias' and o.name = v_path));
end $$;

create or replace function public.ds024_m_confirmar_levantamiento(p_id uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_ok boolean;
begin
  update public.ds024_m_desviaciones d set levantamiento_foto_subida =
    exists (select 1 from storage.objects o where o.bucket_id = 'ds024-evidencias' and o.name = d.levantamiento_foto_path)
  where id = p_id returning levantamiento_foto_subida into v_ok;
  return jsonb_build_object('id', p_id, 'subida', coalesce(v_ok, false));
end $$;

-- ── Lo que la app necesita del servidor para la persona (progreso y pendientes) ────
create or replace function public.ds024_m_mi_estado(p_trabajador uuid)
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'semana', public.ds024_semana(now()),
    'registros_semana', coalesce((select jsonb_agg(jsonb_build_object('uuid', r.uuid, 'modulo', r.modulo, 'area_id', r.area_id,
        'terminado_en', r.terminado_en)) from public.ds024_m_registros r
        where r.trabajador_id = p_trabajador and r.semana = public.ds024_semana(now())), '[]'),
    'desviaciones', coalesce((select jsonb_agg(jsonb_build_object('id', d.id, 'registro_uuid', d.registro_uuid, 'area_id', d.area_id,
        'modulo', d.modulo, 'item_texto', d.item_texto, 'descripcion', d.descripcion, 'criticidad', d.criticidad,
        'plazo', d.plazo, 'creado_en', d.creado_en, 'estado', d.estado, 'levantado_en', d.levantado_en,
        'levantamiento_desc', d.levantamiento_desc) order by d.plazo)
      from public.ds024_m_desviaciones d where d.trabajador_id = p_trabajador
        and (d.estado = 'abierta' or d.levantado_en > now() - interval '14 days')), '[]')
  )
$$;

revoke all on function public.ds024_m_ingresar(jsonb, uuid), public.ds024_m_faltantes(uuid), public.ds024_m_confirmar(uuid),
  public.ds024_m_levantar(jsonb, uuid), public.ds024_m_confirmar_levantamiento(uuid), public.ds024_m_mi_estado(uuid)
  from public, anon, authenticated;
grant execute on function public.ds024_m_ingresar(jsonb, uuid), public.ds024_m_faltantes(uuid), public.ds024_m_confirmar(uuid),
  public.ds024_m_levantar(jsonb, uuid), public.ds024_m_confirmar_levantamiento(uuid), public.ds024_m_mi_estado(uuid)
  to service_role;
