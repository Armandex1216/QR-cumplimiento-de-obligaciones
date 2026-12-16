import { periodoDe } from './fechas';
import {
  AREA_BASE,
  AREA_OFICINAS,
  type Actividad,
  type Area,
  type Frecuencia,
  type Item,
  type Rol,
  type Zona,
} from './tipos';

/** Actividades de "¿Qué harás hoy?" que activan cada frecuencia por evento */
export const ACTIVIDADES_ALTO_RIESGO: Actividad[] = ['altura', 'caliente', 'confinado', 'excavacion', 'izaje', 'electrico'];

export const ACTIVIDADES_POR_FRECUENCIA: Partial<Record<Frecuencia, Actividad[]>> = {
  // Cualquier tarea fuera de la oficina implica salir a campo
  'Al salir a campo': ['campo', 'operar', 'conducir', 'manipular', 'intervenir', ...ACTIVIDADES_ALTO_RIESGO],
  'Al operar': ['operar'],
  'Al manipular': ['manipular'],
  'Al intervenir': ['intervenir', 'caliente', 'electrico'],
  'Al usar': ['operar', 'manipular', 'intervenir', ...ACTIVIDADES_ALTO_RIESGO],
  'Al realizar trabajo de alto riesgo': ACTIVIDADES_ALTO_RIESGO,
  'Al trabajar en altura': ['altura'],
  'Al trabajar en caliente': ['caliente'],
  'Al ingresar a espacio confinado': ['confinado'],
  'Al excavar': ['excavacion'],
  'Al izar cargas': ['izaje'],
  'Al intervenir energía eléctrica': ['electrico'],
  'Al conducir': ['conducir'],
};

/** Orden de las obligaciones en el checklist: como en el reglamento (Art. 38.1 → 38.13, 39; Art. 44 a → l) */
export const ORDEN_OBLIGACIONES = [
  'S8', 'S1', 'S2', 'S3', 'S4', 'S5', 'S7', 'S9', 'S6', 'S10', 'S11', 'S12',
  'T1', 'T2', 'T8', 'T3', 'T4', 'T9', 'T5', 'T10', 'T11', 'T7', 'T6', 'T12',
];

/** Obligaciones del supervisor de oficina que siguen siendo diarias */
export const OBLIGACIONES_DIARIAS_OFICINA = ['S2', 'S4'];

export interface ContextoChecklist {
  items: Item[];
  area: Area;
  zona: Zona | null;
  rol: Rol;
  actividades: Actividad[];
  /** YYYY-MM-DD en hora de Lima */
  hoy: string;
  /** Ítems diarios que ESTA persona ya llenó hoy en esta área */
  diariosHechosHoy: Set<string>;
  /** Claves `${item}|${periodo}` de ítems semanales/mensuales ya cubiertos en el área */
  periodicosCubiertos: Set<string>;
  /** Hay una capacitación programada hoy en esta área */
  capacitacionHoy: boolean;
}

export interface GrupoObligacion {
  obligacion: string;
  items: Item[];
}

/** Capa 1-4: ítems que aplican al área/zona/rol, sin filtrar aún por frecuencia */
export function itemsDelArea(items: Item[], area: Area, zona: Zona | null, rol: Rol): Item[] {
  const esOficina = area.tipo === 'oficina';
  return items.filter((it) => {
    if (it.rol !== rol) return false;
    let aplica = false;
    if (it.area_ref === AREA_BASE) aplica = true;
    else if (it.area_ref === AREA_OFICINAS) aplica = esOficina;
    else if (it.area_ref === area.codigo) {
      aplica = it.zona_codigo == null || (zona != null && it.zona_codigo === zona.codigo);
    }
    if (!aplica) return false;
    // Capa 6: en oficinas, S7 (guardas/LOTO) y T3 se ocultan si el área lo indica
    if (area.oculta_s7_t3 && (it.obligacion_codigo === 'S7' || it.obligacion_codigo === 'T3')) return false;
    return true;
  });
}

/**
 * Supervisor de oficina: revisión semanal, salvo la charla de 5 minutos (S4)
 * y la revisión de IPERC (S2), que siguen siendo diarias.
 */
export function frecuenciaEfectiva(item: Item, area: Area): Frecuencia {
  if (
    area.tipo === 'oficina' &&
    item.rol === 'supervisor' &&
    item.frecuencia === 'Diaria' &&
    !OBLIGACIONES_DIARIAS_OFICINA.includes(item.obligacion_codigo)
  ) {
    return 'Semanal';
  }
  return item.frecuencia;
}

export function clavePeriodica(itemCodigo: string, frecuencia: 'Semanal' | 'Mensual', hoy: string): string {
  return `${itemCodigo}|${periodoDe(frecuencia, hoy)}`;
}

/** ¿Toca mostrar este ítem hoy? */
export function tocaHoy(item: Item, ctx: ContextoChecklist): boolean {
  const f = frecuenciaEfectiva(item, ctx.area);
  switch (f) {
    case 'Diaria':
      return !ctx.diariosHechosHoy.has(item.codigo);
    case 'Semanal':
    case 'Mensual':
      return !ctx.periodicosCubiertos.has(clavePeriodica(item.codigo, f, ctx.hoy));
    case 'Según programa':
      return ctx.capacitacionHoy;
    case 'Cuando ocurra':
      return false; // van en el botón "Reportar ahora"
    default: {
      const req = ACTIVIDADES_POR_FRECUENCIA[f] ?? [];
      return req.some((a) => ctx.actividades.includes(a));
    }
  }
}

function ordenObligacion(codigo: string): number {
  const i = ORDEN_OBLIGACIONES.indexOf(codigo);
  if (i >= 0) return i;
  const m = /^([ST])(\d+)$/.exec(codigo);
  return m ? 100 + Number(m[2]) : 999;
}

/** Arma el checklist del día agrupado por obligación (S1…S7 / T1…T7). */
export function armarChecklist(ctx: ContextoChecklist): GrupoObligacion[] {
  const visibles = itemsDelArea(ctx.items, ctx.area, ctx.zona, ctx.rol).filter((it) => tocaHoy(it, ctx));
  const grupos = new Map<string, Item[]>();
  for (const it of visibles) {
    const lista = grupos.get(it.obligacion_codigo) ?? [];
    lista.push(it);
    grupos.set(it.obligacion_codigo, lista);
  }
  return [...grupos.entries()]
    .sort((a, b) => ordenObligacion(a[0]) - ordenObligacion(b[0]))
    .map(([obligacion, items]) => ({
      obligacion,
      items: items.sort((a, b) => a.orden - b.orden || a.codigo.localeCompare(b.codigo)),
    }));
}

/** Ítems "Cuando ocurra" para el botón "Reportar ahora" */
export function itemsReportables(items: Item[], area: Area, zona: Zona | null, rol: Rol): Item[] {
  return itemsDelArea(items, area, zona, rol).filter((it) => it.frecuencia === 'Cuando ocurra');
}
