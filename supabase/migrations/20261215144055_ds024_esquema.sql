-- Cumplimiento DS 024-2016-EM (Art. 38 y 44) · Esquema base
-- Todas las tablas llevan el prefijo ds024_ para convivir con otras apps del mismo proyecto.

create extension if not exists pgcrypto with schema extensions;

-- ── Catálogos y configuración ────────────────────────────────────────────────

create table public.ds024_obligaciones (
  codigo text primary key check (codigo ~ '^[ST][0-9]+$'),
  rol text not null check (rol in ('supervisor', 'colaborador')),
  nombre text not null,
  articulo text not null
);

create table public.ds024_areas (
  id uuid primary key default gen_random_uuid(),
  codigo text not null unique check (codigo ~ '^[A-Z0-9-]+$'),
  nombre text not null,
  tipo text not null check (tipo in ('oficina', 'operativa')),
  oculta_s7_t3 boolean not null default false,
  gps_requerido boolean not null default false,
  lat double precision,
  lng double precision,
  radio_m integer default 200,
  turno_inicio time,
  turno_fin time,
  area_padre_id uuid references public.ds024_areas (id),
  fase smallint not null default 1,
  activo boolean not null default true,
  creado_en timestamptz not null default now()
);

create table public.ds024_zonas (
  id uuid primary key default gen_random_uuid(),
  area_id uuid not null references public.ds024_areas (id) on delete cascade,
  codigo text not null check (codigo ~ '^[A-Z0-9-]+$'),
  nombre text not null,
  activo boolean not null default true,
  unique (area_id, codigo)
);

create table public.ds024_matriz_versiones (
  version integer primary key,
  nota text,
  publicada boolean not null default false,
  creado_por uuid references auth.users (id),
  creado_en timestamptz not null default now()
);

create table public.ds024_items (
  codigo text not null,
  version integer not null references public.ds024_matriz_versiones (version) on delete cascade,
  area_ref text not null, -- 'BASE' | 'OFICINAS' | código de área
  zona_codigo text,
  rol text not null check (rol in ('supervisor', 'colaborador')),
  obligacion_codigo text not null references public.ds024_obligaciones (codigo),
  articulo text not null,
  texto text not null,
  evidencia_tipo text not null check (evidencia_tipo in ('Foto', 'Dato', 'Selección', 'Formulario', 'Automático', 'Ninguna')),
  evidencia_detalle text,
  frecuencia text not null check (frecuencia in ('Diaria', 'Semanal', 'Mensual', 'Al salir a campo', 'Al operar', 'Al usar',
    'Al manipular', 'Al intervenir', 'Cuando ocurra', 'Según programa')),
  permite_na boolean not null default false,
  orden integer not null default 0,
  primary key (codigo, version)
);
create index on public.ds024_items (version, area_ref);

create table public.ds024_padron_versiones (
  version serial primary key,
  nota text,
  creado_en timestamptz not null default now()
);

create table public.ds024_trabajadores (
  id uuid primary key default gen_random_uuid(),
  dni text not null unique check (dni ~ '^[0-9A-Z]{6,12}$'),
  codigo text unique,
  nombre text not null,
  area_id uuid not null references public.ds024_areas (id),
  rol text not null check (rol in ('supervisor', 'colaborador')),
  es_auditor boolean not null default false,
  supervisor_id uuid references public.ds024_trabajadores (id),
  pin_hash text,
  pin_salt text,
  pin_iter integer not null default 100000,
  intentos_fallidos integer not null default 0,
  bloqueado_hasta timestamptz,
  activo boolean not null default true,
  creado_en timestamptz not null default now()
);
create index on public.ds024_trabajadores (area_id);

create table public.ds024_autorizaciones (
  id uuid primary key default gen_random_uuid(),
  trabajador_id uuid not null references public.ds024_trabajadores (id) on delete cascade,
  equipo text not null,
  numero text not null unique,
  vence date not null,
  activo boolean not null default true
);

