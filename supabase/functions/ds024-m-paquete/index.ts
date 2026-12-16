// v3: todo lo que el celular necesita para llenar los módulos sin señal: áreas (con su entorno),
// banco de ítems, procedimientos con su cuestionario, catálogo de peligros, cuotas, y el estado de la persona
// (lo que ya hizo esta semana y sus desviaciones), para verlo igual desde cualquier celular.
// Con { solo_estado: true } devuelve solo el estado (liviano, para refrescar el progreso).
import { admin, CORS, json, trabajadorDeToken } from '../_shared/comun.ts';

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (req.method !== 'POST') return json({ error: 'Método no permitido' }, 405);
  const cuerpo = await req.json().catch(() => ({}));
  const sb = admin();
  const yo = await trabajadorDeToken(sb, cuerpo.token);
  if (!yo) return json({ error: 'Sesión no válida. Ingresa de nuevo.' }, 401);

  const [{ data: estado }, { data: persona }] = await Promise.all([
    sb.rpc('ds024_m_mi_estado', { p_trabajador: yo }),
    sb.from('ds024_trabajadores').select('id, nombre, cargo, categoria, area_id, activo').eq('id', yo).single(),
  ]);
  if (cuerpo.solo_estado) return json({ estado, persona });

  const [areas, items, procs, peligros, conf] = await Promise.all([
    sb.from('ds024_areas').select('id, codigo, nombre, entorno, orden').eq('activo', true).order('orden'),
    sb.from('ds024_m_items').select('codigo, modulo, alcance, para, texto, criticidad, referencia, orden').eq('activo', true).order('orden'),
    sb.from('ds024_m_procedimientos').select('id, codigo, nombre, version, areas, pasos, preguntas').eq('activo', true).order('codigo'),
    sb.from('ds024_peligros').select('nombre').order('nombre'),
    sb.from('ds024_configuracion').select('clave, valor').in('clave', ['cuota_campo', 'cuota_lider', 'cuota_lider_min', 'cuota_trabajador']),
  ]);
  const c = Object.fromEntries((conf.data ?? []).map((r) => [r.clave.replace('cuota_', ''), Number(r.valor)]));

  return json({
    generado_en: new Date().toISOString(),
    version: 3,
    areas: areas.data ?? [],
    items: items.data ?? [],
    procedimientos: procs.data ?? [],
    peligros: (peligros.data ?? []).map((p) => p.nombre),
    cuotas: { campo: c.campo ?? 5, lider: c.lider ?? 3, lider_min: c.lider_min ?? 2, trabajador: c.trabajador ?? 5 },
    estado,
    persona,
  });
});
