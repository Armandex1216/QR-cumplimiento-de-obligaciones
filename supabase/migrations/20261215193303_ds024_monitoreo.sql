-- Monitoreo desde el Portal de Seguridad.
-- Usa la MISMA cuenta que el Panel de Evaluaciones: el navegador inicia sesión con eval_admin_login
-- (correo + contraseña de eval_config) y envía ese token. Aquí solo se valida con eval_pin_ok.
-- Solo lectura: devuelve un resumen; no expone fotos, firmas, PIN ni DNI.

create or replace function public.ds024_monitor_resumen(p_token text, p_desde date default null, p_hasta date default null)
returns json language plpgsql stable security definer set search_path = '' as $$
declare
  v_desde date := coalesce(p_desde, (now() at time zone 'America/Lima')::date);
  v_hasta date := coalesce(p_hasta, coalesce(p_desde, (now() at time zone 'America/Lima')::date));
  v_out json;
begin
  if not public.eval_pin_ok(p_token) then
    raise exception 'SESION_INVALIDA' using errcode = '28000';
  end if;
  if v_hasta < v_desde or v_hasta - v_desde > 366 then
    raise exception 'RANGO_INVALIDO' using errcode = '22023';
  end if;

  with reg as (
    select r.*, t.nombre as persona, t.rol as rol_padron
    from public.ds024_registros r
    join public.ds024_trabajadores t on t.id = r.trabajador_id
    where r.fecha_local between v_desde and v_hasta
  ),
  resp as (
    select s.*, reg.area_id
    from public.ds024_respuestas s join reg on reg.uuid = s.registro_uuid
  ),
  areas as (
    select a.id, a.codigo, a.nombre, a.tipo,
      (select count(*) from reg where reg.area_id = a.id) as registros,
      (select count(*) from resp where resp.area_id = a.id and resp.valor = 'cumple') as cumple,
      (select count(*) from resp where resp.area_id = a.id and resp.valor = 'no_cumple') as no_cumple,
      (select count(*) from public.ds024_trabajadores t where t.area_id = a.id and t.rol = 'supervisor' and t.activo) as supervisores,
      (select count(distinct reg.trabajador_id) from reg where reg.area_id = a.id and reg.rol = 'supervisor') as supervisores_con_registro,
      (select count(*) from public.ds024_trabajadores t where t.area_id = a.id and t.rol = 'colaborador' and t.activo) as colaboradores,
      (select count(distinct reg.trabajador_id) from reg where reg.area_id = a.id and reg.rol = 'colaborador') as colaboradores_con_registro
    from public.ds024_areas a
    where a.activo
  )
  select json_build_object(
    'desde', v_desde,
    'hasta', v_hasta,
    'generado', now(),
    'kpis', json_build_object(
      'registros', (select count(*) from reg),
      'personas', (select count(distinct trabajador_id) from reg),
      'cumple', (select count(*) from resp where valor = 'cumple'),
      'no_cumple', (select count(*) from resp where valor = 'no_cumple'),
      'na', (select count(*) from resp where valor = 'na'),
      'hallazgos_abiertos', (select count(*) from public.ds024_hallazgos where estado <> 'cerrado'),
      'hallazgos_vencidos', (select count(*) from public.ds024_hallazgos where estado <> 'cerrado' and plazo < (now() at time zone 'America/Lima')::date),
      'alertas_abiertas', (select count(*) from public.ds024_alertas where estado = 'abierta'),
      'reportes_pendientes', (select count(*) from public.ds024_reportes where estado in ('pendiente', 'vencido')),
      'fotos_pendientes', (select count(*) from public.ds024_evidencias e join reg on reg.uuid = e.registro_uuid where not e.subida)
    ),
    'por_area', (select coalesce(json_agg(row_to_json(a) order by a.tipo desc, a.nombre), '[]') from (
      select codigo, nombre, tipo, registros, cumple, no_cumple, supervisores, supervisores_con_registro,
             colaboradores, colaboradores_con_registro from areas) a),
    'por_obligacion', (select coalesce(json_agg(row_to_json(o) order by o.rol desc, o.codigo), '[]') from (
      select ob.codigo, ob.nombre, ob.articulo, ob.rol,
        count(resp.*) filter (where resp.valor = 'cumple') as cumple,
        count(resp.*) filter (where resp.valor = 'no_cumple') as no_cumple,
        count(resp.*) filter (where resp.valor = 'na') as na
      from public.ds024_obligaciones ob
      left join resp on resp.obligacion_codigo = ob.codigo
      group by ob.codigo, ob.nombre, ob.articulo, ob.rol) o),
    'incumplidos', (select coalesce(json_agg(row_to_json(i)), '[]') from (
      select resp.item_codigo, resp.obligacion_codigo, resp.articulo,
        coalesce((select it.texto from public.ds024_items it where it.codigo = resp.item_codigo order by it.version desc limit 1), resp.item_codigo) as texto,
        count(*) as veces
      from resp where resp.valor = 'no_cumple'
      group by resp.item_codigo, resp.obligacion_codigo, resp.articulo
      order by count(*) desc limit 10) i),
    'registros', (select coalesce(json_agg(row_to_json(x)), '[]') from (
      select reg.uuid, reg.fecha_local, reg.fin_llenado, reg.fecha_recepcion, reg.rol, reg.persona,
        a.nombre as area, z.nombre as zona, reg.actividades_dia,
        round(extract(epoch from (reg.fin_llenado - reg.inicio_llenado)))::int as segundos,
        (select count(*) from public.ds024_respuestas s where s.registro_uuid = reg.uuid) as items,
        (select count(*) from public.ds024_respuestas s where s.registro_uuid = reg.uuid and s.valor = 'no_cumple') as no_cumple,
        (select count(*) from public.ds024_evidencias e where e.registro_uuid = reg.uuid) as fotos,
        (select count(*) from public.ds024_evidencias e where e.registro_uuid = reg.uuid and e.subida) as fotos_subidas,
        (select count(*) from public.ds024_reportes p where p.registro_uuid = reg.uuid) as reportes,
        (select count(*) from public.ds024_alertas al where al.registro_uuid = reg.uuid) as alertas
      from reg
      join public.ds024_areas a on a.id = reg.area_id
      left join public.ds024_zonas z on z.id = reg.zona_id
      order by reg.fin_llenado desc limit 60) x),
    'alertas', (select coalesce(json_agg(row_to_json(x)), '[]') from (
      select al.tipo, al.detalle, al.creada_en, a.nombre as area, t.nombre as persona
      from public.ds024_alertas al
      left join public.ds024_areas a on a.id = al.area_id
      left join public.ds024_trabajadores t on t.id = al.trabajador_id
      where al.estado = 'abierta'
      order by al.creada_en desc limit 60) x),
    'hallazgos', (select coalesce(json_agg(row_to_json(x)), '[]') from (
      select h.item_codigo, h.descripcion, h.origen, h.estado, h.plazo, h.creado_en, a.nombre as area,
        t.nombre as responsable, (h.plazo < (now() at time zone 'America/Lima')::date) as vencido
      from public.ds024_hallazgos h
      join public.ds024_areas a on a.id = h.area_id
      left join public.ds024_trabajadores t on t.id = h.responsable_id
      where h.estado <> 'cerrado'
      order by h.plazo nulls last, h.creado_en desc limit 60) x),
    'sin_registro', (select coalesce(json_agg(row_to_json(x) order by x.area, x.nombre), '[]') from (
      select t.nombre, a.nombre as area
      from public.ds024_trabajadores t
      join public.ds024_areas a on a.id = t.area_id and a.activo
      where t.activo and t.rol = 'supervisor'
        and not exists (select 1 from public.ds024_registros r
                        where r.trabajador_id = t.id and r.fecha_local = v_hasta)) x)
  ) into v_out;

  return v_out;
end $$;

revoke all on function public.ds024_monitor_resumen(text, date, date) from public;
grant execute on function public.ds024_monitor_resumen(text, date, date) to anon, authenticated;
