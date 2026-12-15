-- Ingreso idempotente de registros desde la app de campo + hallazgos y alertas inmediatas.
-- Solo la Edge Function sync-registro (service_role) puede ejecutar estas funciones.

alter table public.ds024_iperc add column firma_supervisor_subida boolean not null default false;

create or replace function public.ds024_config_num(p_clave text, p_defecto numeric)
returns numeric language sql stable set search_path = '' as $$
  select coalesce((select (valor #>> '{}')::numeric from public.ds024_configuracion where clave = p_clave), p_defecto)
$$;

create or replace function public.ds024_alerta(p_tipo text, p_area uuid, p_trabajador uuid, p_registro uuid,
  p_detalle jsonb, p_clave text)
returns void language sql set search_path = '' as $$
  insert into public.ds024_alertas (tipo, area_id, trabajador_id, registro_uuid, detalle, clave_unica)
  values (p_tipo, p_area, p_trabajador, p_registro, coalesce(p_detalle, '{}'), p_clave)
  on conflict (clave_unica) do nothing
$$;

-- Devuelve qué archivos faltan subir para un registro
create or replace function public.ds024_faltantes(p_uuid uuid)
returns jsonb language sql stable set search_path = '' as $$
  select jsonb_build_object(
    'uuid', p_uuid,
    'evidencias', coalesce((select jsonb_agg(jsonb_build_object('id', e.id, 'path', e.foto_path))
                            from public.ds024_evidencias e where e.registro_uuid = p_uuid and not e.subida), '[]'),
    'firma', (select case when r.firma_path is not null and not r.firma_subida then r.firma_path end
              from public.ds024_registros r where r.uuid = p_uuid),
    'firma_supervisor', (select case when i.firma_supervisor_path is not null and not i.firma_supervisor_subida
                                     then i.firma_supervisor_path end
                         from public.ds024_iperc i where i.registro_uuid = p_uuid)
  )
$$;

/*
  p (jsonb) = {
    uuid, area_id, zona_id, rol, modo, registro_auditado_uuid, trabajador_id, actividades_dia[],
    matriz_version, padron_version, inicio_llenado, fin_llenado, fecha_local, reloj_envio, gps, app_version,
    tiene_firma,
    respuestas: [{item_codigo, obligacion_codigo, articulo, valor, comentario, dato, accion_inmediata, auto}],
    evidencias: [{id, item_codigo, sha256, phash, tomada_en, gps}],
    periodicos: [{item_codigo, periodo}],
    charla: {tema, asistentes: [uuid]} | null,
    iperc: {tarea, peligros[], riesgo, controles, supervisor_firmante_id, tiene_firma_supervisor} | null,
    reportes: [{id, tipo, descripcion, evidencia_id}]
  }
*/
create or replace function public.ds024_ingresar_registro(p jsonb, p_trabajador uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_uuid uuid := (p->>'uuid')::uuid;
  v_area uuid := (p->>'area_id')::uuid;
  v_inicio timestamptz := (p->>'inicio_llenado')::timestamptz;
  v_fin timestamptz := (p->>'fin_llenado')::timestamptz;
  v_fecha date := (p->>'fecha_local')::date;
  v_desfase integer;
  v_responsable uuid;
  v_charla uuid;
  v_n_items integer;
  r jsonb;
begin
  if v_uuid is null or v_area is null then
    raise exception 'registro incompleto' using errcode = '22023';
  end if;
  if (p->>'trabajador_id')::uuid is distinct from p_trabajador then
    raise exception 'el registro no pertenece a la sesión' using errcode = '42501';
  end if;

  -- Idempotencia: si ya llegó, solo informa qué falta subir
  if exists (select 1 from public.ds024_registros where uuid = v_uuid) then
    return public.ds024_faltantes(v_uuid) || jsonb_build_object('duplicado', true);
  end if;

  v_desfase := case when p ? 'reloj_envio'
    then round(extract(epoch from (now() - (p->>'reloj_envio')::timestamptz)))::integer end;

  insert into public.ds024_registros (uuid, area_id, zona_id, rol, modo, registro_auditado_uuid, trabajador_id,
    actividades_dia, matriz_version, padron_version, inicio_llenado, fin_llenado, fecha_local, desfase_reloj_s,
    firma_path, gps, app_version)
  values (v_uuid, v_area, nullif(p->>'zona_id', '')::uuid, p->>'rol', coalesce(p->>'modo', 'normal'),
    nullif(p->>'registro_auditado_uuid', '')::uuid, p_trabajador,
    coalesce(array(select jsonb_array_elements_text(p->'actividades_dia')), '{}'),
    (p->>'matriz_version')::integer, nullif(p->>'padron_version', '')::integer, v_inicio, v_fin, v_fecha, v_desfase,
    case when coalesce((p->>'tiene_firma')::boolean, false) then v_uuid::text || '.png' end,
    p->'gps', p->>'app_version');

  insert into public.ds024_respuestas (registro_uuid, item_codigo, obligacion_codigo, articulo, valor, comentario,
    dato, accion_inmediata, auto)
  select v_uuid, x->>'item_codigo', x->>'obligacion_codigo', x->>'articulo', x->>'valor', nullif(x->>'comentario', ''),
    nullif(x->>'dato', ''), nullif(x->>'accion_inmediata', ''), coalesce((x->>'auto')::boolean, false)
  from jsonb_array_elements(coalesce(p->'respuestas', '[]')) x;

  insert into public.ds024_evidencias (id, registro_uuid, item_codigo, foto_path, sha256, phash, tomada_en, gps)
  select (x->>'id')::uuid, v_uuid, nullif(x->>'item_codigo', ''), v_uuid::text || '/' || (x->>'id') || '.jpg',
    x->>'sha256', x->>'phash', (x->>'tomada_en')::timestamptz, x->'gps'
  from jsonb_array_elements(coalesce(p->'evidencias', '[]')) x;

  insert into public.ds024_cumplimiento_periodico (item_codigo, area_id, periodo, registro_uuid, trabajador_id)
  select x->>'item_codigo', v_area, x->>'periodo', v_uuid, p_trabajador
  from jsonb_array_elements(coalesce(p->'periodicos', '[]')) x
  on conflict do nothing;

  if jsonb_typeof(p->'charla') = 'object' then
    insert into public.ds024_charlas (registro_uuid, tema) values (v_uuid, p->'charla'->>'tema') returning id into v_charla;
    insert into public.ds024_charla_asistentes (charla_id, trabajador_id)
    select v_charla, a::uuid from jsonb_array_elements_text(coalesce(p->'charla'->'asistentes', '[]')) a
    on conflict do nothing;
  end if;

  if jsonb_typeof(p->'iperc') = 'object' then
    insert into public.ds024_iperc (registro_uuid, tarea, peligros, riesgo, controles, supervisor_firmante_id,
      firma_supervisor_path)
    values (v_uuid, p->'iperc'->>'tarea', coalesce(array(select jsonb_array_elements_text(p->'iperc'->'peligros')), '{}'),
      p->'iperc'->>'riesgo', p->'iperc'->>'controles', nullif(p->'iperc'->>'supervisor_firmante_id', '')::uuid,
      case when coalesce((p->'iperc'->>'tiene_firma_supervisor')::boolean, false)
           then v_uuid::text || '-supervisor.png' end);
  end if;

  insert into public.ds024_reportes (id, registro_uuid, trabajador_id, area_id, zona_id, tipo, descripcion, evidencia_id)
  select (x->>'id')::uuid, v_uuid, p_trabajador, v_area, nullif(p->>'zona_id', '')::uuid, x->>'tipo', x->>'descripcion',
    nullif(x->>'evidencia_id', '')::uuid
  from jsonb_array_elements(coalesce(p->'reportes', '[]')) x
  on conflict (id) do nothing;

  -- Hallazgo por cada ❌ (responsable: supervisor del trabajador, o él mismo si es supervisor)
  select coalesce(t.supervisor_id, case when t.rol = 'supervisor' then t.id end) into v_responsable
  from public.ds024_trabajadores t where t.id = p_trabajador;

  insert into public.ds024_hallazgos (origen, registro_uuid, item_codigo, area_id, descripcion, responsable_id, plazo)
  select case when p->>'modo' = 'auditoria' then 'auditoria' else 'registro' end, v_uuid, x->>'item_codigo', v_area,
    coalesce(nullif(x->>'comentario', ''), 'No cumple'), v_responsable,
    v_fecha + public.ds024_config_num('plazo_hallazgo_dias', 7)::integer
  from jsonb_array_elements(coalesce(p->'respuestas', '[]')) x
  where x->>'valor' = 'no_cumple'
  on conflict do nothing;

  -- ── Alertas inmediatas ──
  -- T3: autorización inválida o vencida (marcada ❌ automático en el celular)
  for r in select x from jsonb_array_elements(coalesce(p->'respuestas', '[]')) x
           where coalesce((x->>'auto')::boolean, false) and x->>'valor' = 'no_cumple' loop
    perform public.ds024_alerta('autorizacion_invalida', v_area, p_trabajador, v_uuid,
      jsonb_build_object('item', r->>'item_codigo', 'numero', r->>'dato', 'motivo', r->>'comentario',
        'supervisor_id', v_responsable),
      'autorizacion_invalida:' || v_uuid || ':' || (r->>'item_codigo'));
  end loop;

  -- Llenado demasiado rápido
  select count(*) into v_n_items from jsonb_array_elements(coalesce(p->'respuestas', '[]'));
  if v_n_items > 0 and extract(epoch from (v_fin - v_inicio)) / v_n_items < public.ds024_config_num('seg_min_por_item', 4) then
    perform public.ds024_alerta('llenado_rapido', v_area, p_trabajador, v_uuid,
      jsonb_build_object('segundos', round(extract(epoch from (v_fin - v_inicio))), 'items', v_n_items),
      'llenado_rapido:' || v_uuid);
  end if;

  -- Reloj del celular desfasado
  if v_desfase is not null and abs(v_desfase) > public.ds024_config_num('desfase_reloj_max_s', 600) then
    perform public.ds024_alerta('reloj_desfasado', v_area, p_trabajador, v_uuid,
      jsonb_build_object('desfase_s', v_desfase), 'reloj_desfasado:' || v_uuid);
  end if;

  -- Foto repetida (mismo SHA-256 en otro registro, o en otro ítem del mismo registro)
  insert into public.ds024_alertas (tipo, area_id, trabajador_id, registro_uuid, detalle, clave_unica)
  select 'foto_repetida', v_area, p_trabajador, v_uuid,
    jsonb_build_object('evidencia', e.id, 'igual_a', o.id, 'registro_original', o.registro_uuid),
    'foto_repetida:' || e.id
  from public.ds024_evidencias e
  join public.ds024_evidencias o on o.sha256 = e.sha256 and o.id <> e.id
    and (o.registro_uuid <> e.registro_uuid or o.item_codigo is distinct from e.item_codigo)
  where e.registro_uuid = v_uuid
  on conflict (clave_unica) do nothing;

  return public.ds024_faltantes(v_uuid) || jsonb_build_object('duplicado', false);
end $$;

-- Marca como subidos los archivos que ya existen en Storage
create or replace function public.ds024_confirmar_subidas(p_uuid uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
begin
  update public.ds024_evidencias e set subida = true
  where e.registro_uuid = p_uuid and not e.subida
    and exists (select 1 from storage.objects o where o.bucket_id = 'ds024-evidencias' and o.name = e.foto_path);
  update public.ds024_registros r set firma_subida = true
  where r.uuid = p_uuid and r.firma_path is not null and not r.firma_subida
    and exists (select 1 from storage.objects o where o.bucket_id = 'ds024-firmas' and o.name = r.firma_path);
  update public.ds024_iperc i set firma_supervisor_subida = true
  where i.registro_uuid = p_uuid and i.firma_supervisor_path is not null and not i.firma_supervisor_subida
    and exists (select 1 from storage.objects o where o.bucket_id = 'ds024-firmas' and o.name = i.firma_supervisor_path);
  return public.ds024_faltantes(p_uuid);
end $$;

revoke all on function public.ds024_ingresar_registro(jsonb, uuid), public.ds024_confirmar_subidas(uuid),
  public.ds024_faltantes(uuid), public.ds024_alerta(text, uuid, uuid, uuid, jsonb, text),
  public.ds024_config_num(text, numeric) from public, anon, authenticated;
grant execute on function public.ds024_ingresar_registro(jsonb, uuid), public.ds024_confirmar_subidas(uuid),
  public.ds024_faltantes(uuid) to service_role;
