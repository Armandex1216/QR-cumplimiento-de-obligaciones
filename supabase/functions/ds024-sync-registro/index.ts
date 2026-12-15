// Recepción idempotente de registros. Dos pasos:
//  1) accion "datos": guarda el registro (on conflict do nothing) y devuelve URLs firmadas
//     para subir solo las fotos y firmas que aún faltan.
//  2) accion "confirmar": verifica en Storage qué llegó y devuelve lo que siga faltando.
import { admin, CORS, json, trabajadorDeToken } from '../_shared/comun.ts';

type Faltantes = {
  uuid: string;
  evidencias: { id: string; path: string }[];
  firma: string | null;
  firma_supervisor: string | null;
  duplicado?: boolean;
};

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (req.method !== 'POST') return json({ error: 'Método no permitido' }, 405);
  const cuerpo = await req.json().catch(() => null);
  if (!cuerpo) return json({ error: 'Solicitud inválida' }, 400);

  const sb = admin();
  const yo = await trabajadorDeToken(sb, cuerpo.token);
  if (!yo) return json({ error: 'Sesión no válida' }, 401);

  let faltan: Faltantes;
  if (cuerpo.accion === 'datos') {
    const { data, error } = await sb.rpc('ds024_ingresar_registro', { p: cuerpo.registro, p_trabajador: yo });
    if (error) return json({ error: error.message, codigo: error.code }, error.code === '42501' ? 403 : 422);
    faltan = data as Faltantes;
  } else if (cuerpo.accion === 'confirmar') {
    const { data: reg } = await sb.from('ds024_registros').select('trabajador_id').eq('uuid', cuerpo.uuid).maybeSingle();
    if (!reg) return json({ error: 'Registro no encontrado' }, 404);
    if (reg.trabajador_id !== yo) return json({ error: 'El registro no pertenece a la sesión' }, 403);
    const { data, error } = await sb.rpc('ds024_confirmar_subidas', { p_uuid: cuerpo.uuid });
    if (error) return json({ error: error.message }, 500);
    faltan = data as Faltantes;
  } else {
    return json({ error: 'Acción desconocida' }, 400);
  }

  const firmar = async (bucket: string, path: string) => {
    const { data, error } = await sb.storage.from(bucket).createSignedUploadUrl(path, { upsert: true });
    if (error) throw error;
    return data.signedUrl;
  };

  try {
    const evidencias = await Promise.all(
      (faltan.evidencias ?? []).map(async (e) => ({ id: e.id, path: e.path, url: await firmar('ds024-evidencias', e.path) })),
    );
    const firma = faltan.firma ? { path: faltan.firma, url: await firmar('ds024-firmas', faltan.firma) } : null;
    const firmaSup = faltan.firma_supervisor
      ? { path: faltan.firma_supervisor, url: await firmar('ds024-firmas', faltan.firma_supervisor) }
      : null;
    return json({
      uuid: faltan.uuid,
      duplicado: faltan.duplicado ?? false,
      completo: evidencias.length === 0 && !firma && !firmaSup,
      subir: { evidencias, firma, firma_supervisor: firmaSup },
    });
  } catch (e) {
    return json({ error: `No se pudieron firmar las URLs: ${(e as Error).message}` }, 500);
  }
});
