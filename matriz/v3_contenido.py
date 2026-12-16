# Contenido v3: áreas, cargos, ítems de los módulos (OL, EPP, VEO, INSP) y procedimientos.
# Genera matriz/v3_items.csv (para revisar en Excel) y la migración SQL de carga.
#   python3 matriz/v3_contenido.py supabase/migrations/<version>_ds024_v3_contenido.sql
import csv, json, sys

# ── Áreas: (código, nombre, entorno, orden). Cada una tiene su QR. ────────────────
AREAS = [
    ('MINA-RAMPA', 'Mina – Rampas, accesos y bocaminas', 'mina', 10),
    ('MINA-TAJ', 'Mina – Tajeos y labores de avance', 'mina', 11),
    ('MINA-CARG', 'Mina – Carguío y acarreo', 'mina', 12),
    ('MINA-SERV', 'Mina – Ventilación, bombeo y relleno', 'mina', 13),
    ('POLVORIN', 'Polvorines y despacho de explosivos', 'mina', 14),
    ('PRESA', 'Presa de relaves', 'campo', 20),
    ('BOTADERO', 'Depósito de desmonte', 'campo', 21),
    ('VIAS', 'Vías, transporte y tránsito', 'campo', 22),
    ('CANTERA', 'Cantera de agregados', 'cantera', 23),
    ('PL-CHAN', 'Planta – Chancado y fajas', 'planta', 30),
    ('PL-MOL', 'Planta – Molienda y clasificación', 'planta', 31),
    ('PL-PROC', 'Planta – Procesos, espesadores y filtrado', 'planta', 32),
    ('PL-REACT', 'Planta – Almacén y preparación de reactivos', 'planta', 33),
    ('LAB', 'Laboratorio químico y metalúrgico', 'planta', 34),
    ('CASA-FUERZA', 'Casa fuerza y subestaciones eléctricas', 'planta', 35),
    ('TALLER-MANT', 'Taller de mantenimiento mecánico', 'taller', 40),
    ('TALLER-ELEC', 'Taller eléctrico e instrumentación', 'taller', 41),
    ('TALLER-LLANT', 'Taller de llantas y lavadero de equipos', 'taller', 42),
    ('ALM-CEN', 'Almacén central', 'almacen', 50),
    ('GRIFO', 'Grifo y almacenamiento de combustible', 'almacen', 51),
    ('RESIDUOS', 'Centro de acopio de residuos', 'almacen', 52),
    ('CAMP', 'Campamento y hospedaje', 'campamento', 60),
    ('COMEDOR', 'Comedor y cocina', 'campamento', 61),
    ('POLI', 'Policlínico y tópico', 'campamento', 62),
    ('SEG-IND', 'Seguridad Industrial (oficina)', 'oficina', 70),
    ('GEO', 'Geología (oficina)', 'oficina', 71),
    ('MA', 'Medio Ambiente (oficina)', 'oficina', 72),
    ('MANT-OF', 'Mantenimiento (oficina)', 'oficina', 73),
    ('PLAN', 'Planeamiento', 'oficina', 74),
    ('TI', 'Tecnología', 'oficina', 75),
    ('GH', 'Gestión Humana', 'oficina', 76),
    ('GS', 'Gestión Social', 'oficina', 77),
    ('CONT', 'Contabilidad', 'oficina', 78),
]
INACTIVAS = ['GEO-TEST', 'MA-MUEST', 'TI-SERV']  # se mantienen, sin QR

# ── Cargos → categoría de cuota (campo 5/sem · líder 2-3/sem · trabajador 5/sem) ──
CARGOS = [
    ('campo', ['Supervisor de operaciones', 'Supervisor de mina', 'Supervisor de planta', 'Supervisor de mantenimiento',
               'Supervisor eléctrico', 'Jefe de guardia', 'Capataz', 'Residente de obra', 'Ingeniero de seguridad',
               'Supervisor SSOMA', 'Prevencionista de riesgos', 'Ingeniero de campo', 'Supervisor de contrata']),
    ('lider', ['Jefe de área', 'Líder de área', 'Superintendente', 'Gerente', 'Jefe de departamento']),
    ('trabajador', ['Operario', 'Oficial', 'Ayudante', 'Mecánico', 'Electricista', 'Soldador', 'Operador de equipo',
                    'Perforista', 'Sostenimiento', 'Conductor', 'Técnico', 'Almacenero', 'Personal de servicios',
                    'Personal administrativo']),
]

items = []  # (codigo, modulo, alcance, para, texto, criticidad, referencia)
def it(cod, mod, alc, txt, crit='media', ref='', para='todos'):
    items.append((cod, mod, alc, para, txt, crit, ref))

G, NO_OF = 'GENERAL', 'excepto:oficina'
E = lambda e: f'entorno:{e}'
A = lambda a: f'area:{a}'
PRE = {'mina': 'MIN', 'planta': 'PLA', 'taller': 'TAL', 'almacen': 'ALM', 'campo': 'CPO', 'cantera': 'CAN', 'campamento': 'CMP', 'oficina': 'OFI'}

