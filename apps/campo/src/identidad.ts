// Identificación con DNI o código + PIN de 4 dígitos.
// Primer ingreso de una persona en este celular: en línea (crea la sesión y guarda el hash de su PIN).
// Siguientes ingresos: sin internet, contra el hash guardado.
import { verificarPin } from '@ds024/core';
import { llamar, ErrorApi } from './api';
import { db, guardarKV, type PinGuardado, type Sesion } from './db';

const INTENTOS_MAX = 5;
const BLOQUEO_MS = 15 * 60_000;

export class ErrorIdentidad extends Error {}

async function buscarSesion(ident: string): Promise<Sesion | undefined> {
  const id = ident.trim().toUpperCase();
  return (await db.sesiones.where('dni').equals(id).first()) ?? (await db.sesiones.where('codigo').equals(id).first());
}

interface RespuestaLogin {
  token: string;
  trabajador: Omit<Sesion, 'token' | 'pin' | 'intentos' | 'bloqueado_hasta' | 'trabajador_id'> & {
    id: string;
    cargo?: string | null;
    categoria?: 'campo' | 'lider' | 'trabajador';
  };
  pin: PinGuardado;
}

export async function identificar(ident: string, pin: string): Promise<Sesion> {
  if (!/^\d{4}$/.test(pin)) throw new ErrorIdentidad('El PIN tiene 4 dígitos');
  const ses = await buscarSesion(ident);

  if (ses) {
    if (ses.bloqueado_hasta && ses.bloqueado_hasta > Date.now()) {
      const min = Math.ceil((ses.bloqueado_hasta - Date.now()) / 60_000);
      throw new ErrorIdentidad(`Demasiados intentos. Espera ${min} min.`);
    }
    const ok = await verificarPin(pin, ses.pin.hash, ses.pin.salt, ses.pin.iter);
    if (!ok) {
      const intentos = ses.intentos + 1;
      await db.sesiones.update(ses.trabajador_id, {
        intentos: intentos >= INTENTOS_MAX ? 0 : intentos,
        bloqueado_hasta: intentos >= INTENTOS_MAX ? Date.now() + BLOQUEO_MS : null,
      });
      throw new ErrorIdentidad(`PIN incorrecto (${intentos >= INTENTOS_MAX ? 'bloqueado 15 min' : `intento ${intentos} de ${INTENTOS_MAX}`})`);
    }
    await db.sesiones.update(ses.trabajador_id, { intentos: 0, bloqueado_hasta: null });
    await guardarKV('ultimo_dni', ses.dni);
    await guardarKV('ultima_sesion', ses.trabajador_id);
    return ses;
  }

  if (!navigator.onLine) {
    throw new ErrorIdentidad('Es tu primer ingreso en este celular: necesitas conexión una sola vez.');
  }
  let r: RespuestaLogin;
  try {
    r = await llamar<RespuestaLogin>('ds024-campo-login', { dni: ident.trim().toUpperCase(), pin });
  } catch (e) {
    throw new ErrorIdentidad(e instanceof ErrorApi ? e.message : 'No se pudo validar');
  }
  const nueva: Sesion = {
    trabajador_id: r.trabajador.id,
    dni: r.trabajador.dni,
    codigo: r.trabajador.codigo ? r.trabajador.codigo.toUpperCase() : null,
    nombre: r.trabajador.nombre,
    rol: r.trabajador.rol,
    es_auditor: r.trabajador.es_auditor,
    area_id: r.trabajador.area_id,
    supervisor_id: r.trabajador.supervisor_id,
    token: r.token,
    pin: r.pin,
    intentos: 0,
    bloqueado_hasta: null,
  };
  Object.assign(nueva, { cargo: r.trabajador.cargo ?? null, categoria: r.trabajador.categoria });
  await db.sesiones.put(nueva);
  await guardarKV('ultimo_dni', nueva.dni);
  await guardarKV('ultima_sesion', nueva.trabajador_id);
  return nueva;
}