create table public.ds024_pets (
  id uuid primary key default gen_random_uuid(),
  area_id uuid references public.ds024_areas (id) on delete cascade,
  codigo text not null,
  nombre text not null,
  activo boolean not null default true
);

create table public.ds024_capacitaciones (
  id uuid primary key default gen_random_uuid(),
  area_id uuid not null references public.ds024_areas (id) on delete cascade,
  fecha date not null,
  tema text not null
);
create index on public.ds024_capacitaciones (area_id, fecha);

create table public.ds024_peligros (
  id serial primary key,
  nombre text not null unique,
  activo boolean not null default true
);

create table public.ds024_acciones_inmediatas (
  id serial primary key,
  nombre text not null unique,
  activo boolean not null default true
);

create table public.ds024_configuracion (
  clave text primary key,
  valor jsonb not null,
  descripcion text
);

-- Usuarios del panel web (Fase 2): Admin, Seguridad, Jefe de área
create table public.ds024_perfiles_panel (
  user_id uuid primary key references auth.users (id) on delete cascade,
  rol text not null check (rol in ('admin', 'seguridad', 'jefe_area')),
  area_id uuid references public.ds024_areas (id),
  nombre text
);

-- Sesiones de la app de campo: se crean al primer ingreso en línea de cada persona en un celular
create table public.ds024_sesiones_campo (
  id uuid primary key default gen_random_uuid(),
  trabajador_id uuid not null references public.ds024_trabajadores (id) on delete cascade,
  token_hash text not null unique,
  creada_en timestamptz not null default now(),
  ultima_vez timestamptz not null default now(),
  revocada boolean not null default false
);

-- ── Registros de campo ──────────────────────────────────────────────────────

create table public.ds024_registros (
  uuid uuid primary key, -- generado en el celular: la sincronización es idempotente
  area_id uuid not null references public.ds024_areas (id),
  zona_id uuid references public.ds024_zonas (id),
  rol text not null check (rol in ('supervisor', 'colaborador', 'auditor')),
  modo text not null default 'normal' check (modo in ('normal', 'auditoria')),
  registro_auditado_uuid uuid references public.ds024_registros (uuid),
  trabajador_id uuid not null references public.ds024_trabajadores (id),
  actividades_dia text[] not null default '{}',
  matriz_version integer not null,
  padron_version integer,
  inicio_llenado timestamptz not null,
  fin_llenado timestamptz not null,
  fecha_local date not null,
  fecha_recepcion timestamptz not null default now(),
  desfase_reloj_s integer,
  firma_path text,
  firma_subida boolean not null default false,
  gps jsonb,
  app_version text,
  creado_en timestamptz not null default now()
);
create index on public.ds024_registros (area_id, fecha_local);
create index on public.ds024_registros (trabajador_id, fecha_local);

create table public.ds024_respuestas (
  registro_uuid uuid not null references public.ds024_registros (uuid) on delete cascade,
  item_codigo text not null,
  obligacion_codigo text not null,
  articulo text not null,
  valor text not null check (valor in ('cumple', 'no_cumple', 'na')),
  comentario text,
  dato text,
  accion_inmediata text,
  auto boolean not null default false,
  primary key (registro_uuid, item_codigo)
);

create table public.ds024_evidencias (
  id uuid primary key,
  registro_uuid uuid not null references public.ds024_registros (uuid) on delete cascade,
  item_codigo text,
  foto_path text not null,
  sha256 text not null,
  phash text,
  tomada_en timestamptz not null,
  gps jsonb,
  subida boolean not null default false
);
create index on public.ds024_evidencias (sha256);
create index on public.ds024_evidencias (registro_uuid);

create table public.ds024_charlas (
  id uuid primary key default gen_random_uuid(),
  registro_uuid uuid not null unique references public.ds024_registros (uuid) on delete cascade,
  tema text not null
);

