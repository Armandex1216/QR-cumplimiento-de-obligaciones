// v3: los cinco módulos que se llenan al escanear el QR de un área.
import { fechaLima, semanaISO } from './fechas';

export type Modulo = 'OL' | 'INSP' | 'VEO' | 'IP' | 'EPP' | 'IPERC';
export type Categoria = 'campo' | 'lider' | 'trabajador';
export type Entorno = 'oficina' | 'mina' | 'planta' | 'taller' | 'almacen' | 'campo' | 'cantera' | 'campamento';
export type Criticidad = 'alta' | 'media' | 'baja';
export type Valor = 'C' | 'NC' | 'NA';

export const MODULOS: Record<Modulo, { nombre: string; corto: string; icono: string; ayuda: string }> = {
  OL: { nombre: 'Orden y limpieza', corto: 'Orden y limpieza', icono: '🧹', ayuda: 'Pasadizos, pisos, residuos y materiales' },
  INSP: { nombre: 'Inspección de área', corto: 'Inspección', icono: '🔎', ayuda: 'Condiciones propias de esta área' },
  VEO: { nombre: 'VEO / Check list de labor', corto: 'VEO', icono: '👷', ayuda: 'Observa la tarea: estándar, PETS, pasos y herramientas' },
  IP: { nombre: 'Identificación de peligros', corto: 'IP', icono: '⚠️', ayuda: 'Peligros que ves y los controles que aplicas' },
  EPP: { nombre: 'EPP', corto: 'EPP', icono: '🦺', ayuda: 'Equipo de protección personal completo y en buen estado' },
  IPERC: { nombre: 'IPERC continuo', corto: 'IPERC', icono: '📝', ayuda: 'Foto de tu IPERC de campo y su registro digital' },
};

/** Módulos que ve cada categoría (en este orden) */
export function modulosDe(cat: Categoria): Modulo[] {
  return cat === 'trabajador' ? ['EPP', 'OL', 'VEO', 'IPERC'] : ['OL', 'INSP', 'VEO', 'IP', 'EPP'];
}

export const CATEGORIAS: Record<Categoria, string> = {
  campo: 'Supervisión de campo',
  lider: 'Líderes y gerencia',
  trabajador: 'Trabajadores',
};

export interface Cuotas {
  campo: number;
  lider: number;
  lider_min: number;
  trabajador: number;
}
export const CUOTAS_POR_DEFECTO: Cuotas = { campo: 5, lider: 3, lider_min: 2, trabajador: 5 };

export function cuotaDe(cat: Categoria, c: Cuotas = CUOTAS_POR_DEFECTO): { meta: number; minimo: number } {
  if (cat === 'lider') return { meta: c.lider, minimo: c.lider_min };
  const meta = cat === 'campo' ? c.campo : c.trabajador;
  return { meta, minimo: meta };
}

export type Semaforo = 'verde' | 'ambar' | 'rojo';
export function semaforoCuota(hechos: number, cat: Categoria, c: Cuotas = CUOTAS_POR_DEFECTO): Semaforo {
  const { meta, minimo } = cuotaDe(cat, c);
  if (hechos >= meta) return 'verde';
  if (hechos >= minimo || (cat !== 'lider' && hechos >= Math.ceil(meta / 2))) return 'ambar';
  return 'rojo';
}

/** Semana de llenado (lunes a domingo, hora de Lima) con el mismo formato del servidor: 2026-S51 */
export function semanaDe(d: Date = new Date()): string {
  return semanaISO(fechaLima(d)).replace('-W', '-S');
}

// ── Ítems de los checklists ─────────────────────────────────────────────────
export interface ItemModulo {
  codigo: string;
  modulo: Exclude<Modulo, 'IP' | 'IPERC'>;
  alcance: string; // GENERAL | entorno:<e> | area:<código> | excepto:<entorno>
  para: 'todos' | 'supervisor' | 'trabajador';
  texto: string;
  criticidad: Criticidad;
  referencia: string | null;
  orden: number;
}

export const MAX_ITEMS = 10;

/**
 * Arma el checklist de un módulo para un área: ítems propios del área primero, luego los generales y al final
 * los del entorno (oficina, mina, planta…), hasta 10. Se muestran en el orden del banco.
 */
export function componerItems(
  items: ItemModulo[],
  modulo: ItemModulo['modulo'],
  area: { codigo: string; entorno: Entorno },
  cat: Categoria,
): ItemModulo[] {
  const para = cat === 'trabajador' ? 'trabajador' : 'supervisor';
  const nivel = (a: string): number | null => {
    if (a === `area:${area.codigo}`) return 0;
    if (a === 'GENERAL') return 1;
    if (a.startsWith('excepto:')) return a.slice(8) === area.entorno ? null : 1;
    if (a === `entorno:${area.entorno}`) return 2;
    return null;
  };
  return items
    .filter((i) => i.modulo === modulo && (i.para === 'todos' || i.para === para) && nivel(i.alcance) !== null)
    .sort((a, b) => nivel(a.alcance)! - nivel(b.alcance)! || a.orden - b.orden)
    .slice(0, MAX_ITEMS)
    .sort((a, b) => a.orden - b.orden);
}

