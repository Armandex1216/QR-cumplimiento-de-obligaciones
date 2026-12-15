-- Catálogos base: obligaciones, áreas, sub-zonas, acciones inmediatas, peligros y configuración.
-- La matriz de ítems se carga desde el CSV con scripts/csv-a-seed.mjs (migración aparte).

insert into public.ds024_obligaciones (codigo, rol, nombre, articulo) values
  ('S1', 'supervisor', 'Orden y limpieza', '38.2'),
  ('S2', 'supervisor', 'Controlar riesgos / IPERC', '38.3'),
  ('S3', 'supervisor', 'PETS y EPP', '38.4'),
  ('S4', 'supervisor', 'Informar peligros / charla de 5 min', '38.5'),
  ('S5', 'supervisor', 'Atender reportes', '38.6 y 38.8'),
  ('S6', 'supervisor', 'Emergencias y primeros auxilios', '38.10'),
  ('S7', 'supervisor', 'Guardas y bloqueo/señalización', '38.7 y 38.11'),
  ('T1', 'colaborador', 'Orden y limpieza', '44.a'),
  ('T2', 'colaborador', 'Estándares y PETS', '44.b'),
  ('T3', 'colaborador', 'Equipos solo con autorización', '44.d'),
  ('T4', 'colaborador', 'Reportar incidentes', '44.e'),
  ('T5', 'colaborador', 'Uso correcto de equipos', '44.g'),
  ('T6', 'colaborador', 'IPERC continuo', '44.k'),
  ('T7', 'colaborador', 'Capacitación', '44.j')
on conflict (codigo) do nothing;

-- Oficinas (Fase 1): S7 y T3 ocultos por defecto
insert into public.ds024_areas (codigo, nombre, tipo, oculta_s7_t3, fase) values
  ('SEG-IND', 'Seguridad Industrial', 'oficina', true, 1),
  ('TI', 'Tecnología', 'oficina', true, 1),
  ('PLAN', 'Planeamiento', 'oficina', true, 1),
  ('GH', 'Gestión Humana', 'oficina', true, 1),
  ('CONT', 'Contabilidad', 'oficina', true, 1),
  ('MA', 'Medio Ambiente', 'oficina', true, 1),
  ('GS', 'Gestión Social', 'oficina', true, 1),
  ('MANT-OF', 'Mantenimiento (oficina)', 'oficina', true, 1),
  ('GEO', 'Geología', 'oficina', true, 1)
on conflict (codigo) do nothing;

-- Operativas (Fase 3): se crean inactivas
insert into public.ds024_areas (codigo, nombre, tipo, oculta_s7_t3, gps_requerido, fase, activo) values
  ('TALLER-MANT', 'Taller de Mantenimiento', 'operativa', false, true, 3, false),
  ('ALM-CEN', 'Almacén Central', 'operativa', false, true, 3, false)
on conflict (codigo) do nothing;

-- Opcionales: dentro de un área de oficina, sin ocultar S7/T3, inactivas hasta confirmar
insert into public.ds024_areas (codigo, nombre, tipo, oculta_s7_t3, area_padre_id, fase, activo)
select v.codigo, v.nombre, 'operativa', false, a.id, 1, false
from (values ('TI-SERV', 'Sala de servidores', 'TI'), ('MA-MUEST', 'Almacén de muestras', 'MA'),
             ('GEO-TEST', 'Almacén de testigos', 'GEO')) v(codigo, nombre, padre)
join public.ds024_areas a on a.codigo = v.padre
on conflict (codigo) do nothing;

insert into public.ds024_zonas (area_id, codigo, nombre)
select a.id, v.codigo, v.nombre
from (values
  ('TALLER-MANT', 'MAQ-HERR', 'Máquinas herramientas'),
  ('TALLER-MANT', 'SOLDADURA', 'Soldadura'),
  ('TALLER-MANT', 'LAVADO-LUB', 'Lavado y lubricación'),
  ('ALM-CEN', 'RECEP-DESP', 'Recepción y despacho'),
  ('ALM-CEN', 'ESTANTERIAS', 'Estanterías'),
  ('ALM-CEN', 'MAT-PELIG', 'Materiales peligrosos')
) v(area, codigo, nombre)
join public.ds024_areas a on a.codigo = v.area
on conflict (area_id, codigo) do nothing;

insert into public.ds024_acciones_inmediatas (nombre) values
  ('Se corrigió en el momento'),
  ('Se detuvo la tarea'),
  ('Se señalizó / aisló la zona'),
  ('Se informó al supervisor'),
  ('Se solicitó reposición o mantenimiento'),
  ('Se retiró el equipo de uso')
on conflict (nombre) do nothing;

insert into public.ds024_peligros (nombre) values
  ('Caída al mismo nivel'), ('Caída a distinto nivel'), ('Golpe / atrapamiento'), ('Corte'),
  ('Contacto eléctrico'), ('Incendio'), ('Proyección de partículas'), ('Ruido'), ('Polvo'),
  ('Sustancias químicas'), ('Superficies calientes'), ('Carga manual / ergonómico'),
  ('Tránsito de vehículos o equipos'), ('Herramientas manuales'), ('Energía almacenada'),
  ('Iluminación deficiente'), ('Posturas prolongadas / pantalla')
on conflict (nombre) do nothing;

insert into public.ds024_configuracion (clave, valor, descripcion) values
  ('plazo_hallazgo_dias', '7', 'Plazo por defecto para cerrar un hallazgo'),
  ('plazo_respuesta_reporte_h', '48', 'Horas para que el supervisor asigne acción a un reporte T4'),
  ('seg_min_por_item', '4', 'Alerta si el checklist se llena en menos de estos segundos por ítem'),
  ('desfase_reloj_max_s', '600', 'Alerta si el reloj del celular difiere más de estos segundos'),
  ('semanas_100_cumple', '4', 'Alerta si una persona marca 100 % Cumple estas semanas seguidas'),
  ('hamming_foto_similar', '6', 'Distancia máxima de pHash para considerar dos fotos muy similares'),
  ('pin_intentos_max', '5', 'Intentos de PIN antes de bloquear'),
  ('pin_bloqueo_min', '15', 'Minutos de bloqueo tras superar los intentos'),
  ('auditorias_por_area_semana', '2', 'Registros sorteados por área cada semana')
on conflict (clave) do nothing;

-- Versión 1 de la matriz y del padrón (vacías hasta cargar el CSV)
insert into public.ds024_matriz_versiones (version, nota, publicada) values (1, 'Versión inicial (pendiente de CSV)', false)
on conflict (version) do nothing;
insert into public.ds024_padron_versiones (nota) values ('Padrón inicial');
