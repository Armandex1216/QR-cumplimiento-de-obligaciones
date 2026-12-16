// Autoregistro en la app de campo (primera vez, con conexión).
//  { accion: 'areas' }  → áreas activas y cargos para el formulario
//  { accion: 'registrar', dni, nombre, area, cargo, pin } → crea a la persona en el padrón con su PIN.
//  El cargo define la categoría de cuota (campo, líder o trabajador) y con ella los módulos que llena.
// Después la app ingresa con ds024-campo-login como cualquier otra persona.
import { admin, CORS, hashPin, json } from '../_shared/comun.ts';

const ITER = 100_000;

function nuevaSal(): string {
  let s = '';
  crypto.getRandomValues(new Uint8Array(16)).forEach((b) => (s += String.fromCharCode(b)));
  return btoa(s);
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (req.method !== 'POST') return json({ error: 'Método no permitido' }, 405);

  let c: { accion?: string; dni?: string; nombre?: string; area?: string; cargo?: string; pin?: string };
  try {
    c = await req.json();
  } catch {
    return json({ error: 'Solicitud inválida' }, 400);
  }
  const sb = admin();

  if (c.accion === 'areas') {
    const [{ data }, { data: cargos }] = await Promise.all([
      sb.from('ds024_areas').select('codigo, nombre').eq('activo', true).order('orden'),
      sb.from('ds024_cargos').select('nombre, categoria').order('categoria').order('orden'),
    ]);
    return json({ areas: data ?? [], cargos: cargos ?? [] });
  }
  if (c.accion !== 'registrar') return json({ error: 'Acción no válida' }, 400);

  const dni = String(c.dni ?? '').trim().toUpperCase();
  const nombre = String(c.nombre ?? '').trim().replace(/\s+/g, ' ');
  const areaCod = String(c.area ?? '').trim().toUpperCase();
  const cargo = String(c.cargo ?? '').trim();
  const pin = String(c.pin ?? '');

  if (!/^[0-9A-Z]{6,12}$/.test(dni)) return json({ error: 'Escribe tu DNI (solo números, 8 dígitos).' }, 400);
  if (nombre.length < 5 || nombre.length > 80 || !nombre.includes(' ')) return json({ error: 'Escribe tus nombres y apellidos.' }, 400);
  const { data: cg } = await sb.from('ds024_cargos').select('nombre, categoria').eq('nombre', cargo).maybeSingle();
  if (!cg) return json({ error: 'Elige tu cargo.' }, 400);
  const categoria = cg.categoria as 'campo' | 'lider' | 'trabajador';
  const rol = categoria === 'trabajador' ? 'colaborador' : 'supervisor';
  if (!/^\d{4}$/.test(pin)) return json({ error: 'El PIN tiene 4 dígitos.' }, 400);
  if (/^(\d)\1{3}$/.test(pin)) return json({ error: 'Elige un PIN menos fácil (no 4 dígitos iguales).' }, 400);

  const { data: area } = await sb.from('ds024_areas').select('id').eq('codigo', areaCod).eq('activo', true).maybeSingle();
  if (!area) return json({ error: 'Elige un área válida.' }, 400);

  const { data: existe } = await sb.from('ds024_trabajadores').select('id').or(`dni.eq.${dni},codigo.eq.${dni}`).maybeSingle();
  if (existe) return json({ error: 'Este DNI ya está registrado. Usa “Ya estoy registrado” e ingresa con tu PIN.' }, 409);

  // Colaborador: queda a cargo del primer supervisor activo de su área (si hay)
  let supervisorId: string | null = null;
  if (rol === 'colaborador') {
    const { data: sup } = await sb
      .from('ds024_trabajadores')
      .select('id')
      .eq('area_id', area.id)
      .eq('rol', 'supervisor')
      .eq('activo', true)
      .order('creado_en')
      .limit(1)
      .maybeSingle();
    supervisorId = sup?.id ?? null;
  }

  const salt = nuevaSal();
  const { error } = await sb.from('ds024_trabajadores').insert({
    dni,
    nombre,
    area_id: area.id,
    rol,
    supervisor_id: supervisorId,
    pin_hash: await hashPin(pin, salt, ITER),
    pin_salt: salt,
    pin_iter: ITER,
    origen: 'autoregistro',
    cargo,
    categoria,
  });
  if (error) {
    if (error.code === '23505') return json({ error: 'Este DNI ya está registrado. Ingresa con tu PIN.' }, 409);
    return json({ error: 'No se pudo registrar. Intenta de nuevo.' }, 500);
  }
  return json({ ok: true });
});
