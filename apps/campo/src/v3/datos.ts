// v3: paquete offline, sesión activa del celular, cola de envío y estado de la persona.
import { semanaDe, type Categoria, type Cuotas, type Entorno, type ItemModulo, type Modulo, type Pregunta } from '@ds024/core';
import { llamar, subirFirmado } from '../api';
import { db, guardarKV, leerKV, type DesviacionLocal, type Sesion } from '../db';

export interface AreaV3 {
  id: string;
  codigo: string;
  nombre: string;
  entorno: Entorno;
  orden: number;
}
export interface Procedimiento {
  id: string;
  codigo: string;
  nombre: string;
  version: string | null;
  areas: string[];
  pasos: string[];
  preguntas: Pregunta[];
}
export interface EstadoServidor {
  semana: string;
  registros_semana: { uuid: string; modulo: Modulo; area_id: string; terminado_en: string }[];
  desviaciones: DesviacionLocal[];
}
export interface PaqueteV3 {
  generado_en: string;
  version: 3;
  areas: AreaV3[];
  items: ItemModulo[];
  procedimientos: Procedimiento[];
  peligros: string[];
  cuotas: Cuotas;
  estado: EstadoServidor;
  persona: { id: string; nombre: string; cargo: string | null; categoria: Categoria; area_id: string; activo: boolean };
}

export type SesionV3 = Sesion & { cargo?: string | null; categoria?: Categoria };

// ── Sesión activa: queda abierta en el celular hasta que la persona sale ──────
export async function sesionActiva(): Promise<SesionV3 | undefined> {
  const id = await leerKV<string>('sesion_activa');
  return id ? ((await db.sesiones.get(id)) as SesionV3 | undefined) : undefined;
}
export const activarSesion = (id: string) => guardarKV('sesion_activa', id);
export const cerrarSesion = () => guardarKV('sesion_activa', null);

export function categoriaDe(s: SesionV3, p?: PaqueteV3): Categoria {
  if (p?.persona?.id === s.trabajador_id && p.persona.categoria) return p.persona.categoria;
  return s.categoria ?? (s.rol === 'supervisor' ? 'campo' : 'trabajador');
}

// ── Paquete ───────────────────────────────────────────────────────────────────
export const leerPaqueteV3 = () => leerKV<PaqueteV3>('paquete_v3');

/** Descarga el paquete completo (o solo el estado) de la persona. Sin red, devuelve lo guardado. */
export async function refrescarPaquete(s: SesionV3, completo = false): Promise<PaqueteV3 | undefined> {
  const actual = await leerPaqueteV3();
  const mismoDueno = actual?.persona?.id === s.trabajador_id;
  try {
    if (!completo && actual && mismoDueno && Date.now() - new Date(actual.generado_en).getTime() < 6 * 3_600_000) {
      const r = await llamar<{ estado: EstadoServidor; persona: PaqueteV3['persona'] }>('ds024-m-paquete', { token: s.token, solo_estado: true });
      const nuevo = { ...actual, estado: r.estado, persona: r.persona };
      await guardarKV('paquete_v3', nuevo);
      await fusionarDesviaciones(s.trabajador_id, r.estado.desviaciones);
      return nuevo;
    }
    const p = await llamar<PaqueteV3>('ds024-m-paquete', { token: s.token }, 60_000);
    await guardarKV('paquete_v3', p);
    await guardarKV('ultima_sync', Date.now());
    await fusionarDesviaciones(s.trabajador_id, p.estado.desviaciones);
    return p;
  } catch {
    return mismoDueno ? actual : undefined;
  }
}

/** Las desviaciones del servidor reemplazan a las locales ya enviadas; las que aún no se envían se conservan. */
async function fusionarDesviaciones(trabajador: string, del_servidor: DesviacionLocal[]) {
  const pendientesLev = new Set((await db.m_levantamientos.where('trabajador_id').equals(trabajador).toArray()).filter((l) => l.estado !== 'enviado').map((l) => l.id));
  const registrosPend = new Set(
    (await db.m_registros.where('trabajador_id').equals(trabajador).toArray()).filter((r) => r.estado !== 'enviado').map((r) => r.uuid),
  );
  await db.transaction('rw', db.m_desviaciones, async () => {
    const locales = await db.m_desviaciones.where('trabajador_id').equals(trabajador).toArray();
    const ids = new Set(del_servidor.map((d) => d.id));
    for (const l of locales) if (!ids.has(l.id) && !registrosPend.has(l.registro_uuid)) await db.m_desviaciones.delete(l.id);
    for (const d of del_servidor) {
      if (pendientesLev.has(d.id)) continue; // el levantamiento local manda hasta que se envíe
      await db.m_desviaciones.put({ ...d, trabajador_id: trabajador });
    }
  });
}

// ── Progreso de la semana: servidor + lo guardado en este celular ─────────────
export async function hechosSemana(s: SesionV3, p?: PaqueteV3): Promise<{ uuid: string; modulo: Modulo; area_id: string }[]> {
  const sem = semanaDe();
  const map = new Map<string, { uuid: string; modulo: Modulo; area_id: string }>();
  if (p?.estado?.semana === sem && p.persona?.id === s.trabajador_id) for (const r of p.estado.registros_semana) map.set(r.uuid, r);
  const locales = await db.m_registros.where('trabajador_id').equals(s.trabajador_id).filter((r) => r.semana === sem).toArray();
  for (const r of locales) map.set(r.uuid, { uuid: r.uuid, modulo: r.modulo as Modulo, area_id: r.area_id });
  return [...map.values()];
}

