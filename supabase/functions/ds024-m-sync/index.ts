// v3: recepción idempotente de módulos y levantamientos de desviaciones.
//  { accion: 'registro', registro }      → guarda (ds024_m_ingresar) y devuelve URLs firmadas para las fotos que faltan
//  { accion: 'confirmar', uuid }          → revisa en Storage qué fotos llegaron
//  { accion: 'levantar', levantamiento }  → marca la desviación como levantada y devuelve URL para su foto
//  { accion: 'confirmar_levantamiento', id }
import { admin, CORS, json, trabajadorDeToken } from '../_shared/comun.ts';

const BUCKET = 'ds024-evidencias';

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (req.method !== 'POST') return json({ error: 'Método no permitido' }, 405);
  const cuerpo = await req.json().catch(() => null);
  if (!cuerpo) return json({ error: 'Solicitud inválida' }, 400);
  const sb = admin();
  const yo = await trabajadorDeToken(sb, cuerpo.token);
  if (!yo) return json({ error: 'Sesión no válida' }, 401);

  const firmar = async (path: string) => {
    const { data, error } = await sb.storage.from(BUCKET).createSignedUploadUrl(path, { upsert: true });
    if (error) throw error;
    return data.signedUrl;
  };
  const fallo = (e: { message: string; code?: string }) =>
    json({ error: e.message, codigo: e.code }, e.code === '42501' ? 403 : e.code === 'P0002' ? 404 : 422);

  try {
    if (cuerpo.accion === 'registro' || cuerpo.accion === 'confirmar') {
      let faltan: { uuid: string; fotos: { id: string; path: string }[]; duplicado?: boolean };
      if (cuerpo.accion === 'registro') {
        const { data, error } = await sb.rpc('ds024_m_ingresar', { p: cuerpo.registro, p_trabajador: yo });
        if (error) return fallo(error);
        faltan = data;
      } else {
        const { data: reg } = await sb.from('ds024_m_registros').select('trabajador_id').eq('uuid', cuerpo.uuid).maybeSingle();
        if (!reg) return json({ error: 'Registro no encontrado' }, 404);
        if (reg.trabajador_id !== yo) return json({ error: 'El registro no pertenece a la sesión' }, 403);
        const { data, error } = await sb.rpc('ds024_m_confirmar', { p_uuid: cuerpo.uuid });
        if (error) return fallo(error);
        faltan = data;
      }
      const fotos = await Promise.all(faltan.fotos.map(async (f) => ({ ...f, url: await firmar(f.path) })));
      return json({ uuid: faltan.uuid, duplicado: faltan.duplicado ?? false, completo: fotos.length === 0, fotos });
    }

    if (cuerpo.accion === 'levantar' || cuerpo.accion === 'confirmar_levantamiento') {
      const { data, error } =
        cuerpo.accion === 'levantar'
          ? await sb.rpc('ds024_m_levantar', { p: cuerpo.levantamiento, p_trabajador: yo })
          : await sb.rpc('ds024_m_confirmar_levantamiento', { p_id: cuerpo.id });
      if (error) return fallo(error);
      const r = data as { id: string; path?: string; subida: boolean };
      if (r.subida || !r.path) return json({ id: r.id, completo: r.subida });
      return json({ id: r.id, completo: false, foto: { path: r.path, url: await firmar(r.path) } });
    }
    return json({ error: 'Acción desconocida' }, 400);
  } catch (e) {
    return json({ error: `No se pudo firmar la subida: ${(e as Error).message}` }, 500);
  }
});