# ═════════════ ORDEN Y LIMPIEZA ═════════════
it('OL-G-01', 'OL', G, 'Pasadizos, accesos y salidas de emergencia libres de obstáculos y demarcados', 'alta', 'Art. 210')
it('OL-G-02', 'OL', G, 'Materiales, herramientas y equipos en su lugar asignado y apilados de forma estable', 'media', 'Art. 210')
it('OL-G-03', 'OL', G, 'Pisos sin derrames de aceite, agua o lodo; sin riesgo de resbalón o tropiezo', 'alta', 'Art. 210')
it('OL-G-04', 'OL', G, 'Residuos segregados según el código de colores y contenedores tapados sin desbordar', 'media', 'Art. 211')
it('OL-G-05', 'OL', G, 'Cables, mangueras y extensiones recogidos o canalizados, sin cruzar pasadizos', 'media')
it('OL-G-06', 'OL', G, 'Material innecesario, chatarra o en desuso retirado del área', 'baja')
for c, t, k in [
    ('M-01', 'Labor desatada, sin rocas sueltas en piso ni hastiales que obstaculicen el tránsito', 'alta'),
    ('M-02', 'Cunetas limpias, sin acumulación de agua ni lodo en la vía', 'media'),
    ('M-03', 'Tuberías, cables y mangas de ventilación colgados, alineados y sin daños', 'media'),
    ('M-04', 'Refugios y cámaras libres de materiales y equipos estacionados', 'media')]: it('OL-' + c, 'OL', E('mina'), t, k)
for c, t, k in [
    ('P-01', 'Sin derrames de pulpa, mineral o reactivos en pisos, canaletas y plataformas', 'alta'),
    ('P-02', 'Barandas, escaleras y plataformas limpias y sin materiales acumulados', 'media'),
    ('P-03', 'Bandejas y pozas de contención limpias y operativas', 'media'),
    ('P-04', 'Zona de reactivos sin envases abiertos ni sacos rotos', 'alta')]: it('OL-' + c, 'OL', E('planta'), t, k)
for c, t, k in [
    ('T-01', 'Herramientas en tablero o caja, identificadas y completas', 'baja'),
    ('T-02', 'Bandejas antiderrame bajo equipos y paños con aceite en contenedor de residuos peligrosos', 'media'),
    ('T-03', 'Bancos y máquinas sin virutas, retazos ni piezas sueltas', 'media'),
    ('T-04', 'Zona de equipo en mantenimiento demarcada y despejada', 'media')]: it('OL-' + c, 'OL', E('taller'), t, k)
for c, t, k in [
    ('A-01', 'Pasillos demarcados y libres; cargas pesadas en niveles bajos', 'alta'),
    ('A-02', 'Estanterías rotuladas, sin sobrecarga y sin materiales que sobresalgan', 'media'),
    ('A-03', 'Materiales peligrosos rotulados y segregados por compatibilidad', 'alta'),
    ('A-04', 'Kit antiderrame completo y a la vista', 'media')]: it('OL-' + c, 'OL', E('almacen'), t, k)
for c, t, k in [
    ('C-01', 'Frente de trabajo delimitado, sin materiales dispersos ni excedentes', 'media'),
    ('C-02', 'Accesos sin material suelto, rocas ni desniveles sin señalizar', 'alta'),
    ('C-03', 'Residuos y envases recogidos al final del turno', 'media'),
    ('C-04', 'Baños portátiles y puntos de agua limpios y abastecidos', 'baja')]: it('OL-' + c, 'OL', E('campo'), t, k)
for c, t, k in [
    ('Q-01', 'Bermas y accesos sin material suelto ni rocas', 'alta'),
    ('Q-02', 'Pilas de acopio ordenadas y alejadas de las vías', 'media'),
    ('Q-03', 'Residuos y envases recogidos', 'media')]: it('OL-' + c, 'OL', E('cantera'), t, k)
for c, t, k in [
    ('K-01', 'Habitaciones, pasillos y áreas comunes limpios y ordenados', 'baja'),
    ('K-02', 'Sin acumulación de residuos orgánicos; contenedores tapados', 'media'),
    ('K-03', 'Escaleras y rutas de evacuación despejadas', 'alta'),
    ('K-04', 'Productos de limpieza rotulados y guardados en su ambiente', 'media')]: it('OL-' + c, 'OL', E('campamento'), t, k)
for c, t, k in [
    ('O-01', 'Escritorios sin acumulación de papeles ni objetos que puedan caer', 'baja'),
    ('O-02', 'Tomacorrientes sin sobrecarga (sin “pulpos”) ni cables pelados', 'media'),
    ('O-03', 'Archivadores estables, con cajones cerrados', 'baja'),
    ('O-04', 'Comedor o kitchenette limpio; sin alimentos en los puestos', 'baja')]: it('OL-' + c, 'OL', E('oficina'), t, k)

