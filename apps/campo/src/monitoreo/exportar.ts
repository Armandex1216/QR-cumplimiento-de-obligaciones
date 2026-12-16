// Exportes a Excel del panel: IPERC continuo con el mismo formato COF-DGG05 y tablas (cumplimiento, desviaciones,
// peligros para el IPERC de línea base). exceljs se carga solo cuando se exporta.
import { claseRiesgo, type IpercContinuo } from '@ds024/core';

const AMARILLO = 'FFFFC000';
const NEGRO = 'FF1A1917';

async function descargar(nombre: string, wb: import('exceljs').Workbook) {
  const buf = await wb.xlsx.writeBuffer();
  const url = URL.createObjectURL(new Blob([buf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = nombre;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}

export async function exportarTabla(nombre: string, hoja: string, cabeceras: string[], filas: (string | number | null)[][]) {
  const ExcelJS = (await import('exceljs')).default;
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet(hoja.slice(0, 31));
  ws.addRow(cabeceras);
  filas.forEach((f) => ws.addRow(f.map((v) => v ?? '')));
  ws.getRow(1).eachCell((c) => {
    c.font = { bold: true, color: { argb: 'FFFFFFFF' } };
    c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: NEGRO } };
    c.alignment = { vertical: 'middle', wrapText: true };
  });
  ws.columns.forEach((col, i) => {
    const largo = Math.max(cabeceras[i].length, ...filas.map((f) => String(f[i] ?? '').length));
    col.width = Math.min(60, Math.max(10, largo + 2));
    col.alignment = { wrapText: true, vertical: 'top' };
  });
  ws.views = [{ state: 'frozen', ySplit: 1 }];
  ws.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: cabeceras.length } };
  await descargar(nombre, wb);
}

