// Monitoreo: inicia sesión con la MISMA cuenta del Panel de Evaluaciones (eval_admin_login)
// y lee el resumen con ese token. Solo lectura.
import { SUPABASE_ANON_KEY, SUPABASE_URL } from '../config';

export interface Sesion {
  token: string;
  email: string;
  expira: string;
}

const CLAVE = 'ds024mon';
const MENSAJES: Record<string, string> = {
  CREDENCIALES_INCORRECTAS: 'Correo o contraseña incorrectos.',
  SESION_INVALIDA: 'La sesión venció. Ingresa de nuevo.',
  RANGO_INVALIDO: 'Revisa el rango de fechas (máximo un año).',
};

export class ErrorMonitoreo extends Error {
  constructor(
    mensaje: string,
    public sesionVencida = false,
  ) {
    super(mensaje);
  }
}

async function rpc<T>(funcion: string, args: Record<string, unknown>): Promise<T> {
  if (!SUPABASE_URL) throw new ErrorMonitoreo('Falta configurar VITE_SUPABASE_URL');
  const headers: Record<string, string> = { 'Content-Type': 'application/json', apikey: SUPABASE_ANON_KEY };
  if (SUPABASE_ANON_KEY.startsWith('eyJ')) headers.Authorization = `Bearer ${SUPABASE_ANON_KEY}`;
  let r: Response;
  try {
    r = await fetch(`${SUPABASE_URL}/rest/v1/rpc/${funcion}`, { method: 'POST', headers, body: JSON.stringify(args) });
  } catch {
    throw new ErrorMonitoreo('Sin conexión con el servidor.');
  }
  const datos = await r.json().catch(() => ({}));
  if (!r.ok) {
    const codigo = Object.keys(MENSAJES).find((c) => String(datos.message ?? '').includes(c));
    throw new ErrorMonitoreo(codigo ? MENSAJES[codigo] : datos.message ?? `Error ${r.status}`, codigo === 'SESION_INVALIDA');
  }
  return datos as T;
}

export function sesionGuardada(): Sesion | null {
  try {
    // La propia, o la del Panel de Evaluaciones si se abrió en el mismo portal
    for (const k of [CLAVE, 'evses']) {
      const s = JSON.parse(localStorage.getItem(k) ?? 'null') as Sesion | null;
      if (s?.token && new Date(s.expira) > new Date()) return s;
    }
  } catch {
    /* sin almacenamiento */
  }
  return null;
}

export async function ingresar(email: string, password: string): Promise<Sesion> {
  const s = await rpc<Sesion>('eval_admin_login', { p_email: email.trim(), p_password: password });
  try {
    localStorage.setItem(CLAVE, JSON.stringify(s));
  } catch {
    /* sin almacenamiento */
  }
  return s;
}

export async function salir(s: Sesion): Promise<void> {
  try {
    localStorage.removeItem(CLAVE);
    const ev = JSON.parse(localStorage.getItem('evses') ?? 'null');
    if (ev?.token === s.token) localStorage.removeItem('evses');
  } catch {
    /* sin almacenamiento */
  }
  await rpc('eval_admin_salir', { p_pin: s.token }).catch(() => undefined);
}

export interface Resumen {
  desde: string;
  hasta: string;
  generado: string;
  kpis: {
    registros: number;
    personas: number;
    cumple: number;
    no_cumple: number;
    na: number;
    hallazgos_abiertos: number;
    hallazgos_vencidos: number;
    alertas_abiertas: number;
    reportes_pendientes: number;
    fotos_pendientes: number;
  };
  por_area: {
    codigo: string;
    nombre: string;
    tipo: string;
    registros: number;
    cumple: number;
    no_cumple: number;
    supervisores: number;
    supervisores_con_registro: number;
    colaboradores: number;
    colaboradores_con_registro: number;
  }[];
  por_obligacion: { codigo: string; nombre: string; articulo: string; rol: string; cumple: number; no_cumple: number; na: number }[];
  incumplidos: { item_codigo: string; obligacion_codigo: string; articulo: string; texto: string; veces: number }[];
  registros: {
    uuid: string;
    fecha_local: string;
    fin_llenado: string;
    fecha_recepcion: string;
    rol: string;
    persona: string;
    area: string;
    zona: string | null;
    actividades_dia: string[];
    segundos: number;
    items: number;
    no_cumple: number;
    fotos: number;
    fotos_subidas: number;
    reportes: number;
    alertas: number;
  }[];
  alertas: { tipo: string; detalle: Record<string, unknown>; creada_en: string; area: string | null; persona: string | null }[];
  hallazgos: {
    item_codigo: string | null;
    descripcion: string | null;
    origen: string;
    estado: string;
    plazo: string | null;
    creado_en: string;
    area: string;
    responsable: string | null;
    vencido: boolean;
  }[];
  sin_registro: { nombre: string; area: string }[];
}