# ═════════════ EPP ═════════════
it('EPP-G-01', 'EPP', NO_OF, 'Casco con barbiquejo, en buen estado y dentro de su vida útil', 'alta', 'Art. 81')
it('EPP-G-02', 'EPP', NO_OF, 'Lentes de seguridad adecuados a la tarea, sin rayaduras', 'media', 'Art. 81')
it('EPP-G-03', 'EPP', NO_OF, 'Calzado de seguridad (punta de acero o dieléctrico según la tarea) en buen estado', 'media', 'Art. 81')
it('EPP-G-04', 'EPP', NO_OF, 'Guantes adecuados al riesgo (cuero, nitrilo, neopreno o dieléctricos)', 'media', 'Art. 81')
it('EPP-G-05', 'EPP', NO_OF, 'Ropa con cinta reflectiva; a la intemperie bloqueador FPS 30+ y protección contra el frío', 'media', 'Art. 108')
it('EPP-G-06', 'EPP', NO_OF, 'Todo el EPP es certificado, está limpio y se usa durante toda la tarea', 'alta', 'Art. 81')
for c, t, k in [
    ('M-01', 'Autorrescatador operativo y con su verificación vigente', 'alta'),
    ('M-02', 'Lámpara minera cargada con su correa portalámpara', 'alta'),
    ('M-03', 'Respirador de media cara con filtros para polvo y gases vigentes', 'alta'),
    ('M-04', 'Protección auditiva (tapones u orejeras) en zonas de ruido', 'media')]: it('EPP-' + c, 'EPP', E('mina'), t, k)
for c, t, k in [
    ('P-01', 'Respirador con filtros adecuados (polvo o vapores de reactivos)', 'alta'),
    ('P-02', 'Protección auditiva en chancado, molienda y zonas de ruido', 'media'),
    ('P-03', 'Careta facial y guantes de neopreno al manipular reactivos', 'alta'),
    ('P-04', 'Ropa impermeable o mandil en zonas de pulpa o reactivos', 'media')]: it('EPP-' + c, 'EPP', E('planta'), t, k)
for c, t, k in [
    ('T-01', 'Careta de soldar con filtro adecuado, casaca y guantes de cuero al soldar', 'alta'),
    ('T-02', 'Careta facial al esmerilar o cortar', 'alta'),
    ('T-03', 'Protección auditiva al usar herramientas de poder', 'media'),
    ('T-04', 'Arnés y línea de anclaje inspeccionados al trabajar a 1.80 m o más', 'alta')]: it('EPP-' + c, 'EPP', E('taller'), t, k)
for c, t, k in [
    ('A-01', 'Chaleco reflectivo al circular en zona de montacargas', 'media'),
    ('A-02', 'Guantes y respirador según la HDS al manipular materiales peligrosos', 'alta'),
    ('A-03', 'Arnés con línea de vida al subir a tanques, racks o estanterías altas', 'alta')]: it('EPP-' + c, 'EPP', E('almacen'), t, k)
for c, t, k in [
    ('C-01', 'Chaleco o ropa reflectiva cerca de equipos móviles', 'alta'),
    ('C-02', 'Respirador contra polvo en zonas de tránsito de equipos', 'media'),
    ('C-03', 'Protección auditiva cerca de equipos pesados', 'media'),
    ('C-04', 'Arnés con anclaje en bordes o taludes de 1.80 m o más', 'alta')]: it('EPP-' + c, 'EPP', E('campo'), t, k)
for c, t, k in [
    ('Q-01', 'Chaleco reflectivo', 'alta'), ('Q-02', 'Respirador contra polvo', 'media'),
    ('Q-03', 'Protección auditiva cerca de equipos', 'media')]: it('EPP-' + c, 'EPP', E('cantera'), t, k)
for c, t, k in [
    ('K-01', 'Calzado antideslizante en cocina, lavandería y limpieza', 'media'),
    ('K-02', 'Guantes de nitrilo y lentes al usar desinfectantes o químicos de limpieza', 'media'),
    ('K-03', 'Gorro, mandil y guantes en manipulación de alimentos', 'media')]: it('EPP-' + c, 'EPP', E('campamento'), t, k)
for c, t, k in [
    ('O-01', 'Tengo mi EPP básico (casco, lentes, calzado, chaleco) completo para salir a campo', 'media'),
    ('O-02', 'Calzado cerrado y antideslizante', 'baja'),
    ('O-03', 'EPP de campo guardado limpio y en buen estado', 'baja')]: it('EPP-' + c, 'EPP', E('oficina'), t, k)
for a, c, t, k in [
    ('GRIFO', '01', 'Guantes de neopreno y respirador de media cara con filtros 6003 durante el trasiego', 'alta'),
    ('PL-REACT', '01', 'Traje antiácido o tyvek, careta y guantes según la HDS del reactivo', 'alta'),
    ('CASA-FUERZA', '01', 'Guantes dieléctricos con prueba vigente y ropa ignífuga según la tensión', 'alta'),
    ('POLVORIN', '01', 'Ropa de algodón y sin objetos metálicos ni celulares dentro del polvorín', 'alta'),
    ('LAB', '01', 'Mandil, guantes resistentes al químico y protección facial en el manejo de ácidos', 'alta')]:
    it(f'EPP-{a}-{c}', 'EPP', A(a), t, k)