export async function exportarIperc(i: IpercContinuo, meta: { persona: string; area: string; uuid: string }) {
  const ExcelJS = (await import('exceljs')).default;
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet('IPERC continuo', { pageSetup: { orientation: 'landscape', paperSize: 9, fitToPage: true, fitToWidth: 1 } });
  ws.columns = [{ width: 24 }, { width: 30 }, { width: 6 }, { width: 6 }, { width: 6 }, { width: 46 }, { width: 6 }, { width: 6 }, { width: 6 }];
  const borde = { top: { style: 'thin' }, left: { style: 'thin' }, bottom: { style: 'thin' }, right: { style: 'thin' } } as const;
  const celda = (ref: string, v: string | number | null, o: { fill?: string; bold?: boolean; color?: string; center?: boolean; size?: number } = {}) => {
    const c = ws.getCell(ref);
    c.value = v ?? '';
    c.border = borde;
    c.alignment = { vertical: 'middle', horizontal: o.center ? 'center' : 'left', wrapText: true };
    c.font = { name: 'Arial', bold: o.bold, color: o.color ? { argb: o.color } : undefined, size: o.size ?? 10 };
    if (o.fill) c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: o.fill } };
    return c;
  };
  const unir = (r: string, v: string | number | null, o?: Parameters<typeof celda>[2]) => {
    ws.mergeCells(r);
    celda(r.split(':')[0], v, o);
  };

  unir('A1:G1', 'ARES', { bold: true, size: 18 });
  unir('H1:I1', 'COF-DGG05 · Versión 3', { size: 8, center: true });
  unir('A2:I2', 'IPERC CONTINUO', { fill: NEGRO, color: 'FFFFFFFF', bold: true, center: true, size: 12 });
  unir('A3:I3', 'DATOS DE TRABAJADORES:', { bold: true });
  celda('A4', 'FECHA', { fill: AMARILLO, bold: true, center: true });
  unir('B4:E4', 'LUGAR DE TRABAJO', { fill: AMARILLO, bold: true, center: true });
  unir('F4:G4', 'APELLIDOS Y NOMBRES', { fill: AMARILLO, bold: true, center: true });
  unir('H4:I4', 'FIRMA', { fill: AMARILLO, bold: true, center: true });
  celda('A5', i.fecha, { center: true });
  unir('B5:E5', i.lugar);
  celda('A6', 'HORA', { fill: AMARILLO, bold: true, center: true });
  unir('B6:E6', 'ACTIVIDAD A REALIZAR', { fill: AMARILLO, bold: true, center: true });
  celda('A7', i.hora, { center: true });
  unir('B7:E8', i.actividad);
  const nombres = [...i.trabajadores, '', '', '', '', ''].slice(0, Math.max(5, i.trabajadores.length));
  nombres.forEach((n, k) => {
    unir(`F${5 + k}:G${5 + k}`, n);
    unir(`H${5 + k}:I${5 + k}`, '');
  });
  let r = 5 + nombres.length + 1;
  unir(`A${r}:A${r + 1}`, 'PELIGRO', { fill: AMARILLO, bold: true, center: true });
  unir(`B${r}:B${r + 1}`, 'RIESGO', { fill: AMARILLO, bold: true, center: true });
  unir(`C${r}:E${r}`, 'EVALUACIÓN DE RIESGO', { fill: AMARILLO, bold: true, center: true, size: 8 });
  unir(`F${r}:F${r + 1}`, 'MEDIDAS DE CONTROL A IMPLEMENTAR', { fill: AMARILLO, bold: true, center: true });
  unir(`G${r}:I${r}`, 'EVALUACIÓN DEL RIESGO RESIDUAL', { fill: AMARILLO, bold: true, center: true, size: 8 });
  const cls = [['A', 'FFFF0000'], ['M', 'FFFFC000'], ['B', 'FF00B050']] as const;
  cls.forEach(([t, c], k) => {
    celda(`${'CDE'[k]}${r + 1}`, t, { fill: c, bold: true, center: true, color: 'FFFFFFFF' });
    celda(`${'GHI'[k]}${r + 1}`, t, { fill: c, bold: true, center: true, color: 'FFFFFFFF' });
  });
  r += 2;
  const filas = [...i.filas, ...Array(Math.max(0, 6 - i.filas.length)).fill({ peligro: '', riesgo: '', nivel: null, controles: '', residual: null })];
  for (const f of filas) {
    celda(`A${r}`, f.peligro);
    celda(`B${r}`, f.riesgo);
    const ci = claseRiesgo(f.nivel);
    const cr = claseRiesgo(f.residual);
    const tono = { A: 'FFFF0000', M: 'FFFFFF00', B: 'FF00B050' } as const;
    ['A', 'M', 'B'].forEach((t, k) => {
      celda(`${'CDE'[k]}${r}`, ci === t ? f.nivel : '', { center: true, bold: true, fill: ci === t ? tono[t] : undefined });
      celda(`${'GHI'[k]}${r}`, cr === t ? f.residual : '', { center: true, bold: true, fill: cr === t ? tono[t] : undefined });
    });
    celda(`F${r}`, f.controles);
    ws.getRow(r).height = 30;
    r++;
  }
  r++;
  unir(`A${r}:I${r}`, 'SECUENCIA PARA CONTROLAR EL PELIGRO Y REDUCIR EL RIESGO DE LA ACTIVIDAD', { bold: true });
  i.secuencia.forEach((s, k) => unir(`A${r + 1 + k}:I${r + 1 + k}`, `${k + 1}.- ${s}`));
  r += i.secuencia.length + 2;
  unir(`A${r}:I${r}`, 'DATOS DE LOS SUPERVISORES', { bold: true });
  r++;
  celda(`A${r}`, 'HORA', { fill: AMARILLO, bold: true, center: true });
  unir(`B${r}:E${r}`, 'NOMBRE SUPERVISOR', { fill: AMARILLO, bold: true, center: true });
  unir(`F${r}:G${r}`, 'MEDIDA CORRECTIVA', { fill: AMARILLO, bold: true, center: true });
  unir(`H${r}:I${r}`, 'FIRMA', { fill: AMARILLO, bold: true, center: true });
  r++;
  celda(`A${r}`, i.supervisor.hora, { center: true });
  unir(`B${r}:E${r}`, i.supervisor.nombre);
  unir(`F${r}:G${r}`, i.supervisor.medida);
  unir(`H${r}:I${r}`, '');
  r += 2;
  unir(`A${r}:I${r}`, `Registro digital ${meta.uuid} · subido por ${meta.persona} · ${meta.area}. Transcripción del formato físico (ver foto adjunta en el sistema).`, {
    size: 8,
    color: 'FF6B6455',
  });
  await descargar(`IPERC-continuo_${i.fecha}_${meta.persona.replace(/[^\p{L}\d]+/gu, '-')}.xlsx`, wb);
}

// ── IPERC de línea base: misma estructura que el formato de la U.M. (COM-…-ASS-FOR-001) ──────────────
const ORO = 'FFFFCC00';
const COLOR_NIVEL = (n: number | null) => (n == null ? undefined : n <= 8 ? 'FFFF0000' : n <= 15 ? 'FFFFFF00' : 'FF00B050');
/** Cada nivel 1–25 aparece una sola vez en la matriz: de él se recuperan severidad y probabilidad */
function sevProb(n: number | null): [number | null, string | null] {
  const M = [
    [1, 2, 4, 7, 11],
    [3, 5, 8, 12, 16],
    [6, 9, 13, 17, 20],
    [10, 14, 18, 21, 23],
    [15, 19, 22, 24, 25],
  ];
  for (let s = 0; s < 5; s++) {
    const p = M[s].indexOf(n ?? -1);
    if (p >= 0) return [s + 1, 'ABCDE'[p]];
  }
  return [null, null];
}