// ── Cola de envío ─────────────────────────────────────────────────────────────
const BACKOFF_MAX_MS = 5 * 60_000;
interface RespSync {
  uuid: string;
  completo: boolean;
  fotos: { id: string; path: string; url: string }[];
}
interface RespLev {
  id: string;
  completo: boolean;
  foto?: { path: string; url: string };
}

async function token(trabajador: string): Promise<string> {
  const s = await db.sesiones.get(trabajador);
  if (!s) throw new Error('No hay sesión de esta persona en el celular');
  return s.token;
}

async function enviarRegistro(uuid: string) {
  const reg = await db.m_registros.get(uuid);
  if (!reg) return;
  const t = await token(reg.trabajador_id);
  await db.m_registros.update(uuid, { estado: 'enviando' });
  let r = await llamar<RespSync>('ds024-m-sync', { token: t, accion: 'registro', registro: { ...reg.payload, reloj_envio: new Date().toISOString() } });
  for (let vuelta = 0; vuelta < 2 && !r.completo; vuelta++) {
    for (const f of r.fotos) {
      const b = await db.blobs.get(f.id);
      if (b) await subirFirmado(f.url, b.blob);
    }
    r = await llamar<RespSync>('ds024-m-sync', { token: t, accion: 'confirmar', uuid });
  }
  if (!r.completo) throw new Error('El servidor aún no recibe todas las fotos');
  await db.m_registros.update(uuid, { estado: 'enviado', enviado_en: Date.now(), error: undefined });
}

async function enviarLevantamiento(id: string) {
  const l = await db.m_levantamientos.get(id);
  if (!l) return;
  const t = await token(l.trabajador_id);
  await db.m_levantamientos.update(id, { estado: 'enviando' });
  let r = await llamar<RespLev>('ds024-m-sync', {
    token: t,
    accion: 'levantar',
    levantamiento: { id, descripcion: l.descripcion, levantado_en: l.levantado_en },
  });
  if (!r.completo && r.foto) {
    const b = await db.blobs.get(`lev-${id}`);
    if (b) await subirFirmado(r.foto.url, b.blob);
    r = await llamar<RespLev>('ds024-m-sync', { token: t, accion: 'confirmar_levantamiento', id });
  }
  if (!r.completo) throw new Error('El servidor aún no recibe la foto del levantamiento');
  await db.m_levantamientos.update(id, { estado: 'enviado', error: undefined });
}

let enCurso: Promise<{ enviados: number; pendientes: number; error?: string }> | null = null;

export function sincronizarV3() {
  if (!enCurso) enCurso = ejecutar().finally(() => (enCurso = null));
  return enCurso;
}

async function ejecutar() {
  const ahora = Date.now();
  let enviados = 0;
  let ultimoError: string | undefined;
  const regs = await db.m_registros.where('estado').anyOf('pendiente', 'error', 'enviando').sortBy('creado_en');
  for (const r of regs) {
    if (r.proximo_intento > ahora) continue;
    try {
      await enviarRegistro(r.uuid);
      enviados++;
    } catch (e) {
      ultimoError = (e as Error).message;
      const intentos = r.intentos + 1;
      await db.m_registros.update(r.uuid, { estado: 'error', intentos, error: ultimoError, proximo_intento: Date.now() + Math.min(2 ** intentos * 1000, BACKOFF_MAX_MS) });
      if ((e as { status?: number }).status === 0) break;
    }
  }
  // Levantamientos después de los registros: la desviación tiene que existir en el servidor
  const levs = await db.m_levantamientos.where('estado').anyOf('pendiente', 'error', 'enviando').toArray();
  for (const l of levs) {
    if (l.proximo_intento > ahora) continue;
    try {
      await enviarLevantamiento(l.id);
      enviados++;
    } catch (e) {
      ultimoError = (e as Error).message;
      const intentos = l.intentos + 1;
      await db.m_levantamientos.update(l.id, { estado: 'error', intentos, error: ultimoError, proximo_intento: Date.now() + Math.min(2 ** intentos * 1000, BACKOFF_MAX_MS) });
      if ((e as { status?: number }).status === 0) break;
    }
  }
  if (enviados) await guardarKV('ultima_sync', Date.now());
  // Fotos de lo ya enviado hace más de 7 días: se liberan del celular
  const limite = Date.now() - 7 * 86_400_000;
  const viejos = await db.m_registros.where('estado').equals('enviado').filter((r) => (r.enviado_en ?? 0) < limite).primaryKeys();
  if (viejos.length) await db.blobs.where('registro_uuid').anyOf(viejos as string[]).delete();
  const pendientes =
    (await db.m_registros.where('estado').anyOf('pendiente', 'error', 'enviando').count()) +
    (await db.m_levantamientos.where('estado').anyOf('pendiente', 'error', 'enviando').count());
  return { enviados, pendientes, error: ultimoError };
}