# ═════════════ VEO / CHECK LIST DE LABOR ═════════════
it('VEO-G-01', 'VEO', G, 'El trabajador tiene el PETS o estándar de la tarea en el frente y lo conoce', 'alta', 'Art. 38.4')
it('VEO-G-02', 'VEO', G, 'Se sigue la secuencia de pasos del PETS sin omitir ni alterar pasos', 'alta', 'Art. 44.b')
it('VEO-G-03', 'VEO', G, 'El IPERC continuo se llenó antes de iniciar y está firmado por el supervisor', 'alta', 'Art. 95')
it('VEO-G-04', 'VEO', G, 'Herramientas y equipos adecuados, inspeccionados (cinta del trimestre) y bien usados', 'media', 'Art. 143')
it('VEO-G-05', 'VEO', G, 'El trabajador está fuera de la línea de fuego y de puntos de atrapamiento', 'alta')
it('VEO-G-06', 'VEO', G, 'Si es trabajo de alto riesgo: PETAR vigente firmado y supervisión permanente', 'alta', 'Art. 130')
it('VEO-G-07', 'VEO', G, 'El equipo se comunica y coordina antes y durante la tarea', 'media')
for e, lst in {
    'mina': [('Se verificó ventilación, desatado y sostenimiento antes de ingresar a la labor', 'alta'),
             ('Se respeta la señalización y el bloqueo de labores', 'alta'),
             ('Equipos de perforación o carguío con check list de pre-uso', 'media')],
    'planta': [('Bloqueo y etiquetado antes de intervenir fajas, chancadoras o bombas', 'alta'),
               ('No se interviene equipos en movimiento ni se retiran guardas', 'alta'),
               ('Los reactivos se manipulan según su HDS', 'alta')],
    'taller': [('Bloqueo y etiquetado del equipo intervenido', 'alta'),
               ('Equipo calzado o soportado (tacos, caballetes) antes de trabajar debajo', 'alta'),
               ('Herramientas de poder usadas con sus guardas', 'media')],
    'almacen': [('Carga manual dentro del límite de 25 kg o con ayuda mecánica', 'media'),
                ('Montacargas operado por personal autorizado y con pre-uso', 'alta'),
                ('Bandeja antiderrame y puesta a tierra al trasegar combustibles o químicos', 'alta')],
    'campo': [('Distancia segura a equipos en movimiento y contacto visual con el operador', 'alta'),
              ('Área de trabajo delimitada y señalizada', 'media'),
              ('Se evalúa el clima: ante tormenta eléctrica se suspende y se va al refugio', 'alta')],
    'cantera': [('Distancia segura al borde de banco y talud', 'alta'),
                ('Coordinación con el operador de cargador o volquete', 'alta'),
                ('Se revisó el talud por material suelto antes de trabajar', 'alta')],
    'campamento': [('Productos de limpieza usados según su HDS y sin mezclarlos', 'media'),
                   ('Equipos de cocina o lavandería usados según su estándar', 'media'),
                   ('Para trabajos en altura menores se usa escalera inspeccionada', 'media')],
    'oficina': [('Postura adecuada y pausas activas', 'baja'),
                ('Se usa escalera (no sillas) para alcanzar objetos altos', 'media'),
                ('Equipos eléctricos usados de forma segura', 'media')],
}.items():
    for i, (t, k) in enumerate(lst, 1): it(f'VEO-{PRE[e]}-{i:02d}', 'VEO', E(e), t, k)

