// Primer ingreso en línea de una persona en un celular: valida DNI/código + PIN y entrega
// un token de sesión y el hash de SU PIN para que los siguientes ingresos funcionen sin señal.
import { admin, CORS, hashPin, json, nuevoToken, sha256Hex } from '../_shared/comun.ts';

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (req.method !== 'POST') return json({ error: 'Método no permitido' }, 405);

  let cuerpo: { dni?: string; pin?: string };
  try {
    cuerpo = await req.json();
  } catch {
    return json({ error: 'Solicitud inválida' }, 400);
  }
  const ident = String(cuerpo.dni ?? '').trim().toUpperCase();
  const pin = String(cuerpo.pin ?? '');
  if (!/^[0-9A-Z-]{4,12}$/.test(ident) || !/^\d{4}$/.test(pin)) return json({ error: 'DNI o PIN inválido' }, 400);

  const sb = admin();
  const { data: t } = await sb
    .from('ds024_trabajadores')
    .select('id, dni, codigo, nombre, rol, es_auditor, area_id, supervisor_id, cargo, categoria, pin_hash, pin_salt, pin_iter, intentos_fallidos, bloqueado_hasta, activo')
    .or(`dni.eq.${ident},codigo.eq.${ident}`)
    .maybeSingle();

  if (!t || !t.activo || !t.pin_hash || !t.pin_salt) return json({ error: 'DNI o PIN incorrecto' }, 401);
  if (t.bloqueado_hasta && new Date(t.bloqueado_hasta) > new Date()) {
    return json({ error: 'Demasiados intentos. Intenta más tarde.', bloqueado_hasta: t.bloqueado_hasta }, 423);
  }

  const { data: conf } = await sb.from('ds024_configuracion').select('clave, valor').in('clave', ['pin_intentos_max', 'pin_bloqueo_min']);
  const cfg = Object.fromEntries((conf ?? []).map((c) => [c.clave, Number(c.valor)]));
  const max = cfg.pin_intentos_max || 5;
  const bloqueoMin = cfg.pin_bloqueo_min || 15;

  const ok = (await hashPin(pin, t.pin_salt, t.pin_iter)) === t.pin_hash;
  if (!ok) {
    const intentos = t.intentos_fallidos + 1;
    await sb
      .from('ds024_trabajadores')
      .update({
        intentos_fallidos: intentos >= max ? 0 : intentos,
        bloqueado_hasta: intentos >= max ? new Date(Date.now() + bloqueoMin * 60_000).toISOString() : null,
      })
      .eq('id', t.id);
    return json({ error: 'DNI o PIN incorrecto' }, 401);
  }

  const token = nuevoToken();
  await sb.from('ds024_trabajadores').update({ intentos_fallidos: 0, bloqueado_hasta: null }).eq('id', t.id);
  await sb.from('ds024_sesiones_campo').insert({ trabajador_id: t.id, token_hash: await sha256Hex(token) });

  return json({
    token,
    trabajador: {
      id: t.id,
      dni: t.dni,
      codigo: t.codigo,
      nombre: t.nombre,
      rol: t.rol,
      es_auditor: t.es_auditor,
      area_id: t.area_id,
      supervisor_id: t.supervisor_id,
      cargo: t.cargo,
      categoria: t.categoria,
    },
    pin: { hash: t.pin_hash, salt: t.pin_salt, iter: t.pin_iter },
  });
});
