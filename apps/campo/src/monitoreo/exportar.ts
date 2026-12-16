// Exportes a Excel del panel: IPERC continuo con el mismo formato COF-DGG05 y tablas (cumplimiento, desviaciones,
// peligros para el IPERC de línea base). exceljs se carga solo cuando se exporta.
import { claseRiesgo, type IpercContinuo } from '@ds024/core';

const AMARILLO = 'FFF2B705';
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
    c.font = { bold: o.bold, color: o.color ? { argb: o.color } : undefined, size: o.size ?? 10 };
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
  const cls = [['A', 'FFC0392B'], ['M', 'FFF2B705'], ['B', 'FF2E8B57']] as const;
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
    ['A', 'M', 'B'].forEach((t, k) => {
      celda(`${'CDE'[k]}${r}`, ci === t ? f.nivel : '', { center: true, bold: true });
      celda(`${'GHI'[k]}${r}`, cr === t ? f.residual : '', { center: true, bold: true });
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