export interface FilaLineaBase {
  area: string;
  actividad: string | null;
  peligro: string;
  riesgos: string | null;
  nivel: number | null;
  controles: string | null;
  residual: number | null;
  veces: number;
  fuente: string;
}

export async function exportarLineaBase(filas: FilaLineaBase[], meta: { desde: string; hasta: string }) {
  const ExcelJS = (await import('exceljs')).default;
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet('IPERC línea base', {
    pageSetup: { orientation: 'landscape', paperSize: 8 as never, fitToPage: true, fitToWidth: 1, fitToHeight: 0 },
    views: [{ state: 'frozen', ySplit: 14, xSplit: 0 }],
  });
  const anchos: Record<string, number> = {
    A: 2.4, B: 9.4, C: 30, D: 4.4, E: 31, F: 24, G: 24, H: 7.9, I: 7.9, J: 7.9, K: 45, L: 18, M: 14, N: 32, O: 11, P: 10.7, Q: 10.3,
    R: 22, S: 18, T: 18, U: 30, V: 50, W: 40, X: 11.9, Y: 11, Z: 11, AA: 30, AB: 16,
  };
  Object.entries(anchos).forEach(([c, w]) => (ws.getColumn(c).width = w));
  const borde = { top: { style: 'thin' }, left: { style: 'thin' }, bottom: { style: 'thin' }, right: { style: 'thin' } } as const;
  const f = (ref: string, v: unknown, o: { sz?: number; b?: boolean; fill?: string; color?: string; h?: 'left' | 'center'; rot?: number; borde?: boolean; u?: boolean; font?: string } = {}) => {
    const c = ws.getCell(ref);
    c.value = (v ?? '') as never;
    c.font = { name: o.font ?? 'Arial', size: o.sz ?? 11, bold: o.b, color: o.color ? { argb: o.color } : undefined, underline: o.u };
    c.alignment = { horizontal: o.h ?? 'center', vertical: 'middle', wrapText: true, textRotation: o.rot };
    if (o.fill) c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: o.fill } };
    if (o.borde !== false) c.border = borde;
    return c;
  };
  const m = (r: string, v: unknown, o?: Parameters<typeof f>[2]) => {
    ws.mergeCells(r);
    f(r.split(':')[0], v, o);
  };

  // Cabecera
  m('B1:F3', 'ARES · U.M. PALLANCATA', { sz: 16, b: true, h: 'left', borde: false, color: 'FF1A1917' });
  m('Y1:AB1', 'IPERC LÍNEA BASE – insumo de campo', { sz: 9 });
  m('Y2:AA2', 'FECHA', { sz: 9, b: true });
  f('AB2', 'VERSIÓN', { sz: 9, b: true });
  m('Y3:AA3', new Date().toLocaleDateString('es-PE'), { sz: 9 });
  f('AB3', 'Borrador', { sz: 9 });
  ws.getRow(5).height = 30;
  m('B5:AB5', 'IDENTIFICACIÓN DE PELIGROS, EVALUACIÓN Y CONTROL DE RIESGOS  -  IPERC LÍNEA BASE', { sz: 16, b: true, fill: 'FF000000', color: 'FFFFFFFF', font: 'Arial Black' });
  const etiqueta = (r: string, t: string) => m(r, t, { sz: 11, b: true, h: 'left', borde: false });
  const valor = (r: string, t: string) => m(r, t, { sz: 11, h: 'left', borde: false, u: true });
  etiqueta('B7:E7', 'UNIDAD / PROYECTO:');
  valor('F7:J7', 'PALLANCATA');
  etiqueta('N7:Q7', 'FECHA ELABORACIÓN:');
  valor('R7:T7', new Date().toLocaleDateString('es-PE'));
  etiqueta('V7:W7', 'EQUIPO MULTIDISCIPLINARIO:');
  etiqueta('B9:E9', 'CIA / EMPRESA CONTRATISTA:');
  valor('F9:J9', 'CÍA. MINERA ARES S.A.C.');
  etiqueta('N9:Q9', 'PERIODO DE REPORTES:');
  valor('R9:T9', `${meta.desde} al ${meta.hasta}`);
  etiqueta('B11:E11', 'ÁREA / SECCIÓN:');
  valor('F11:J11', [...new Set(filas.map((x) => x.area))].length === 1 ? filas[0]?.area ?? '' : 'Varias áreas (ver columna SUB PROCESO)');
  etiqueta('N11:Q11', 'FUENTE:');
  valor('R11:U11', 'Peligros reportados en campo (IP de supervisión e IPERC continuo)');

  // Encabezado de la tabla (filas 13 y 14)
  ws.getRow(13).height = 45;
  ws.getRow(14).height = 120;
  const H = { sz: 11, b: true, fill: ORO };
  const V = { ...H, rot: 90 };
  m('B13:B14', 'ITEM', H);
  m('C13:D14', 'SUB PROCESO', H);
  m('E13:E14', 'ACTIVIDAD', H);
  m('F13:F14', 'OCUPACIÓN', H);
  m('G13:G14', 'TAREA', H);
  m('H13:H14', 'RUTINA', V);
  m('I13:I14', 'NO RUTINA', V);
  m('J13:J14', 'EMERGENCIA', V);
  m('K13:K14', 'PELIGROS', H);
  m('L13:L14', 'BLANCOS (PEMA)', H);
  f('M13', 'GENERO', H);
  f('M14', 'HOMBRE / MUJER', H);
  m('N13:N14', 'RIESGOS', H);
  m('O13:P13', 'EVALUACIÓN INICIAL', H);
  f('O14', 'SEVERIDAD', V);
  f('P14', 'PROBABIL.', V);
  m('Q13:Q14', 'NIVEL DE RIESGO', V);
  m('R13:R14', 'RESULTADO DE LA INVESTIGACIÓN', V);
  m('S13:W13', 'JERARQUÍA DE CONTROLES  /  ORDEN DE PRIORIDAD', H);
  f('S14', '(1ro)\nELIMINACIÓN', H);
  f('T14', '(2do)\nSUSTITUCIÓN', H);
  f('U14', '(3ro)\nCONTROLES DE INGENIERÍA', H);
  f('V14', '(4to)\nSEÑALIZACIÓN, ALERTAS Y/O CONTROLES ADMINISTRATIVOS', H);
  f('W14', '(5to)\nEPP', H);
  m('X13:Y13', 'EVALUACIÓN CON CONTROLES', H);
  f('X14', 'SEVERIDAD', V);
  f('Y14', 'PROBABIL.', V);
  m('Z13:Z14', 'NIVEL DE RIESGO', V);
  m('AA13:AA14', 'ACCIÓN DE MEJORA', H);
  m('AB13:AB14', 'RESPONSABLE', H);

  // Filas: una por peligro reportado
  filas.forEach((x, i) => {
    const r = 15 + i;
    const [s0, p0] = sevProb(x.nivel);
    const [s1, p1] = sevProb(x.residual);
    const t = { sz: 10 };
    f(`B${r}`, i + 1, t);
    m(`C${r}:D${r}`, x.area, t);
    f(`E${r}`, x.actividad, t);
    f(`F${r}`, null, t);
    f(`G${r}`, x.actividad, t);
    f(`H${r}`, 'R', t);
    f(`I${r}`, null, t);
    f(`J${r}`, null, t);
    f(`K${r}`, x.peligro, t);
    f(`L${r}`, 'Persona', t);
    f(`M${r}`, null, t);
    f(`N${r}`, x.riesgos, t);
    f(`O${r}`, s0, t);
    f(`P${r}`, p0, t);
    f(`Q${r}`, x.nivel, { sz: 10, b: true, fill: COLOR_NIVEL(x.nivel) });
    f(`R${r}`, `Reportado ${x.veces} vez/veces · ${x.fuente}`, { sz: 9 });
    for (const c of ['S', 'T', 'U', 'W']) f(`${c}${r}`, null, t);
    f(`V${r}`, x.controles, { sz: 10 });
    f(`X${r}`, s1, t);
    f(`Y${r}`, p1, t);
    f(`Z${r}`, x.residual, { sz: 10, b: true, fill: COLOR_NIVEL(x.residual) });
    f(`AA${r}`, null, t);
    f(`AB${r}`, null, t);
    ws.getRow(r).height = 48;
  });
  const fin = 15 + filas.length + 1;
  m(`B${fin}:W${fin}`, 'Nota: los controles reportados en campo se colocan en la columna (4to); el equipo multidisciplinario debe clasificarlos según la jerarquía, completar ocupación, género y responsable antes de incorporarlos al IPERC de línea base.', {
    sz: 9, h: 'left', borde: false, color: 'FF595959',
  });
  await descargar(`IPERC_linea_base_insumo_${meta.desde}_${meta.hasta}.xlsx`, wb);
}