// ── Desviaciones ─────────────────────────────────────────────────────────────
export const PLAZO_MAX_HORAS = 48;
export function plazoMaximo(criticidad: Criticidad, desde: Date = new Date()): Date {
  return new Date(desde.getTime() + (criticidad === 'alta' ? 24 : PLAZO_MAX_HORAS) * 3_600_000);
}

export type EstadoPlazo = 'a_tiempo' | 'vence_hoy' | 'vencida';
export function estadoPlazo(plazo: string | Date, ahora: Date = new Date()): EstadoPlazo {
  const p = new Date(plazo);
  if (p < ahora) return 'vencida';
  return fechaLima(p) === fechaLima(ahora) ? 'vence_hoy' : 'a_tiempo';
}

// ── IPERC continuo (formato COF-DGG05) ──────────────────────────────────────
/** Nivel de riesgo de la matriz 5×5 (1 = más alto, 25 = más bajo): 1–8 Alto, 9–15 Medio, 16–25 Bajo */
export function claseRiesgo(nivel: number | null | undefined): 'A' | 'M' | 'B' | null {
  if (!nivel || nivel < 1 || nivel > 25) return null;
  return nivel <= 8 ? 'A' : nivel <= 15 ? 'M' : 'B';
}

/** Matriz IPERC (severidad 1–5 × probabilidad A–E) → nivel 1–25, como en el IPERC de línea base */
// Filas = severidad 1 (catastrófico) a 5; columnas = probabilidad A (común) a E. Verificado con el IPERC de línea
// base de la U.M. (p. ej. severidad 3 + C = 13, severidad 2 + D = 12, severidad 5 + B = 19).
const MATRIZ: number[][] = [
  [1, 2, 4, 7, 11],
  [3, 5, 8, 12, 16],
  [6, 9, 13, 17, 20],
  [10, 14, 18, 21, 23],
  [15, 19, 22, 24, 25],
];
export function nivelRiesgo(severidad: number, probabilidad: string): number | null {
  const col = 'ABCDE'.indexOf((probabilidad ?? '').toUpperCase());
  return col >= 0 && severidad >= 1 && severidad <= 5 ? MATRIZ[severidad - 1][col] : null;
}

export interface FilaIperc {
  peligro: string;
  riesgo: string;
  nivel: number | null; // evaluación inicial (1–25)
  controles: string;
  residual: number | null; // evaluación residual (1–25)
}
export interface IpercContinuo {
  fecha: string;
  hora: string;
  lugar: string;
  actividad: string;
  trabajadores: string[];
  filas: FilaIperc[];
  secuencia: string[];
  supervisor: { hora: string; nombre: string; medida: string };
}

export function ipercVacio(lugar: string, nombre: string, d: Date = new Date()): IpercContinuo {
  const hora = new Date(d.getTime() - 5 * 3_600_000).toISOString().slice(11, 16);
  return {
    fecha: fechaLima(d),
    hora,
    lugar,
    actividad: '',
    trabajadores: [nombre],
    filas: [{ peligro: '', riesgo: '', nivel: null, controles: '', residual: null }],
    secuencia: ['', '', '', '', ''],
    supervisor: { hora: '', nombre: '', medida: '' },
  };
}

/** Errores que impiden guardar un IPERC continuo (vacío = válido) */
export function validarIperc(i: IpercContinuo): string[] {
  const e: string[] = [];
  if (!i.actividad.trim()) e.push('Escribe la actividad a realizar');
  const filas = i.filas.filter((f) => f.peligro.trim() || f.riesgo.trim() || f.controles.trim());
  if (!filas.length) e.push('Registra al menos un peligro');
  filas.forEach((f, n) => {
    if (!f.peligro.trim() || !f.riesgo.trim() || !f.controles.trim()) e.push(`Fila ${n + 1}: completa peligro, riesgo y controles`);
    if (f.nivel != null && f.residual != null && f.residual < f.nivel)
      e.push(`Fila ${n + 1}: el riesgo residual no puede ser mayor que el inicial (número menor = más riesgo)`);
  });
  if (!i.trabajadores.some((t) => t.trim())) e.push('Anota al menos un trabajador');
  return e;
}

// ── Cuestionario del procedimiento (VEO) ────────────────────────────────────
export interface Pregunta {
  p: string;
  opciones: string[];
  correcta: number;
}
/** Elige 5 preguntas al azar (o todas si hay menos), con una semilla para poder repetir la selección */
export function elegirPreguntas(banco: Pregunta[], n = 5, semilla = Date.now()): Pregunta[] {
  let s = semilla % 2147483647 || 1;
  const azar = () => (s = (s * 16807) % 2147483647) / 2147483647;
  const copia = [...banco];
  for (let i = copia.length - 1; i > 0; i--) {
    const j = Math.floor(azar() * (i + 1));
    [copia[i], copia[j]] = [copia[j], copia[i]];
  }
  return copia.slice(0, n);
}