# ═════════════ INSPECCIÓN DE ÁREA ═════════════
it('INSP-G-01', 'INSP', G, 'Extintores operativos: manómetro en verde, precinto, tarjeta del mes, señalizados y accesibles', 'alta', 'Art. 143')
it('INSP-G-02', 'INSP', G, 'Señalización de seguridad y ruta de evacuación visibles; punto de reunión identificado', 'media', 'Art. 127')
for e, lst in {
    'mina': [('Ventilación adecuada en la labor: aire fresco, O₂ ≥ 19.5 % y gases bajo límites, medición registrada', 'alta'),
             ('Sostenimiento según recomendación geomecánica, sin rocas sueltas', 'alta'),
             ('Refugio o estación de emergencia abastecido y señalizado', 'alta')],
    'planta': [('Guardas completas en fajas, poleas y acoplamientos', 'alta'),
               ('Paradas de emergencia y cordones de parada operativos', 'alta'),
               ('Duchas y lavaojos operativos', 'alta')],
    'taller': [('Tableros eléctricos cerrados, rotulados, con diferencial y puesta a tierra', 'alta'),
               ('Máquinas con guardas y parada de emergencia operativa', 'alta'),
               ('Cilindros de gas asegurados con cadena y capuchón', 'alta')],
    'almacen': [('HDS disponibles y productos rotulados (SGA, rombo NFPA)', 'alta'),
                ('Estanterías ancladas y con capacidad rotulada', 'media'),
                ('Iluminación y ventilación adecuadas', 'media')],
    'campo': [('Bermas, taludes y bordes estables y señalizados', 'alta'),
              ('Vías con señalización, velocidad máxima y regado', 'media'),
              ('Estructuras y equipos temporales estables y asegurados', 'media')],
    'cantera': [('Altura de banco y ancho de berma según diseño', 'alta'),
                ('Bermas de seguridad en bordes de vía', 'alta'),
                ('Control de polvo con regado', 'media')],
    'campamento': [('Detectores de humo y luces de emergencia operativos', 'alta'),
                   ('Instalaciones eléctricas sin cables expuestos ni sobrecargas', 'alta'),
                   ('Agua potable y servicios higiénicos operativos', 'media')],
    'oficina': [('Instalaciones eléctricas sin cables expuestos ni tomacorrientes sobrecargados', 'media'),
                ('Luces de emergencia operativas', 'media'),
                ('Botiquín completo y con insumos vigentes', 'media'),
                ('Puestos de trabajo ergonómicos (silla regulable, pantalla a la altura de los ojos)', 'baja'),
                ('Estantes y archivadores altos anclados a la pared', 'media')],
}.items():
    for i, (t, k) in enumerate(lst, 1): it(f'INSP-{PRE[e]}-{i:02d}', 'INSP', E(e), t, k)

