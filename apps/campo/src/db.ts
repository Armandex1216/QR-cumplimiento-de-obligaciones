// IndexedDB (Dexie): paquete offline, sesiones, registros, fotos/firmas y cola de sincronización.
import Dexie, { type Table } from 'dexie';
import type { Area, Autorizacion, Item, Obligacion, Rol, Zona } from '@ds024/core';

export interface TrabajadorPadron {
  id: string;
  nombre: string;
  area_id: string;
  rol: Rol;
  es_auditor: boolean;
  supervisor_id: string | null;
}

export interface PinGuardado {
  hash: string;
  salt: string;
  iter: number;
}

export interface Paquete {
  generado_en: string;
  matriz_version: number;
  padron_version: number;
  areas: Area[];
  zonas: Zona[];
  obligaciones: Obligacion[];
  items: Item[];
  trabajadores: TrabajadorPadron[];
  firmantes: { id: string; dni: string; codigo: string | null; pin: PinGuardado }[];
  autorizaciones: Autorizacion[];
  pets: { id: string; area_id: string | null; codigo: string; nombre: string }[];
  capacitaciones: { area_id: string; fecha: string; tema: string }[];
  peligros: string[];
  acciones_inmediatas: string[];
  configuracion: Record<string, unknown>;
  periodicos: { item_codigo: string; area_id: string; periodo: string }[];
}

export interface Sesion {
  trabajador_id: string;
  dni: string;
  codigo: string | null;
  nombre: string;
  rol: Rol;
  es_auditor: boolean;
  area_id: string;
  supervisor_id: string | null;
  token: string;
  pin: PinGuardado;
  intentos: number;
  bloqueado_hasta: number | null;
}

export type EstadoRegistro = 'pendiente' | 'enviando' | 'enviado' | 'error';

export interface RegistroLocal {
  uuid: string;
  estado: EstadoRegistro;
  creado_en: number;
  trabajador_id: string;
  area_id: string;
  fecha_local: string;
  resumen: string;
  payload: Record<string, unknown> & {
    respuestas: { item_codigo: string; valor: string }[];
    periodicos: { item_codigo: string; periodo: string }[];
  };
  intentos: number;
  proximo_intento: number;
  error?: string;
  enviado_en?: number;
}

export interface BlobLocal {
  /** id de evidencia, o `${uuid}.firma` / `${uuid}.firma_supervisor` */
  id: string;
  registro_uuid: string | null;
  blob: Blob;
  creado_en: number;
}

// ── v3: módulos por área ─────────────────────────────────────────────
export interface RegistroModuloLocal {
  uuid: string;
  estado: EstadoRegistro;
  creado_en: number;
  trabajador_id: string;
  area_id: string;
  modulo: string;
  semana: string;
  payload: Record<string, unknown>;
  resumen: string;
  intentos: number;
  proximo_intento: number;
  error?: string;
  enviado_en?: number;
}
export interface LevantamientoLocal {
  id: string; // id de la desviación
  estado: EstadoRegistro;
  creado_en: number;
  trabajador_id: string;
  descripcion: string;
  levantado_en: string;
  intentos: number;
  proximo_intento: number;
  error?: string;
}
/** Desviación tal como la ve la persona (del servidor o recién creada en el celular) */
export interface DesviacionLocal {
  id: string;
  registro_uuid: string;
  trabajador_id: string;
  area_id: string;
  modulo: string;
  item_texto: string;
  descripcion: string;
  criticidad: 'alta' | 'media' | 'baja';
  plazo: string;
  creado_en: string;
  estado: 'abierta' | 'levantada';
  levantado_en?: string | null;
  levantamiento_desc?: string | null;
  foto_id?: string;
}

class BaseDS024 extends Dexie {
  m_registros!: Table<RegistroModuloLocal, string>;
  m_levantamientos!: Table<LevantamientoLocal, string>;
  m_desviaciones!: Table<DesviacionLocal, string>;
  kv!: Table<{ clave: string; valor: unknown }, string>;
  sesiones!: Table<Sesion, string>;
  registros!: Table<RegistroLocal, string>;
  blobs!: Table<BlobLocal, string>;

  constructor() {
    super('ds024-campo');
    this.version(1).stores({
      kv: 'clave',
      sesiones: 'trabajador_id, dni, codigo',
      registros: 'uuid, estado, trabajador_id, area_id, fecha_local, creado_en',
      blobs: 'id, registro_uuid, creado_en',
    });
    this.version(2).stores({
      m_registros: 'uuid, estado, trabajador_id, semana, creado_en',
      m_levantamientos: 'id, estado, trabajador_id',
      m_desviaciones: 'id, trabajador_id, estado, plazo',
    });
  }
}

export const db = new BaseDS024();

export async function leerKV<T>(clave: string): Promise<T | undefined> {
  return (await db.kv.get(clave))?.valor as T | undefined;
}

export async function guardarKV(clave: string, valor: unknown): Promise<void> {
  await db.kv.put({ clave, valor });
}

export const leerPaquete = () => leerKV<Paquete>('paquete');
