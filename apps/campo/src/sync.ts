// Motor de sincronización. Se usa desde la página y desde el service worker (Background Sync).
// Orden: primero los datos del registro, luego fotos y firmas. Reintentos con backoff exponencial.
import { llamar, subirFirmado } from './api';
import { db, guardarKV, leerKV, type Paquete } from './db';

interface Subida {
  id?: string;
  path: string;
  url: string;
}
interface RespuestaSync {
  uuid: string;
  duplicado: boolean;
  completo: boolean;
  subir: { evidencias: Subida[]; firma: Subida | null; firma_supervisor: Subida | null };
}

const BACKOFF_MAX_MS = 5 * 60_000;
let enCurso: Promise<ResultadoSync> | null = null;

export interface ResultadoSync {
  enviados: number;
  pendientes: number;
  error?: string;
}

async function subirFaltantes(uuid: string, r: RespuestaSync): Promise<void> {
  for (const e of r.subir.evidencias) {
    const b = await db.blobs.get(e.id!);
    if (b) await subirFirmado(e.url, b.blob);
  }
  if (r.subir.firma) {
    const b = await db.blobs.get(`${uuid}.firma`);
    if (b) await subirFirmado(r.subir.firma.url, b.blob);
  }
  if (r.subir.firma_supervisor) {
    const b = await db.blobs.get(`${uuid}.firma_supervisor`);
    if (b) await subirFirmado(r.subir.firma_supervisor.url, b.blob);
  }
}

async function enviarUno(uuid: string): Promise<void> {
  const reg = await db.registros.get(uuid);
  if (!reg) return;
  const ses = await db.sesiones.get(reg.trabajador_id);
  if (!ses) throw new Error('No hay sesión de esta persona en el celular');
  await db.registros.update(uuid, { estado: 'enviando' });

  // 1) Datos (idempotente por UUID)
  let r = await llamar<RespuestaSync>('ds024-sync-registro', {
    token: ses.token,
    accion: 'datos',
    registro: { ...reg.payload, reloj_envio: new Date().toISOString() },
  });
  // 2) Fotos y firmas que falten, y confirmación
  for (let vuelta = 0; vuelta < 2 && !r.completo; vuelta++) {
    await subirFaltantes(uuid, r);
    r = await llamar<RespuestaSync>('ds024-sync-registro', { token: ses.token, accion: 'confirmar', uuid });
  }
  if (!r.completo) throw new Error('El servidor aún no recibe todas las fotos');
  await db.registros.update(uuid, { estado: 'enviado', enviado_en: Date.now(), error: undefined });
}

async function ejecutar(): Promise<ResultadoSync> {
  const ahora = Date.now();
  const cola = await db.registros.where('estado').anyOf('pendiente', 'error', 'enviando').sortBy('creado_en');
  let enviados = 0;
  let ultimoError: string | undefined;
  for (const reg of cola) {
    if (reg.proximo_intento > ahora) continue;
    try {
      await enviarUno(reg.uuid);
      enviados++;
    } catch (e) {
      const intentos = reg.intentos + 1;
      ultimoError = (e as Error).message;
      await db.registros.update(reg.uuid, {
        estado: 'error',
        intentos,
        error: ultimoError,
        proximo_intento: Date.now() + Math.min(2 ** intentos * 1000, BACKOFF_MAX_MS),
      });
      if ((e as { status?: number }).status === 0) break; // sin red: no insistir con el resto
    }
  }
  if (enviados > 0) await guardarKV('ultima_sync', Date.now());
  await limpiarAntiguos();
  const pendientes = await db.registros.where('estado').anyOf('pendiente', 'error', 'enviando').count();
  return { enviados, pendientes, error: ultimoError };
}

/** Sincroniza la cola. Si ya hay una sincronización en curso, devuelve esa. */
export function sincronizar(): Promise<ResultadoSync> {
  if (!enCurso) enCurso = ejecutar().finally(() => (enCurso = null));
  return enCurso;
}

/** Borra fotos de registros enviados hace más de 7 días */
async function limpiarAntiguos(): Promise<void> {
  const limite = Date.now() - 7 * 86_400_000;
  const viejos = await db.registros.where('estado').equals('enviado').filter((r) => (r.enviado_en ?? 0) < limite).primaryKeys();
  if (viejos.length) await db.blobs.where('registro_uuid').anyOf(viejos as string[]).delete();
}

/** Descarga el paquete offline si cambió la versión de la matriz o del padrón. */
export async function actualizarPaquete(forzar = false): Promise<Paquete | undefined> {
  const actual = await leerKV<Paquete>('paquete');
  const ultima = await leerKV<string>('ultima_sesion');
  const ses = (ultima ? await db.sesiones.get(ultima) : undefined) ?? (await db.sesiones.toCollection().first());
  if (!ses) return actual;
  if (actual && !forzar) {
    const v = await llamar<{ matriz_version: number; padron_version: number }>('ds024-paquete-offline', {
      token: ses.token,
      solo_version: true,
    });
    await guardarKV('ultima_sync', Date.now());
    if (v.matriz_version === actual.matriz_version && v.padron_version === actual.padron_version) {
      await guardarKV('paquete_revisado', Date.now());
      return actual;
    }
  }
  const nuevo = await llamar<Paquete>('ds024-paquete-offline', { token: ses.token }, 60_000);
  await guardarKV('paquete', nuevo);
  await guardarKV('paquete_revisado', Date.now());
  await guardarKV('ultima_sync', Date.now());
  return nuevo;
}