INSP_AREA = {
    'MINA-RAMPA': [('Rampa con gradiente, ancho, cunetas y bermas conformes; sin baches', 'media'),
                   ('Cruces, bahías y estaciones iluminados y señalizados', 'alta'),
                   ('Control de ingreso de personal en bocamina (tarjeta o registro)', 'alta'),
                   ('Tuberías y cables colgados y con código de colores', 'media'),
                   ('Muro o berma de seguridad en curvas y bordes', 'alta')],
    'MINA-TAJ': [('Labor desatada y desatado registrado al inicio de la guardia', 'alta'),
                 ('Frente revisado por tiros cortados o fallados antes de perforar', 'alta'),
                 ('Chimeneas y echaderos con parrilla o baranda y señalizados', 'alta'),
                 ('Medición de gases al ingreso: O₂ ≥ 19.5 %, CO y gases nitrosos bajo límites', 'alta'),
                 ('Escaleras y plataformas de acceso al tajeo en buen estado', 'media')],
    'MINA-CARG': [('Equipos con pre-uso, alarma de retroceso, luces y extintor', 'alta'),
                  ('Cámaras de carguío señalizadas; nadie en el radio de giro del equipo', 'alta'),
                  ('Operadores con licencia interna vigente', 'alta'),
                  ('Señalización de velocidad y prioridad de paso en la vía', 'media'),
                  ('Equipos estacionados con freno de parqueo y calzados', 'alta')],
    'MINA-SERV': [('Ventiladores con guardas, rejillas y control de caudal', 'alta'),
                  ('Manga de ventilación a la distancia del frente que fija el estándar', 'media'),
                  ('Bombas con tablero cerrado y puesta a tierra', 'alta'),
                  ('Pozas de bombeo o sedimentación con baranda y señalizadas', 'alta'),
                  ('Línea de relleno sin fugas y con válvulas operativas', 'media')],
    'POLVORIN': [('Polvorín autorizado, con candados, vigilancia y acceso restringido', 'alta'),
                 ('Explosivos y accesorios almacenados por separado', 'alta'),
                 ('Pararrayos y puesta a tierra operativos', 'alta'),
                 ('Registro (kárdex) de ingresos y salidas actualizado', 'media'),
                 ('Sin fuentes de ignición, combustibles ni celulares en el interior', 'alta')],
    'PRESA': [('Borde libre y nivel del espejo de agua registrados y dentro del rango de diseño', 'alta'),
              ('Piezómetros e hitos de control operativos y protegidos', 'media'),
              ('Talud sin filtraciones, grietas ni erosión visibles', 'alta'),
              ('Tuberías de relave sin fugas, con soportes y contención', 'alta'),
              ('Accesos a la coronación señalizados y con bermas', 'media')],
    'BOTADERO': [('Berma en el borde de descarga de al menos la mitad de la altura del neumático mayor', 'alta'),
                 ('Plataforma y talud sin grietas ni asentamientos', 'alta'),
                 ('Zona de descarga delimitada, con vigía o señalero', 'alta'),
                 ('Iluminación para el turno noche', 'media'),
                 ('Canales de coronación y drenajes limpios', 'media')],
    'VIAS': [('Señalización vial y límites de velocidad visibles', 'alta'),
             ('Bermas en bordes con desnivel', 'alta'),
             ('Regado para control de polvo', 'media'),
             ('Bahías de estacionamiento y cruce señalizadas', 'media'),
             ('Vehículos con pre-uso, circulina y pértiga cuando corresponde', 'alta')],
    'CANTERA': [('Bancos sin material colgado, con talud según diseño', 'alta'),
                ('Accesos con pendiente y ancho adecuados', 'media'),
                ('Equipos a distancia segura del borde de banco', 'alta'),
                ('Zona de excavación o voladura señalizada', 'alta'),
                ('Polvo controlado en el frente y en las vías', 'media')],
    'PL-CHAN': [('Guardas en fajas, poleas de cola y de cabeza', 'alta'),
                ('Cordón de parada de emergencia probado en toda la faja', 'alta'),
                ('Colector de polvo o regado operativo', 'media'),
                ('Pasarelas con barandas y rodapié', 'alta'),
                ('Candados y tarjetas disponibles en el tablero de bloqueo', 'media')],
    'PL-MOL': [('Guardas en piñón, catalina y acoplamientos del molino', 'alta'),
               ('Zona de giro del molino delimitada', 'alta'),
               ('Zona de ruido señalizada con uso obligatorio de protección auditiva', 'media'),
               ('Bombas y ciclones sin fugas de pulpa', 'media'),
               ('Puente grúa con inspección vigente', 'alta')],
    'PL-PROC': [('Celdas y tanques con barandas y rejillas completas', 'alta'),
                ('Detectores de gases operativos donde corresponda', 'alta'),
                ('Tuberías rotuladas por fluido y sentido de flujo', 'media'),
                ('Espesadores y pasarelas sin corrosión que comprometa su resistencia', 'media'),
                ('Filtros y bombas con guardas y bloqueo disponible', 'alta')],
    'PL-REACT': [('Reactivos con HDS a la vista y rotulados SGA', 'alta'),
                 ('Segregación por compatibilidad química', 'alta'),
                 ('Pozas de contención limpias y sin fisuras', 'media'),
                 ('Ventilación o extracción operativa', 'alta'),
                 ('Ducha y lavaojos a menos de 10 segundos de recorrido', 'alta')],
    'LAB': [('Campanas extractoras operativas', 'alta'),
            ('Reactivos rotulados y segregados por compatibilidad', 'alta'),
            ('Hornos y muflas con señalización de superficie caliente', 'media'),
            ('Ducha y lavaojos operativos', 'alta'),
            ('Cilindros de gas asegurados con cadena', 'alta')],
    'CASA-FUERZA': [('Subestación con acceso restringido y señalización de alta tensión', 'alta'),
                    ('Pértigas, guantes dieléctricos y alfombras con prueba vigente', 'alta'),
                    ('Grupos electrógenos con guardas y sin fugas de combustible', 'alta'),
                    ('Tableros rotulados y con diagrama unifilar', 'media'),
                    ('Puesta a tierra con medición vigente', 'media')],
    'TALLER-MANT': [('Gatas, elevadores y caballetes con capacidad rotulada e inspeccionados', 'alta'),
                    ('Esmeriles con guarda y luz entre piedra y apoyo de 3 mm o menos', 'alta'),
                    ('Fosa de inspección con baranda o tapa', 'alta'),
                    ('Compresora con válvula de alivio; mangueras con cable antilatigazo', 'alta'),
                    ('Lavado de piezas con solventes rotulados y bandeja', 'media')],
    'TALLER-ELEC': [('Banco de pruebas aislado y señalizado', 'alta'),
                    ('Multímetros y detectores de tensión calibrados y en buen estado', 'media'),
                    ('Herramientas aisladas certificadas', 'alta'),
                    ('Candados y tarjetas de bloqueo disponibles', 'media'),
                    ('Baterías en zona ventilada y sin fuentes de ignición', 'alta')],
    'TALLER-LLANT': [('Jaula de inflado operativa y en uso', 'alta'),
                     ('Manómetro calibrado y válvula de corte en la línea de aire', 'media'),
                     ('Llantas almacenadas estables y calzadas', 'alta'),
                     ('Lavadero con trampa de grasas operativa', 'media'),
                     ('Piso antideslizante y drenajes limpios', 'media')],
    'ALM-CEN': [('Montacargas con pre-uso, alarma de retroceso y circulina', 'alta'),
                ('Zona de maniobra demarcada, peatones separados', 'alta'),
                ('Racks y estanterías sin deformaciones', 'media'),
                ('Portones con topes y señalización', 'media'),
                ('Cilindros de gas asegurados y separados por tipo', 'alta')],
    'GRIFO': [('Cable de puesta a tierra disponible y operativo para cisternas y equipos', 'alta'),
              ('Kit antiderrame completo y bandejas de contención disponibles', 'alta'),
              ('Tubo respiradero a 1 m o más por encima del tanque', 'media'),
              ('Avisos de prohibición visibles: apagar motor, no fumar, no hacer fuego', 'alta'),
              ('Escalera, pasamanos y punto de anclaje del tanque en buen estado', 'alta'),
              ('Sistema de contención limpio: pozas, canal de coronación y trampa de grasas', 'media')],
    'RESIDUOS': [('Contenedores por tipo, con código de colores y tapa', 'media'),
                 ('Residuos peligrosos bajo techo, con contención y rotulados', 'alta'),
                 ('Registro de residuos actualizado', 'baja'),
                 ('Sin quema ni residuos fuera de los contenedores', 'media'),
                 ('Kit antiderrame disponible', 'alta')],
    'CAMP': [('Calentadores sin conexiones improvisadas y con ventilación', 'alta'),
             ('Balones de gas fuera de las habitaciones y asegurados', 'alta'),
             ('Habitaciones sin sobrecarga eléctrica', 'media'),
             ('Plan de evacuación publicado en cada pabellón', 'media'),
             ('Barandas de escaleras y pasillos en buen estado', 'media')],
    'COMEDOR': [('Campana extractora y ductos sin grasa acumulada', 'alta'),
                ('Cocinas y balones de GLP con válvulas y mangueras en buen estado', 'alta'),
                ('Cámara frigorífica con apertura desde el interior', 'alta'),
                ('Piso de cocina seco y antideslizante', 'media'),
                ('Extintor clase K para aceites de cocina', 'alta')],
    'POLI': [('Medicamentos vigentes y controlados', 'media'),
             ('Residuos biocontaminados en bolsa roja y punzocortantes en recipiente rígido', 'alta'),
             ('Ambulancia operativa y equipada', 'alta'),
             ('Balones de oxígeno asegurados y con carga', 'alta'),
             ('Camilla y equipos de rescate disponibles', 'media')],
    'SEG-IND': [('Camilla, botiquín y equipos de emergencia inspeccionados', 'alta'),
                ('Detectores de gases calibrados y con registro', 'alta'),
                ('Stock de EPP para reposición disponible', 'media')],
    'GEO': [('Muestras y testigos almacenados de forma estable', 'media'),
            ('Lámparas y equipos para salidas a mina cargados y en buen estado', 'media')],
    'MA': [('Preservantes y reactivos de muestreo rotulados y con HDS', 'media'),
           ('Equipos de monitoreo calibrados', 'media')],
    'MANT-OF': [('Planos y diagramas de bloqueo actualizados y disponibles', 'media'),
                ('Programa de mantenimiento preventivo vigente', 'baja')],
    'TI': [('Sala o rack de equipos ventilado y con acceso restringido', 'media'),
           ('UPS y baterías en buen estado', 'media')],
    'GS': [('Vehículo para salidas a comunidades con pre-uso del día', 'media')],
}
for a, lst in INSP_AREA.items():
    for i, (t, k) in enumerate(lst, 1): it(f'INSP-{a}-{i:02d}', 'INSP', A(a), t, k)

