// Tipos compartidos entre la PWA de campo, el panel y los scripts.

export type Rol = 'supervisor' | 'colaborador';
export type RolApp = Rol | 'auditor';
export type TipoArea = 'oficina' | 'operativa';

export const FRECUENCIAS = [
  'Diaria',
  'Semanal',
  'Mensual',
  'Al salir a campo',
  'Al operar',
  'Al usar',
  'Al manipular',
  'Al intervenir',
  'Cuando ocurra',
  'Según programa',
  // Trabajos de alto riesgo (Art. 129 DS 024-2016-EM) y conducción
  'Al realizar trabajo de alto riesgo',
  'Al trabajar en altura',
  'Al trabajar en caliente',
  'Al ingresar a espacio confinado',
  'Al excavar',
  'Al izar cargas',
  'Al intervenir energía eléctrica',
  'Al conducir',
] as const;
export type Frecuencia = (typeof FRECUENCIAS)[number];

export const EVIDENCIAS = ['Foto', 'Dato', 'Selección', 'Formulario', 'Automático', 'Ninguna'] as const;
export type EvidenciaTipo = (typeof EVIDENCIAS)[number];

/** Respuestas de "¿Qué harás hoy?" */
export const ACTIVIDADES = [
  { id: 'campo', etiqueta: 'Salir a campo', ayuda: 'Recorrer o trabajar fuera de la oficina', alto_riesgo: false },
  { id: 'operar', etiqueta: 'Operar equipos', ayuda: 'Máquinas, montacargas, equipos móviles', alto_riesgo: false },
  { id: 'conducir', etiqueta: 'Conducir vehículo', ayuda: 'Camioneta, bus o vehículo liviano', alto_riesgo: false },
  { id: 'manipular', etiqueta: 'Manipular cargas o químicos', ayuda: 'Carga manual, reactivos, combustibles', alto_riesgo: false },
  { id: 'intervenir', etiqueta: 'Mantenimiento de equipos', ayuda: 'Intervenir, reparar o limpiar equipos', alto_riesgo: false },
  { id: 'altura', etiqueta: 'Trabajo en altura', ayuda: 'A 1.80 m o más sobre el piso', alto_riesgo: true },
  { id: 'caliente', etiqueta: 'Trabajo en caliente', ayuda: 'Soldar, cortar, esmerilar, llama abierta', alto_riesgo: true },
  { id: 'confinado', etiqueta: 'Espacio confinado', ayuda: 'Tanques, tolvas, buzones, chimeneas', alto_riesgo: true },
  { id: 'excavacion', etiqueta: 'Excavación o zanja', ayuda: 'De 1.50 m de profundidad o más', alto_riesgo: true },
  { id: 'izaje', etiqueta: 'Izaje de cargas', ayuda: 'Grúa, puente grúa, tecle, montacargas con carga suspendida', alto_riesgo: true },
  { id: 'electrico', etiqueta: 'Trabajo eléctrico', ayuda: 'Tableros, líneas, alta tensión', alto_riesgo: true },
] as const;
export type Actividad = (typeof ACTIVIDADES)[number]['id'];

/** Valor especial de area_ref */
export const AREA_BASE = 'BASE';
export const AREA_OFICINAS = 'OFICINAS';

export interface Item {
  codigo: string;
  /** 'BASE' | 'OFICINAS' | código de área */
  area_ref: string;
  /** código de sub-zona o null */
  zona_codigo: string | null;
  rol: Rol;
  obligacion_codigo: string; // S1..S7 | T1..T7
  articulo: string; // ej. 38.11, 44.d
  texto: string;
  evidencia_tipo: EvidenciaTipo;
  evidencia_detalle: string | null;
  frecuencia: Frecuencia;
  permite_na: boolean;
  orden: number;
}

export interface Obligacion {
  codigo: string;
  rol: Rol;
  nombre: string;
  articulo: string;
}

export interface Area {
  id: string;
  codigo: string;
  nombre: string;
  tipo: TipoArea;
  oculta_s7_t3: boolean;
  gps_requerido: boolean;
  lat?: number | null;
  lng?: number | null;
  radio_m?: number | null;
}

export interface Zona {
  id: string;
  area_id: string;
  codigo: string;
  nombre: string;
}

export interface Autorizacion {
  trabajador_id: string;
  equipo: string;
  numero: string;
  vence: string; // YYYY-MM-DD
}

export type ValorRespuesta = 'cumple' | 'no_cumple' | 'na';

export interface CodigoQR {
  area: string;
  zona: string | null;
}
