-- Generador de QR del panel: lista áreas y sub-zonas para imprimir sus códigos.
-- Misma sesión que Monitoreo (eval_admin_login → eval_pin_ok). Solo lectura; solo códigos y nombres.

create or replace function public.ds024_qr_puntos(p_token text)
returns json language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.eval_pin_ok(p_token) then
    raise exception 'SESION_INVALIDA' using errcode = '28000';
  end if;

  return (
    select coalesce(json_agg(row_to_json(x) order by x.activo desc, x.tipo desc, x.nombre), '[]')
    from (
      select a.codigo, a.nombre, a.tipo, a.activo,
        (select coalesce(json_agg(json_build_object('codigo', z.codigo, 'nombre', z.nombre, 'activo', z.activo) order by z.nombre), '[]')
           from public.ds024_zonas z where z.area_id = a.id) as zonas
      from public.ds024_areas a
    ) x
  );
end $$;

revoke all on function public.ds024_qr_puntos(text) from public;
grant execute on function public.ds024_qr_puntos(text) to anon, authenticated;
