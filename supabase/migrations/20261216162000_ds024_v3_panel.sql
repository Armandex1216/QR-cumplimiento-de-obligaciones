-- v3: lecturas del panel de administración (sesión del Panel de Evaluaciones, validada con eval_pin_ok).
-- Solo lectura. No expone DNI, PIN ni tokens.

create or replace function public.ds024_m_panel(p_token text, p_semana text default null)
returns json language plpgsql stable security definer set search_path = '' as $$
declare
  v_sem text := coalesce(nullif(p_semana, ''), public.ds024_semana(now()));
  v_ini date := to_date(replace(v_sem, 'S', 'W'), 'IYYY-"W"IW');
begin
  if not public.eval_pin_ok(p_token) then raise exception 'SESION_INVALIDA' using errcode = '28000'; end if;

  return json_build_object(
    'semana', v_sem,
    'desde', v_ini,
    'hasta', v_ini + 6,
    'cuotas', json_build_object(
      'campo', public.ds024_config_num('cuota_campo', 5), 'lider', public.ds024_config_num('cuota_lider', 3),
      'lider_min', public.ds024_config_num('cuota_lider_min', 2), 'trabajador', public.ds024_config_num('cuota_trabajador', 5)),
    'personas', coalesce((
      select json_agg(x order by x.categoria, x.hechos, x.nombre) from (
        select t.id, t.nombre, t.cargo, t.categoria, a.nombre as area,
          (select count(*) from public.ds024_m_registros r where r.trabajador_id = t.id and r.semana = v_sem) as hechos,
          (select coalesce(json_agg(distinct r.modulo), '[]') from public.ds024_m_registros r where r.trabajador_id = t.id and r.semana = v_sem) as modulos,
          (select max(r.terminado_en) from public.ds024_m_registros r where r.trabajador_id = t.id) as ultimo,
          (select count(*) from public.ds024_m_desviaciones d where d.trabajador_id = t.id and d.estado = 'abierta') as desv_abiertas,
          (select count(*) from public.ds024_m_desviaciones d where d.trabajador_id = t.id and d.estado = 'abierta' and d.plazo < now()) as desv_vencidas
        from public.ds024_trabajadores t left join public.ds024_areas a on a.id = t.area_id
        where t.activo) x), '[]'),
    'areas', coalesce((
      select json_agg(x order by x.orden) from (
        select a.codigo, a.nombre, a.entorno, a.orden,
          (select count(*) from public.ds024_m_registros r where r.area_id = a.id and r.semana = v_sem) as registros,
          (select coalesce(sum(r.no_cumple), 0) from public.ds024_m_registros r where r.area_id = a.id and r.semana = v_sem) as no_cumple,
          (select coalesce(sum(r.cumple), 0) from public.ds024_m_registros r where r.area_id = a.id and r.semana = v_sem) as cumple,
          (select count(*) from public.ds024_m_desviaciones d where d.area_id = a.id and d.estado = 'abierta') as desv_abiertas,
          (select count(*) from public.ds024_m_desviaciones d where d.area_id = a.id and d.estado = 'abierta' and d.plazo < now()) as desv_vencidas
        from public.ds024_areas a where a.activo) x), '[]'),
    'modulos', coalesce((select json_object_agg(modulo, n) from (
        select modulo, count(*) n from public.ds024_m_registros where semana = v_sem group by modulo) m), '{}'),
    'por_dia', coalesce((select json_agg(json_build_object('fecha', f, 'n', n) order by f) from (
        select fecha_local f, count(*) n from public.ds024_m_registros where semana = v_sem group by fecha_local) d), '[]'),
    'tendencia', coalesce((select json_agg(json_build_object('semana', semana, 'registros', n, 'personas', p) order by semana) from (
        select semana, count(*) n, count(distinct trabajador_id) p from public.ds024_m_registros
        where terminado_en > now() - interval '8 weeks' group by semana) s), '[]'),
    'desviaciones', coalesce((
      select json_agg(x order by x.estado, x.plazo) from (
        select d.id, d.modulo, d.item_texto, d.descripcion, d.criticidad, d.plazo, d.creado_en, d.estado, d.levantado_en,
          d.levantamiento_desc, d.foto_path, d.foto_subida, d.levantamiento_foto_path, d.levantamiento_foto_subida,
          d.registro_uuid, t.nombre as persona, t.categoria, a.nombre as area, a.codigo as area_codigo,
          (d.estado = 'abierta' and d.plazo < now()) as vencida,
          (d.levantado_en is not null and d.levantado_en > d.plazo) as levantada_fuera_de_plazo
        from public.ds024_m_desviaciones d
        join public.ds024_trabajadores t on t.id = d.trabajador_id join public.ds024_areas a on a.id = d.area_id
        where d.estado = 'abierta' or d.creado_en >= v_ini - 7
        order by d.creado_en desc limit 500) x), '[]'),
    'registros', coalesce((
      select json_agg(x order by x.terminado_en desc) from (
        select r.uuid, r.modulo, r.categoria, r.iniciado_en, r.terminado_en, r.recibido_en, r.fecha_local,
          r.total_items, r.cumple, r.no_cumple, r.no_aplica, r.puntaje_quiz,
          extract(epoch from (r.terminado_en - r.iniciado_en))::int as segundos,
          t.nombre as persona, t.cargo, a.nombre as area, a.codigo as area_codigo
        from public.ds024_m_registros r
        join public.ds024_trabajadores t on t.id = r.trabajador_id join public.ds024_areas a on a.id = r.area_id
        where r.semana = v_sem order by r.terminado_en desc limit 400) x), '[]')
  );