# ═════════════ PROCEDIMIENTOS (VEO) ═════════════
PROCS = [{
    'codigo': 'PSP-ALM09-02', 'version': '11 (05/02/2026)', 'areas': ['GRIFO', 'ALM-CEN'],
    'nombre': 'Recepción, almacenamiento y despacho de combustible',
    'pasos': [
        'Verificar la documentación (hoja de carguío y guías de remisión) y que el combustible corresponda a la Unidad',
        'Colocar el cable de descarga de la cisterna a tierra antes de cualquier tarea',
        'Llenar orden de trabajo, IPERC continuo y check list de arnés y de manguera de descarga',
        'Revisar rombo NFPA, etiquetado SGA y HDS del combustible',
        'Verificar los precintos de seguridad y pedir el kit antiderrame del cisternero',
        'Verificar que el peso en balanza no difiera más de 300 kg del pesaje inicial',
        'Despichar con bandeja de contención; medir temperatura y altura tras 5 a 10 minutos de reposo',
        'Ventilar abriendo las bocas, cerrar las válvulas de otros tanques y abrir lentamente la descarga',
        'Subir al tanque con pasamanos, anclado con arnés y línea de vida de dos colas',
        'Despachar con bandeja antiderrame y pinza de puesta a tierra; nunca con tormenta eléctrica ni con luz artificial',
    ],
    'preguntas': [
        ('¿Qué se hace antes de cualquier tarea de descarga de combustible?',
         ['Colocar el cable de descarga de la cisterna a tierra', 'Abrir la válvula de descarga', 'Medir la temperatura', 'Firmar el acta de recepción'], 0),
        ('¿Cuál es la diferencia máxima de peso permitida entre la balanza y el pesaje inicial?', ['100 kg', '300 kg', '500 kg', '1000 kg'], 1),
        ('¿Cuánto reposa la cisterna antes de medir temperatura y altura del combustible?', ['1 minuto', '5 a 10 minutos', '30 minutos', '1 hora'], 1),
        ('¿Con qué se ancla el personal en la parte superior del tanque?',
         ['No necesita anclaje si hay barandas', 'Cinturón de seguridad', 'Arnés y línea de vida de dos colas', 'Arnés con una sola línea'], 2),
        ('¿Qué guante se usa en todo momento según el procedimiento?', ['Cuero', 'Neopreno', 'Algodón', 'Ninguno'], 1),
        ('¿En qué condición NO se realiza la descarga ni el despacho?',
         ['Con luz natural', 'Con tormenta eléctrica o solo con luz artificial', 'Con viento leve', 'Con el supervisor presente'], 1),
        ('¿Qué se coloca bajo el tanque del equipo antes de despachar?', ['Un balde', 'Cartón', 'Bandeja contra derrames', 'Nada'], 2),
        ('¿Cuánto debe sobresalir el tubo respiradero por encima del tanque?', ['10 cm', '50 cm', 'No menos de 1 metro', 'No es necesario'], 2),
        ('¿Cuándo se mide el stock del tanque de combustible?', ['Todos los días', 'Lunes a las 8:00', 'Miércoles y domingos a las 11:00', 'Viernes al cierre'], 2),
        ('¿Qué filtros lleva el respirador de media cara?', ['N95 para polvo', '6003 para gases', 'Sin filtro', 'Filtro de soldadura'], 1),
        ('Antes de abrir lentamente la válvula de descarga, ¿qué se asegura?',
         ['Que las válvulas de ingreso a otros tanques estén cerradas', 'Que el motor siga encendido', 'Que el vale esté firmado', 'Que haya luz artificial'], 0),
        ('¿Qué formatos llena el personal antes de la descarga?',
         ['Solo el vale de consumo', 'Orden de trabajo, IPERC continuo y check list de arnés y de manguera', 'Solo el acta de recepción', 'Ninguno'], 1),
    ],
}]

