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
] as const;
export type Frecuencia = (typeof FRECUENCIAS)[number];

export const EVIDENCIAS = ['Foto', 'Dato', 'Selección', 'Formulario', 'Automático', 'Ninguna'] as const;
export type EvidenciaTipo = (typeof EVIDENCIAS)[number];

/** Respuestas de "¿Qué harás hoy?" */
export const ACTIVIDADES = [
  { id: 'campo', etiqueta: 'Salir a campo' },
  { id: 'operar', etiqueta: 'Operar equipos' },
  { id: 'manipular', etiqueta: 'Manipular cargas o reactivos' },
  { id: 'intervenir', etiqueta: 'Intervenir equipos' },
  { id: 'caliente', etiqueta: 'Trabajos en caliente' },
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
