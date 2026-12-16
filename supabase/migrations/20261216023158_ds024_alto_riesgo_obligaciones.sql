-- Matriz v2: cobertura completa de los Art. 38 (13 numerales), 39 y 44 (literales a–l) del DS 024-2016-EM
-- y frecuencias por trabajo de alto riesgo (Art. 129) y conducción.

alter table public.ds024_items drop constraint if exists ds024_items_frecuencia_check;
alter table public.ds024_items add constraint ds024_items_frecuencia_check check (frecuencia in (
  'Diaria', 'Semanal', 'Mensual', 'Al salir a campo', 'Al operar', 'Al usar', 'Al manipular', 'Al intervenir',
  'Cuando ocurra', 'Según programa',
  'Al realizar trabajo de alto riesgo', 'Al trabajar en altura', 'Al trabajar en caliente', 'Al ingresar a espacio confinado',
  'Al excavar', 'Al izar cargas', 'Al intervenir energía eléctrica', 'Al conducir'));

-- Nombres más precisos de las obligaciones existentes (mismos códigos: los registros ya enviados no cambian)
update public.ds024_obligaciones set nombre = v.nombre, articulo = v.articulo
from (values
  ('S1', 'Orden y limpieza del área', '38.2'),
  ('S2', 'Controlar riesgos y verificar IPERC continuo', '38.3'),
  ('S3', 'Estándares, PETS y EPP correcto', '38.4'),
  ('S4', 'Informar peligros: charla de 5 minutos', '38.5'),
  ('S5', 'Investigar y actuar ante peligros reportados', '38.6 y 38.8'),
  ('S6', 'Primeros auxilios, emergencias y evacuación', '38.10'),
  ('S7', 'Guardas de máquinas y bloqueo/señalización', '38.7 y 38.11'),
  ('T1', 'Orden y limpieza del puesto', '44.a'),
  ('T2', 'Cumplir estándares, PETS y prácticas seguras', '44.b'),
  ('T3', 'Operar solo con capacitación y autorización', '44.d'),
  ('T4', 'Reportar incidentes y accidentes de inmediato', '44.e'),
  ('T5', 'Uso correcto de equipos, herramientas y vehículos', '44.g'),
  ('T6', 'IPERC continuo y controles (PETS, PETAR, ATS)', '44.k'),
  ('T7', 'Asistir a las capacitaciones programadas', '44.j')
) v(codigo, nombre, articulo)
where public.ds024_obligaciones.codigo = v.codigo;

insert into public.ds024_obligaciones (codigo, rol, nombre, articulo) values
  ('S8', 'supervisor', 'Verificar cumplimiento del reglamento y normas internas', '38.1'),
  ('S9', 'supervisor', 'Responsable de su seguridad y la de su personal', '38.9'),
  ('S10', 'supervisor', 'Paralizar ante riesgo alto no controlado', '38.12'),
  ('S11', 'supervisor', 'Trabajos de alto riesgo: PETAR y supervisión permanente', '38.13 y 130'),
  ('S12', 'supervisor', 'Relevo de guardia: informar peligros pendientes', '39'),
  ('T8', 'colaborador', 'Responsable de su seguridad y la de sus compañeros', '44.c'),
  ('T9', 'colaborador', 'Participar en investigaciones e IPERC de línea base', '44.f'),
  ('T10', 'colaborador', 'Cero alcohol y drogas', '44.h'),
  ('T11', 'colaborador', 'Cumplir instrucciones y reglamento interno de SSO', '44.i'),
  ('T12', 'colaborador', 'Declarar condiciones médicas (altura geográfica)', '44.l')
on conflict (codigo) do update set rol = excluded.rol, nombre = excluded.nombre, articulo = excluded.articulo;

-- Peligros del catálogo de reportes: se suman los propios de una U.M. de altura y de los trabajos de alto riesgo
insert into public.ds024_peligros (nombre) values
  ('Atmósfera peligrosa (O₂, CO, H₂S, NO₂)'), ('Hipoxia / altura geográfica'), ('Radiación UV'), ('Frío extremo / congelamiento'),
  ('Carga suspendida'), ('Derrumbe / colapso de excavación'), ('Desprendimiento de rocas'), ('Arco eléctrico'),
  ('Gases comprimidos'), ('Vuelco de vehículo'), ('Fatiga / somnolencia'), ('Superficies con hielo o nieve')
on conflict (nombre) do nothing;