end $$;

create or replace function public.ds024_m_panel_registro(p_token text, p_uuid uuid)
returns json language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.eval_pin_ok(p_token) then raise exception 'SESION_INVALIDA' using errcode = '28000'; end if;
  return (
    select json_build_object(
      'uuid', r.uuid, 'modulo', r.modulo, 'categoria', r.categoria, 'iniciado_en', r.iniciado_en, 'terminado_en', r.terminado_en,
      'recibido_en', r.recibido_en, 'reloj_envio', r.reloj_envio, 'gps', r.gps, 'total_items', r.total_items, 'cumple', r.cumple,
      'no_cumple', r.no_cumple, 'no_aplica', r.no_aplica, 'puntaje_quiz', r.puntaje_quiz, 'datos', r.datos, 'fotos', r.fotos,
      'persona', t.nombre, 'cargo', t.cargo, 'area', a.nombre, 'area_codigo', a.codigo,
      'desviaciones', coalesce((select json_agg(d order by d.creado_en) from public.ds024_m_desviaciones d where d.registro_uuid = r.uuid), '[]'))
    from public.ds024_m_registros r
    join public.ds024_trabajadores t on t.id = r.trabajador_id join public.ds024_areas a on a.id = r.area_id
    where r.uuid = p_uuid);
end $$;

-- Peligros reportados en IP (supervisión) e IPERC continuo (trabajadores): insumo para actualizar el IPERC de línea base
create or replace function public.ds024_m_panel_peligros(p_token text, p_desde date default null)
returns json language plpgsql stable security definer set search_path = '' as $$
declare v_desde date := coalesce(p_desde, (now() at time zone 'America/Lima')::date - 30);
begin
  if not public.eval_pin_ok(p_token) then raise exception 'SESION_INVALIDA' using errcode = '28000'; end if;
  return coalesce((
    select json_agg(x order by x.area, x.veces desc) from (
      select a.nombre as area, a.codigo as area_codigo, lower(trim(f->>'peligro')) as clave, min(trim(f->>'peligro')) as peligro,
        string_agg(distinct nullif(trim(f->>'riesgo'), ''), ' / ') as riesgos,
        string_agg(distinct nullif(trim(f->>'controles'), ''), ' / ') as controles,
        string_agg(distinct nullif(trim(r.datos->>'actividad'), ''), ' / ') as actividades,
        min(nullif(f->>'nivel', '')::int) as peor_nivel,
        count(*) as veces, count(distinct r.trabajador_id) as personas, max(r.fecha_local) as ultima,
        array_agg(distinct r.modulo) as fuentes
      from public.ds024_m_registros r
      join public.ds024_areas a on a.id = r.area_id,
      jsonb_array_elements(coalesce(r.datos->'filas', '[]')) f
      where r.modulo in ('IP', 'IPERC') and r.fecha_local >= v_desde and coalesce(trim(f->>'peligro'), '') <> ''
      group by a.nombre, a.codigo, lower(trim(f->>'peligro'))) x), '[]');
end $$;

revoke all on function public.ds024_m_panel(text, text), public.ds024_m_panel_registro(text, uuid),
  public.ds024_m_panel_peligros(text, date) from public;
grant execute on function public.ds024_m_panel(text, text), public.ds024_m_panel_registro(text, uuid),
  public.ds024_m_panel_peligros(text, date) to anon, authenticated;
