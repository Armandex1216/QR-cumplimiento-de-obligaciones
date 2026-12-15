-- RLS en todas las tablas ds024_ y buckets privados.
--
-- Modelo de acceso:
--  · App de campo (Supervisor, Colaborador, Auditor): NO accede a las tablas directamente.
--    Todo pasa por Edge Functions (campo-login, paquete-offline, sync-registro), que validan
--    DNI + PIN o el token de sesión y usan la service_role en el servidor.
--  · Panel web: usuarios de Supabase Auth con perfil en ds024_perfiles_panel
--    (admin, seguridad, jefe_area). Jefe de área solo ve su área.
--  · anon: sin acceso a ninguna tabla.

create or replace function public.ds024_rol_panel()
returns text language sql stable security definer set search_path = '' as $$
  select rol from public.ds024_perfiles_panel where user_id = auth.uid()
$$;

create or replace function public.ds024_area_panel()
returns uuid language sql stable security definer set search_path = '' as $$
  select area_id from public.ds024_perfiles_panel where user_id = auth.uid()
$$;

create or replace function public.ds024_es_gestor()
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce(public.ds024_rol_panel() in ('admin', 'seguridad'), false)
$$;

create or replace function public.ds024_ve_area(p_area uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select public.ds024_es_gestor()
      or (public.ds024_rol_panel() = 'jefe_area' and public.ds024_area_panel() = p_area)
$$;

revoke all on function public.ds024_rol_panel(), public.ds024_area_panel(), public.ds024_es_gestor(),
  public.ds024_ve_area(uuid) from public, anon;
grant execute on function public.ds024_rol_panel(), public.ds024_area_panel(), public.ds024_es_gestor(),
  public.ds024_ve_area(uuid) to authenticated;

-- Activar RLS y quitar todo a anon en cada tabla ds024_
do $$
declare t text;
begin
  for t in select tablename from pg_tables where schemaname = 'public' and tablename like 'ds024\_%' loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon', t);
  end loop;
end $$;

-- Catálogos: lectura para usuarios del panel, escritura para Admin/Seguridad
do $$
declare t text;
begin
  foreach t in array array['ds024_obligaciones', 'ds024_areas', 'ds024_zonas', 'ds024_matriz_versiones', 'ds024_items',
    'ds024_padron_versiones', 'ds024_pets', 'ds024_capacitaciones', 'ds024_peligros', 'ds024_acciones_inmediatas',
    'ds024_configuracion'] loop
    execute format('create policy "panel lee" on public.%I for select to authenticated using (public.ds024_rol_panel() is not null)', t);
    execute format('create policy "gestor escribe" on public.%I for all to authenticated using (public.ds024_es_gestor()) with check (public.ds024_es_gestor())', t);
  end loop;
end $$;

-- Padrón: el hash y la sal del PIN nunca se exponen por la API
revoke select on public.ds024_trabajadores from authenticated;
grant select (id, dni, codigo, nombre, area_id, rol, es_auditor, supervisor_id, intentos_fallidos, bloqueado_hasta,
  activo, creado_en) on public.ds024_trabajadores to authenticated;
create policy "panel lee padrón" on public.ds024_trabajadores for select to authenticated using (public.ds024_ve_area(area_id));
create policy "gestor escribe padrón" on public.ds024_trabajadores for all to authenticated
  using (public.ds024_es_gestor()) with check (public.ds024_es_gestor());

create policy "panel lee autorizaciones" on public.ds024_autorizaciones for select to authenticated using (
  exists (select 1 from public.ds024_trabajadores t where t.id = trabajador_id and public.ds024_ve_area(t.area_id)));
create policy "gestor escribe autorizaciones" on public.ds024_autorizaciones for all to authenticated
  using (public.ds024_es_gestor()) with check (public.ds024_es_gestor());

-- Perfiles del panel
create policy "ve su perfil" on public.ds024_perfiles_panel for select to authenticated
  using (user_id = auth.uid() or public.ds024_rol_panel() = 'admin');
create policy "admin gestiona perfiles" on public.ds024_perfiles_panel for all to authenticated
  using (public.ds024_rol_panel() = 'admin') with check (public.ds024_rol_panel() = 'admin');

-- Registros y su detalle: solo lectura desde el panel (se insertan vía Edge Function)
create policy "panel lee registros" on public.ds024_registros for select to authenticated using (public.ds024_ve_area(area_id));

do $$
declare t text;
begin
  foreach t in array array['ds024_respuestas', 'ds024_evidencias', 'ds024_charlas', 'ds024_iperc'] loop
    execute format('create policy "panel lee" on public.%I for select to authenticated using (exists (
      select 1 from public.ds024_registros r where r.uuid = registro_uuid and public.ds024_ve_area(r.area_id)))', t);
  end loop;
end $$;

create policy "panel lee asistentes" on public.ds024_charla_asistentes for select to authenticated using (exists (
  select 1 from public.ds024_charlas c join public.ds024_registros r on r.uuid = c.registro_uuid
  where c.id = charla_id and public.ds024_ve_area(r.area_id)));

-- Seguimiento: reportes, hallazgos, alertas, auditorías
do $$
declare t text;
begin
  foreach t in array array['ds024_reportes', 'ds024_hallazgos', 'ds024_alertas'] loop
    execute format('create policy "panel lee" on public.%I for select to authenticated using (public.ds024_ve_area(area_id))', t);
    execute format('create policy "panel actualiza" on public.%I for update to authenticated using (public.ds024_ve_area(area_id)) with check (public.ds024_ve_area(area_id))', t);
  end loop;
end $$;

create policy "panel lee periódicos" on public.ds024_cumplimiento_periodico for select to authenticated using (public.ds024_ve_area(area_id));

create policy "panel lee auditorías" on public.ds024_auditorias for select to authenticated using (exists (
  select 1 from public.ds024_registros r where r.uuid = registro_auditado_uuid and public.ds024_ve_area(r.area_id)));
create policy "gestor gestiona auditorías" on public.ds024_auditorias for all to authenticated
  using (public.ds024_es_gestor()) with check (public.ds024_es_gestor());

-- ds024_sesiones_campo: sin políticas (solo service_role)

-- ── Storage: buckets privados, URLs firmadas ────────────────────────────────
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values
  ('ds024-evidencias', 'ds024-evidencias', false, 5242880, array['image/jpeg']),
  ('ds024-firmas', 'ds024-firmas', false, 1048576, array['image/png'])
on conflict (id) do nothing;

create policy "ds024 panel lee evidencias y firmas" on storage.objects for select to authenticated
  using (bucket_id in ('ds024-evidencias', 'ds024-firmas') and public.ds024_rol_panel() is not null);
-- Las subidas desde el celular usan URLs firmadas emitidas por la Edge Function sync-registro.