create table public.ds024_charla_asistentes (
  charla_id uuid not null references public.ds024_charlas (id) on delete cascade,
  trabajador_id uuid not null references public.ds024_trabajadores (id),
  primary key (charla_id, trabajador_id)
);

create table public.ds024_iperc (
  id uuid primary key default gen_random_uuid(),
  registro_uuid uuid not null unique references public.ds024_registros (uuid) on delete cascade,
  tarea text not null,
  peligros text[] not null default '{}',
  riesgo text not null check (riesgo in ('bajo', 'medio', 'alto')),
  controles text not null,
  supervisor_firmante_id uuid references public.ds024_trabajadores (id),
  firma_supervisor_path text,
  check (riesgo <> 'alto' or supervisor_firmante_id is not null)
);

create table public.ds024_reportes (
  id uuid primary key,
  registro_uuid uuid references public.ds024_registros (uuid) on delete cascade,
  trabajador_id uuid not null references public.ds024_trabajadores (id),
  area_id uuid not null references public.ds024_areas (id),
  zona_id uuid references public.ds024_zonas (id),
  tipo text not null check (tipo in ('acto', 'condicion', 'incidente')),
  descripcion text not null,
  evidencia_id uuid,
  accion text,
  responsable_id uuid references public.ds024_trabajadores (id),
  plazo date,
  estado text not null default 'pendiente' check (estado in ('pendiente', 'asignado', 'cerrado', 'vencido')),
  creado_en timestamptz not null default now()
);

create table public.ds024_hallazgos (
  id uuid primary key default gen_random_uuid(),
  origen text not null check (origen in ('registro', 'auditoria')),
  registro_uuid uuid references public.ds024_registros (uuid) on delete cascade,
  item_codigo text,
  area_id uuid not null references public.ds024_areas (id),
  descripcion text,
  responsable_id uuid references public.ds024_trabajadores (id),
  plazo date,
  estado text not null default 'abierto' check (estado in ('abierto', 'en_proceso', 'cerrado')),
  foto_cierre_path text,
  cerrado_en timestamptz,
  cerrado_por uuid,
  creado_en timestamptz not null default now(),
  constraint ds024_hallazgo_cierre_con_foto check (estado <> 'cerrado' or foto_cierre_path is not null),
  unique (registro_uuid, item_codigo)
);

create table public.ds024_auditorias (
  id uuid primary key default gen_random_uuid(),
  registro_auditado_uuid uuid not null references public.ds024_registros (uuid),
  registro_auditoria_uuid uuid unique references public.ds024_registros (uuid),
  auditor_id uuid references public.ds024_trabajadores (id),
  estado text not null default 'sorteada' check (estado in ('sorteada', 'realizada')),
  coincidencia_pct numeric(5, 2),
  creado_en timestamptz not null default now()
);

create table public.ds024_alertas (
  id uuid primary key default gen_random_uuid(),
  tipo text not null,
  area_id uuid references public.ds024_areas (id),
  trabajador_id uuid references public.ds024_trabajadores (id),
  registro_uuid uuid references public.ds024_registros (uuid) on delete cascade,
  detalle jsonb not null default '{}',
  estado text not null default 'abierta' check (estado in ('abierta', 'revisada', 'descartada')),
  clave_unica text not null unique,
  creada_en timestamptz not null default now()
);

-- Ítems semanales/mensuales ya cubiertos por alguien en el área (regla "desaparece para los demás")
create table public.ds024_cumplimiento_periodico (
  item_codigo text not null,
  area_id uuid not null references public.ds024_areas (id),
  periodo text not null, -- 2026-W51 | 2026-12
  registro_uuid uuid not null references public.ds024_registros (uuid) on delete cascade,
  trabajador_id uuid not null references public.ds024_trabajadores (id),
  creado_en timestamptz not null default now(),
  primary key (item_codigo, area_id, periodo)
);
