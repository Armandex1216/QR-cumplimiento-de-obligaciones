// Paquete que el celular guarda para trabajar sin señal: matriz vigente, áreas, padrón (sin PIN ajenos,
// salvo los supervisores del área para firmar IPERC de riesgo alto), autorizaciones, catálogos,
// capacitaciones próximas e ítems periódicos ya cubiertos.
// Con { solo_version: true } devuelve solo las versiones, para decidir si hace falta descargar.
import { admin, CORS, json, trabajadorDeToken } from '../_shared/comun.ts';

function fechaLima(d = new Date()): string {
  return new Date(d.getTime() - 5 * 3600_000).toISOString().slice(0, 10);
}

function semanaISO(fecha: string): string {
  const [y, m, d] = fecha.split('-').map(Number);
  const t = new Date(Date.UTC(y, m - 1, d));
  const dia = t.getUTCDay() || 7;
  t.setUTCDate(t.getUTCDate() + 4 - dia);
  const inicio = new Date(Date.UTC(t.getUTCFullYear(), 0, 1));
  const semana = Math.ceil(((t.getTime() - inicio.getTime()) / 86_400_000 + 1) / 7);
  return `${t.getUTCFullYear()}-W${String(semana).padStart(2, '0')}`;
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (req.method !== 'POST') return json({ error: 'Método no permitido' }, 405);
  const cuerpo = await req.json().catch(() => ({}));
  const sb = admin();
  const yo = await trabajadorDeToken(sb, cuerpo.token);
  if (!yo) return json({ error: 'Sesión no válida. Ingresa de nuevo con tu PIN.' }, 401);

  // Versión de matriz: la última publicada; mientras no haya ninguna, la última creada
  const { data: versiones } = await sb.from('ds024_matriz_versiones').select('version, publicada').order('version', { ascending: false });
  const matrizVersion = versiones?.find((v) => v.publicada)?.version ?? versiones?.[0]?.version ?? 0;
  const { data: pv } = await sb.from('ds024_padron_versiones').select('version').order('version', { ascending: false }).limit(1).maybeSingle();
  const padronVersion = pv?.version ?? 0;

  if (cuerpo.solo_version) return json({ matriz_version: matrizVersion, padron_version: padronVersion });

  const hoy = fechaLima();
  const hasta = fechaLima(new Date(Date.now() + 14 * 86_400_000));
  const { data: mio } = await sb.from('ds024_trabajadores').select('area_id').eq('id', yo).single();

  const [areas, zonas, obligaciones, items, trabajadores, supervisores, autorizaciones, pets, capacitaciones, peligros, acciones, config, periodicos] =
    await Promise.all([
      sb.from('ds024_areas').select('id, codigo, nombre, tipo, oculta_s7_t3, gps_requerido, lat, lng, radio_m, turno_inicio, turno_fin').eq('activo', true),
      sb.from('ds024_zonas').select('id, area_id, codigo, nombre').eq('activo', true),
      sb.from('ds024_obligaciones').select('codigo, rol, nombre, articulo'),
      sb.from('ds024_items').select('codigo, area_ref, zona_codigo, rol, obligacion_codigo, articulo, texto, evidencia_tipo, evidencia_detalle, frecuencia, permite_na, orden').eq('version', matrizVersion),
      sb.from('ds024_trabajadores').select('id, nombre, area_id, rol, es_auditor, supervisor_id').eq('activo', true),
      sb.from('ds024_trabajadores').select('id, dni, codigo, pin_hash, pin_salt, pin_iter').eq('activo', true).eq('rol', 'supervisor').eq('area_id', mio?.area_id),
      sb.from('ds024_autorizaciones').select('trabajador_id, equipo, numero, vence').eq('activo', true),
      sb.from('ds024_pets').select('id, area_id, codigo, nombre').eq('activo', true),
      sb.from('ds024_capacitaciones').select('area_id, fecha, tema').gte('fecha', hoy).lte('fecha', hasta),
      sb.from('ds024_peligros').select('nombre').eq('activo', true).order('nombre'),
      sb.from('ds024_acciones_inmediatas').select('nombre').eq('activo', true).order('id'),
      sb.from('ds024_configuracion').select('clave, valor'),
      sb.from('ds024_cumplimiento_periodico').select('item_codigo, area_id, periodo').in('periodo', [semanaISO(hoy), hoy.slice(0, 7)]),
    ]);

  return json({
    generado_en: new Date().toISOString(),
    matriz_version: matrizVersion,
    padron_version: padronVersion,
    areas: areas.data ?? [],
    zonas: zonas.data ?? [],
    obligaciones: obligaciones.data ?? [],
    items: items.data ?? [],
    trabajadores: trabajadores.data ?? [],
    firmantes: (supervisores.data ?? []).map((s) => ({ id: s.id, dni: s.dni, codigo: s.codigo, pin: { hash: s.pin_hash, salt: s.pin_salt, iter: s.pin_iter } })),
    autorizaciones: autorizaciones.data ?? [],
    pets: pets.data ?? [],
    capacitaciones: capacitaciones.data ?? [],
    peligros: (peligros.data ?? []).map((p) => p.nombre),
    acciones_inmediatas: (acciones.data ?? []).map((a) => a.nombre),
    configuracion: Object.fromEntries((config.data ?? []).map((c) => [c.clave, c.valor])),
    periodicos: periodicos.data ?? [],
  });
});