def q(s): return "'" + str(s).replace("'", "''") + "'"

def generar(ruta_sql):
    with open('matriz/v3_items.csv', 'w', newline='', encoding='utf-8') as f:
        w = csv.writer(f); w.writerow(['Código', 'Módulo', 'Alcance', 'Para', 'Ítem a verificar', 'Criticidad', 'Referencia'])
        for c in items: w.writerow(c)
    out = ['-- Contenido v3 generado por matriz/v3_contenido.py', '']
    out.append("insert into public.ds024_areas (codigo, nombre, tipo, entorno, orden, activo, oculta_s7_t3) values\n  " + ',\n  '.join(
        f"({q(cod)}, {q(nom)}, {q('oficina' if ent == 'oficina' else 'operativa')}, {q(ent)}, {orden}, true, {'true' if ent == 'oficina' else 'false'})"
        for cod, nom, ent, orden in AREAS) +
        "\non conflict (codigo) do update set nombre = excluded.nombre, entorno = excluded.entorno, orden = excluded.orden, activo = true;")
    out.append(f"update public.ds024_areas set activo = false where codigo in ({', '.join(q(c) for c in INACTIVAS)});")
    out.append("insert into public.ds024_cargos (nombre, categoria, orden) values " + ', '.join(
        f"({q(n)}, {q(cat)}, {i})" for cat, ns in CARGOS for i, n in enumerate(ns)) +
        " on conflict (nombre) do update set categoria = excluded.categoria, orden = excluded.orden;")
    out.append('update public.ds024_m_items set activo = false;')
    for mod in ['OL', 'EPP', 'VEO', 'INSP']:
        filas = [(i, x) for i, x in enumerate(items) if x[1] == mod]
        out.append(f"-- {mod}\ninsert into public.ds024_m_items (codigo, modulo, alcance, para, texto, criticidad, referencia, orden) values\n  " +
                   ',\n  '.join(f"({q(c)}, {q(m)}, {q(a)}, {q(p)}, {q(t)}, {q(k)}, {q(r) if r else 'null'}, {i})"
                                for i, (c, m, a, p, t, k, r) in filas) +
                   "\non conflict (codigo) do update set modulo = excluded.modulo, alcance = excluded.alcance, para = excluded.para, "
                   "texto = excluded.texto, criticidad = excluded.criticidad, referencia = excluded.referencia, orden = excluded.orden, activo = true;")
    for p in PROCS:
        preg = [{'p': a, 'opciones': o, 'correcta': c} for a, o, c in p['preguntas']]
        out.append(f"insert into public.ds024_m_procedimientos (codigo, nombre, version, areas, pasos, preguntas) values "
                   f"({q(p['codigo'])}, {q(p['nombre'])}, {q(p['version'])}, array[{', '.join(q(a) for a in p['areas'])}]::text[], "
                   f"{q(json.dumps(p['pasos'], ensure_ascii=False))}::jsonb, {q(json.dumps(preg, ensure_ascii=False))}::jsonb) "
                   f"on conflict (codigo) do update set nombre = excluded.nombre, version = excluded.version, areas = excluded.areas, "
                   f"pasos = excluded.pasos, preguntas = excluded.preguntas, actualizado_en = now();")
    open(ruta_sql, 'w', encoding='utf-8').write('\n'.join(out) + '\n')
    assert len({c[0] for c in items}) == len(items), 'códigos repetidos'
    print(f'{len(AREAS)} áreas, {sum(len(n) for _, n in CARGOS)} cargos, {len(items)} ítems, {len(PROCS)} procedimientos → {ruta_sql}')

if __name__ == '__main__':
    generar(sys.argv[1])