export function resumen(s: Sesion, desde: string, hasta: string): Promise<Resumen> {
  return rpc<Resumen>('ds024_monitor_resumen', { p_token: s.token, p_desde: desde, p_hasta: hasta });
}

export interface PuntoQR {
  codigo: string;
  nombre: string;
  tipo: string;
  activo: boolean;
  zonas: { codigo: string; nombre: string; activo: boolean }[];
}

export function puntosQR(s: Sesion): Promise<PuntoQR[]> {
  return rpc<PuntoQR[]>('ds024_qr_puntos', { p_token: s.token });
}

// ── v3: módulos por área ─────────────────────────────────────────────
export interface PersonaV3 {
  id: string;
  nombre: string;
  cargo: string | null;
  categoria: 'campo' | 'lider' | 'trabajador';
  area: string | null;
  hechos: number;
  modulos: string[];
  ultimo: string | null;
  desv_abiertas: number;
  desv_vencidas: number;
}
export interface DesviacionV3 {
  id: string;
  modulo: string;
  item_texto: string;
  descripcion: string;
  criticidad: 'alta' | 'media' | 'baja';
  plazo: string;
  creado_en: string;
  estado: 'abierta' | 'levantada';
  levantado_en: string | null;
  levantamiento_desc: string | null;
  foto_path: string;
  foto_subida: boolean;
  levantamiento_foto_path: string | null;
  levantamiento_foto_subida: boolean;
  registro_uuid: string;
  persona: string;
  categoria: string;
  area: string;
  area_codigo: string;
  vencida: boolean;
  levantada_fuera_de_plazo: boolean;
}
export interface RegistroV3 {
  uuid: string;
  modulo: string;
  categoria: string;
  iniciado_en: string;
  terminado_en: string;
  recibido_en: string;
  fecha_local: string;
  total_items: number;
  cumple: number;
  no_cumple: number;
  no_aplica: number;
  puntaje_quiz: number | null;
  segundos: number;
  persona: string;
  cargo: string | null;
  area: string;
  area_codigo: string;
}
export interface PanelV3 {
  semana: string;
  desde: string;
  hasta: string;
  cuotas: { campo: number; lider: number; lider_min: number; trabajador: number };
  personas: PersonaV3[];
  areas: { codigo: string; nombre: string; entorno: string; registros: number; no_cumple: number; cumple: number; desv_abiertas: number; desv_vencidas: number }[];
  modulos: Record<string, number>;
  por_dia: { fecha: string; n: number }[];
  tendencia: { semana: string; registros: number; personas: number }[];
  desviaciones: DesviacionV3[];
  registros: RegistroV3[];
}
export interface DetalleRegistroV3 extends Omit<RegistroV3, 'segundos' | 'fecha_local'> {
  reloj_envio: string | null;
  gps: { lat: number; lng: number; precision_m: number } | null;
  datos: Record<string, unknown>;
  fotos: { id: string; path: string; subida: boolean }[];
  desviaciones: (DesviacionV3 & { item_codigo: string | null })[];
}
export interface PeligroAgregado {
  area: string;
  area_codigo: string;
  peligro: string;
  riesgos: string | null;
  controles: string | null;
  actividades: string | null;
  peor_nivel: number | null;
  residual: number | null;
  veces: number;
  personas: number;
  ultima: string;
  fuentes: string[];
}

export const panelV3 = (s: Sesion, semana?: string) => rpc<PanelV3>('ds024_m_panel', { p_token: s.token, p_semana: semana ?? null });
export const registroV3 = (s: Sesion, uuid: string) => rpc<DetalleRegistroV3>('ds024_m_panel_registro', { p_token: s.token, p_uuid: uuid });
export const peligrosV3 = (s: Sesion, desde?: string) => rpc<PeligroAgregado[]>('ds024_m_panel_peligros', { p_token: s.token, p_desde: desde ?? null });

/** URLs firmadas (10 min) de las fotos de evidencia */
export async function fotosPanel(s: Sesion, paths: string[]): Promise<Record<string, string>> {
  if (!paths.length) return {};
  const r = await fetch(`${SUPABASE_URL}/functions/v1/ds024-panel`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', apikey: SUPABASE_ANON_KEY },
    body: JSON.stringify({ token: s.token, paths }),
  });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw new ErrorMonitoreo(d.error === 'SESION_INVALIDA' ? MENSAJES.SESION_INVALIDA : d.error ?? `Error ${r.status}`, d.error === 'SESION_INVALIDA');
  return d.urls ?? {};
}
