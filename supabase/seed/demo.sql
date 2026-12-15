-- DATOS DE PRUEBA (módulo en desarrollo). NO es una migración: no aplicar en producción.
-- Padrón y matriz mínimos para probar la app mientras llega el CSV de la matriz real.
-- Todos los PIN de prueba son 1234.

do $$
declare
  v_ti uuid := (select id from public.ds024_areas where codigo = 'TI');
  v_seg uuid := (select id from public.ds024_areas where codigo = 'SEG-IND');
  v_sup uuid;
  h text := '55BEvnSsQyn4A8R/RcdmA1r+lH/yhJI/ZBt7kfSKV08=';
  s text := 'MKrXCgh5VkQI6ytSQpD1IQ==';
begin
  insert into public.ds024_trabajadores (dni, codigo, nombre, area_id, rol, pin_hash, pin_salt)
  values ('10000001', 'PRUEBA-SUP', 'Supervisor de Prueba (TI)', v_ti, 'supervisor', h, s)
  on conflict (dni) do nothing;
  select id into v_sup from public.ds024_trabajadores where dni = '10000001';

  insert into public.ds024_trabajadores (dni, codigo, nombre, area_id, rol, supervisor_id, pin_hash, pin_salt, es_auditor) values
    ('10000002', 'PRUEBA-COL1', 'Colaborador de Prueba 1 (TI)', v_ti, 'colaborador', v_sup, h, s, false),
    ('10000003', 'PRUEBA-COL2', 'Colaborador de Prueba 2 (TI)', v_ti, 'colaborador', v_sup, h, s, false),
    ('10000009', 'PRUEBA-AUD', 'Auditor de Prueba (Seguridad)', v_seg, 'supervisor', null, h, s, true)
  on conflict (dni) do nothing;

  insert into public.ds024_autorizaciones (trabajador_id, equipo, numero, vence)
  select id, 'Montacargas', 'MC-001', date '2026-11-30' from public.ds024_trabajadores where dni = '10000002'
  on conflict (numero) do nothing;
  insert into public.ds024_autorizaciones (trabajador_id, equipo, numero, vence)
  select id, 'Montacargas', 'MC-002', date '2027-06-30' from public.ds024_trabajadores where dni = '10000003'
  on conflict (numero) do nothing;

  insert into public.ds024_capacitaciones (area_id, fecha, tema) values (v_ti, current_date, 'Uso de extintores (prueba)');
end $$;

update public.ds024_matriz_versiones set nota = 'DEMO: matriz de prueba hasta cargar el CSV real' where version = 1;

insert into public.ds024_items (codigo, version, area_ref, zona_codigo, rol, obligacion_codigo, articulo, texto,
  evidencia_tipo, evidencia_detalle, frecuencia, permite_na, orden) values
  ('DEMO-S-01', 1, 'BASE', null, 'supervisor', 'S1', '38.2', 'El área está ordenada y limpia, con pasillos libres', 'Foto', null, 'Diaria', false, 1),
  ('DEMO-S-02', 1, 'BASE', null, 'supervisor', 'S2', '38.3', 'Revisé los IPERC continuos de mi equipo de hoy', 'Dato', 'N.º de IPERC revisados', 'Diaria', false, 2),
  ('DEMO-S-03', 1, 'BASE', null, 'supervisor', 'S3', '38.4', 'El personal cuenta con el PETS de la tarea y usa su EPP', 'Ninguna', null, 'Al salir a campo', false, 3),
  ('DEMO-S-04', 1, 'BASE', null, 'supervisor', 'S4', '38.5', 'Di la charla de 5 minutos e informé los peligros del día', 'Formulario', 'Charla de 5 minutos', 'Diaria', false, 4),
  ('DEMO-S-05', 1, 'BASE', null, 'supervisor', 'S5', '38.6', 'Atendí los reportes de actos o condiciones subestándar recibidos', 'Ninguna', null, 'Cuando ocurra', false, 5),
  ('DEMO-S-06', 1, 'OFICINAS', null, 'supervisor', 'S6', '38.10', 'El extintor del área está operativo, señalizado y con carga vigente', 'Foto', null, 'Mensual', false, 6),
  ('DEMO-S-07', 1, 'OFICINAS', null, 'supervisor', 'S6', '38.10', 'El botiquín está completo y las rutas de evacuación despejadas', 'Ninguna', null, 'Diaria', false, 7),
  ('DEMO-S-08', 1, 'BASE', null, 'supervisor', 'S7', '38.11', 'Los equipos intervenidos tienen bloqueo y señalización', 'Foto', null, 'Al intervenir', true, 8),
  ('DEMO-T-01', 1, 'BASE', null, 'colaborador', 'T1', '44.a', 'Mi puesto de trabajo está ordenado y limpio', 'Ninguna', null, 'Diaria', false, 11),
  ('DEMO-T-02', 1, 'BASE', null, 'colaborador', 'T2', '44.b', 'Conozco y cumplo el PETS de la tarea que haré', 'Ninguna', null, 'Al salir a campo', true, 12),
  ('DEMO-T-03', 1, 'BASE', null, 'colaborador', 'T3', '44.d', 'Opero equipos solo con autorización vigente', 'Dato', 'N.º de autorización', 'Al operar', false, 13),
  ('DEMO-T-04', 1, 'BASE', null, 'colaborador', 'T4', '44.e', 'Reporte de acto o condición subestándar', 'Formulario', 'Reporte', 'Cuando ocurra', false, 14),
  ('DEMO-T-05', 1, 'BASE', null, 'colaborador', 'T5', '44.g', 'Uso los equipos y herramientas de forma correcta', 'Ninguna', null, 'Al usar', true, 15),
  ('DEMO-T-06', 1, 'BASE', null, 'colaborador', 'T6', '44.k', 'Llené mi IPERC continuo antes de iniciar la tarea', 'Formulario', 'IPERC continuo', 'Al salir a campo', false, 16),
  ('DEMO-T-07', 1, 'BASE', null, 'colaborador', 'T7', '44.j', 'Asistí a la capacitación programada de hoy', 'Ninguna', null, 'Según programa', true, 17)
on conflict do nothing;
