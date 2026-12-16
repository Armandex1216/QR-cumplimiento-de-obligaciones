-- Peligros para línea base: también el riesgo residual más alto reportado (número menor = más riesgo)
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
        min(nullif(f->>'residual', '')::int) as residual,
        count(*) as veces, count(distinct r.trabajador_id) as personas, max(r.fecha_local) as ultima,
        array_agg(distinct r.modulo) as fuentes
      from public.ds024_m_registros r
      join public.ds024_areas a on a.id = r.area_id,
      jsonb_array_elements(coalesce(r.datos->'filas', '[]')) f
      where r.modulo in ('IP', 'IPERC') and r.fecha_local >= v_desde and coalesce(trim(f->>'peligro'), '') <> ''
      group by a.nombre, a.codigo, lower(trim(f->>'peligro'))) x), '[]');
end $$;
