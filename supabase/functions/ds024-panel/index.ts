// Panel web (misma sesión que el Panel de Evaluaciones): URLs firmadas de 10 minutos para ver fotos de evidencia.
//  { token, paths: [...] } → { urls: { path: url } }
import { admin, CORS, json } from '../_shared/comun.ts';

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (req.method !== 'POST') return json({ error: 'Método no permitido' }, 405);
  const cuerpo = await req.json().catch(() => null);
  if (!cuerpo || typeof cuerpo.token !== 'string') return json({ error: 'Solicitud inválida' }, 400);
  const sb = admin();
  const { data: ok } = await sb.rpc('eval_pin_ok', { p_pin: cuerpo.token });
  if (!ok) return json({ error: 'SESION_INVALIDA' }, 401);

  const paths: string[] = (Array.isArray(cuerpo.paths) ? cuerpo.paths : [])
    .filter((p: unknown) => typeof p === 'string' && p.startsWith('m/'))
    .slice(0, 60);
  if (!paths.length) return json({ urls: {} });
  const { data, error } = await sb.storage.from('ds024-evidencias').createSignedUrls(paths, 600);
  if (error) return json({ error: error.message }, 500);
  return json({ urls: Object.fromEntries((data ?? []).filter((d) => d.signedUrl).map((d) => [d.path, d.signedUrl])) });
});
