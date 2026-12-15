import { SUPABASE_ANON_KEY, SUPABASE_URL } from './config';

export class ErrorApi extends Error {
  constructor(
    mensaje: string,
    public status: number,
  ) {
    super(mensaje);
  }
}

/** Llama a una Edge Function del módulo. Solo usa la clave pública. */
export async function llamar<T>(funcion: string, cuerpo: unknown, timeoutMs = 20_000): Promise<T> {
  if (!SUPABASE_URL) throw new ErrorApi('Falta configurar VITE_SUPABASE_URL', 0);
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const r = await fetch(`${SUPABASE_URL}/functions/v1/${funcion}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', apikey: SUPABASE_ANON_KEY },
      body: JSON.stringify(cuerpo),
      signal: ctrl.signal,
    });
    const datos = await r.json().catch(() => ({}));
    if (!r.ok) throw new ErrorApi(datos.error ?? `Error ${r.status}`, r.status);
    return datos as T;
  } catch (e) {
    if (e instanceof ErrorApi) throw e;
    throw new ErrorApi('Sin conexión con el servidor', 0);
  } finally {
    clearTimeout(t);
  }
}

/** Sube un archivo a una URL firmada de Supabase Storage (idempotente: misma ruta, upsert). */
export async function subirFirmado(url: string, blob: Blob): Promise<void> {
  const r = await fetch(url, {
    method: 'PUT',
    headers: { 'Content-Type': blob.type || 'application/octet-stream', 'x-upsert': 'true' },
    body: blob,
  });
  if (!r.ok) throw new ErrorApi(`No se pudo subir el archivo (${r.status})`, r.status);
}
