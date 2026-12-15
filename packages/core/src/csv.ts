import {
  AREA_BASE,
  AREA_OFICINAS,
  EVIDENCIAS,
  FRECUENCIAS,
  type Area,
  type EvidenciaTipo,
  type Frecuencia,
  type Item,
  type Zona,
} from './tipos';

/** Quita tildes, pasa a minúsculas y colapsa espacios */
export function normalizar(s: string): string {
  return s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

/** Parser CSV (RFC 4180) con detección de separador , o ; */
export function parsearCSV(texto: string): string[][] {
  const limpio = texto.replace(/^﻿/, '');
  const primeraLinea = limpio.split(/\r?\n/, 1)[0] ?? '';
  const sep = (primeraLinea.match(/;/g)?.length ?? 0) > (primeraLinea.match(/,/g)?.length ?? 0) ? ';' : ',';
  const filas: string[][] = [];
  let fila: string[] = [];
  let campo = '';
  let comillas = false;
  for (let i = 0; i < limpio.length; i++) {
    const c = limpio[i];
    if (comillas) {
      if (c === '"') {
        if (limpio[i + 1] === '"') {
          campo += '"';
          i++;
        } else comillas = false;
      } else campo += c;
    } else if (c === '"') comillas = true;
    else if (c === sep) {
      fila.push(campo);
      campo = '';
    } else if (c === '\n' || c === '\r') {
      if (c === '\r' && limpio[i + 1] === '\n') i++;
      fila.push(campo);
      filas.push(fila);
      fila = [];
      campo = '';
    } else campo += c;
  }
  if (campo !== '' || fila.length) {
    fila.push(campo);
    filas.push(fila);
  }
  return filas.filter((f) => f.some((c) => c.trim() !== ''));
}

const COLUMNAS = {
  codigo: ['codigo'],
  area: ['area'],
  rol: ['rol'],
  obligacion: ['obligacion'],
  articulo: ['art. ds 024', 'art ds 024', 'articulo', 'art. ds 024-2016-em'],
  texto: ['item a verificar', 'item'],
  evidencia: ['evidencia'],
  frecuencia: ['frecuencia'],
  permite_na: ['¿permite n/a?', 'permite n/a', 'permite na', '¿permite na?'],
} as const;
type Columna = keyof typeof COLUMNAS;

export interface ErrorCSV {
  fila: number;
  mensaje: string;
}

export interface FilaMatriz {
  codigo: string;
  area: string;
  rol: string;
  obligacion: string;
  articulo: string;
  texto: string;
  evidencia: string;
  frecuencia: string;
  permite_na: string;
}

export function leerMatrizCSV(texto: string): { filas: (FilaMatriz & { linea: number })[]; errores: ErrorCSV[] } {
  const crudas = parsearCSV(texto);
  const errores: ErrorCSV[] = [];
  if (crudas.length === 0) return { filas: [], errores: [{ fila: 0, mensaje: 'El archivo está vacío' }] };
  const cab = crudas[0].map(normalizar);
  const idx = {} as Record<Columna, number>;
  for (const [col, alias] of Object.entries(COLUMNAS) as [Columna, readonly string[]][]) {
    const i = cab.findIndex((h) => alias.includes(h));
    if (i < 0) errores.push({ fila: 1, mensaje: `Falta la columna "${alias[0]}"` });
    idx[col] = i;
  }
  if (errores.length) return { filas: [], errores };
  const filas = crudas.slice(1).map((f, n) => {
    const v = (c: Columna) => (f[idx[c]] ?? '').trim();
    return {
      linea: n + 2,
      codigo: v('codigo'),
      area: v('area'),
      rol: v('rol'),
      obligacion: v('obligacion'),
      articulo: v('articulo'),
      texto: v('texto'),
      evidencia: v('evidencia'),
      frecuencia: v('frecuencia'),
      permite_na: v('permite_na'),
    };
  });
  return { filas, errores };
}

export function leerEvidencia(s: string): { tipo: EvidenciaTipo; detalle: string | null } {
  const t = s.trim();
  if (t === '' || t === '—' || t === '-' || t === '–') return { tipo: 'Ninguna', detalle: null };
  const i = t.indexOf(':');
  const cabeza = i >= 0 ? t.slice(0, i) : t;
  const detalle = i >= 0 ? t.slice(i + 1).trim() || null : null;
  const tipo = EVIDENCIAS.find((e) => normalizar(e) === normalizar(cabeza));
  return { tipo: tipo ?? 'Ninguna', detalle: tipo ? detalle : t };
}

export function leerFrecuencia(s: string): Frecuencia | null {
  return FRECUENCIAS.find((f) => normalizar(f) === normalizar(s)) ?? null;
}

/**
 * Resuelve la columna "Área" del CSV a area_ref + zona.
 * Acepta "Todas (base)", "Todas las oficinas", el código o el nombre del área,
 * y "Área – Sub-zona" (separadores – — - / >) para ítems de sub-zona.
 */
export function resolverArea(
  texto: string,
  areas: Area[],
  zonas: Zona[],
): { area_ref: string; zona_codigo: string | null } | null {
  const n = normalizar(texto);
  if (n.startsWith('todas (base)') || n === 'todas' || n === 'base') return { area_ref: AREA_BASE, zona_codigo: null };
  if (n.startsWith('todas las oficinas')) return { area_ref: AREA_OFICINAS, zona_codigo: null };
  const buscarArea = (s: string) =>
    areas.find((a) => normalizar(a.codigo) === normalizar(s) || normalizar(a.nombre) === normalizar(s));
  const directa = buscarArea(texto);
  if (directa) return { area_ref: directa.codigo, zona_codigo: null };
  const partes = texto.split(/\s+[–—\-/>]\s+|\s*[–—>]\s*/).map((p) => p.trim()).filter(Boolean);
  if (partes.length >= 2) {
    const area = buscarArea(partes[0]);
    if (!area) return null;
    const resto = normalizar(partes.slice(1).join(' '));
    const zona = zonas.find(
      (z) => z.area_id === area.id && (normalizar(z.codigo) === resto || normalizar(z.nombre) === resto),
    );
    return zona ? { area_ref: area.codigo, zona_codigo: zona.codigo } : null;
  }
  // ¿Es solo el nombre de una sub-zona?
  const zonaSola = zonas.filter((z) => normalizar(z.nombre) === n || normalizar(z.codigo) === n);
  if (zonaSola.length === 1) {
    const area = areas.find((a) => a.id === zonaSola[0].area_id);
    if (area) return { area_ref: area.codigo, zona_codigo: zonaSola[0].codigo };
  }
  return null;
}

/** Convierte las filas del CSV en ítems validados */
export function filasAItems(
  filas: (FilaMatriz & { linea: number })[],
  areas: Area[],
  zonas: Zona[],
): { items: Item[]; errores: ErrorCSV[] } {
  const items: Item[] = [];
  const errores: ErrorCSV[] = [];
  const vistos = new Set<string>();
  filas.forEach((f, orden) => {
    const err = (mensaje: string) => errores.push({ fila: f.linea, mensaje: `${f.codigo || '(sin código)'}: ${mensaje}` });
    if (!f.codigo) return err('falta el código');
    if (vistos.has(f.codigo)) return err('código repetido');
    vistos.add(f.codigo);
    const rolN = normalizar(f.rol);
    const rol = rolN.startsWith('supervisor') ? 'supervisor' : rolN.startsWith('colaborador') ? 'colaborador' : null;
    if (!rol) return err(`rol "${f.rol}" no reconocido (Supervisor | Colaborador)`);
    const ob = /^\s*([ST]\d+)/i.exec(f.obligacion);
    if (!ob) return err(`obligación "${f.obligacion}" sin código S1–S7 / T1–T7`);
    const area = resolverArea(f.area, areas, zonas);
    if (!area) return err(`área "${f.area}" no existe`);
    const frecuencia = leerFrecuencia(f.frecuencia);
    if (!frecuencia) return err(`frecuencia "${f.frecuencia}" no reconocida`);
    if (!f.texto) return err('falta el texto del ítem');
    const ev = leerEvidencia(f.evidencia);
    items.push({
      codigo: f.codigo,
      area_ref: area.area_ref,
      zona_codigo: area.zona_codigo,
      rol,
      obligacion_codigo: ob[1].toUpperCase(),
      articulo: f.articulo.replace(/^art\.?\s*/i, ''),
      texto: f.texto,
      evidencia_tipo: ev.tipo,
      evidencia_detalle: ev.detalle,
      frecuencia,
      permite_na: normalizar(f.permite_na).startsWith('si'),
      orden,
    });
  });
  return { items, errores };
}

function celda(s: string): string {
  return /[",;\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

/** Exporta la matriz con las mismas columnas del CSV original */
export function exportarMatrizCSV(
  items: Item[],
  areas: Area[],
  zonas: Zona[],
  obligaciones: { codigo: string; nombre: string }[],
): string {
  const cab = ['Código', 'Área', 'Rol', 'Obligación', 'Art. DS 024', 'Ítem a verificar', 'Evidencia', 'Frecuencia', '¿Permite N/A?'];
  const lineas = [cab.join(',')];
  for (const it of [...items].sort((a, b) => a.orden - b.orden)) {
    let area = it.area_ref;
    if (area === AREA_BASE) area = 'Todas (base)';
    else if (area === AREA_OFICINAS) area = 'Todas las oficinas';
    else {
      const a = areas.find((x) => x.codigo === it.area_ref);
      const z = it.zona_codigo ? zonas.find((x) => x.area_id === a?.id && x.codigo === it.zona_codigo) : null;
      area = (a?.nombre ?? it.area_ref) + (z ? ` – ${z.nombre}` : '');
    }
    const ob = obligaciones.find((o) => o.codigo === it.obligacion_codigo);
    const ev =
      it.evidencia_tipo === 'Ninguna' ? '—' : it.evidencia_detalle ? `${it.evidencia_tipo}: ${it.evidencia_detalle}` : it.evidencia_tipo;
    lineas.push(
      [
        it.codigo,
        area,
        it.rol === 'supervisor' ? 'Supervisor' : 'Colaborador',
        ob ? `${ob.codigo} ${ob.nombre}` : it.obligacion_codigo,
        it.articulo,
        it.texto,
        ev,
        it.frecuencia,
        it.permite_na ? 'Sí' : 'No',
      ]
        .map(celda)
        .join(','),
    );
  }
  return lineas.join('\n') + '\n';
}
