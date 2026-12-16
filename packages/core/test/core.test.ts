import { describe, expect, it } from 'vitest';
import {
  armarChecklist,
  clavePeriodica,
  dHash,
  distanciaHamming,
  escribirQR,
  escribirEnlaceQR,
  filasAItems,
  hashPin,
  leerMatrizCSV,
  leerQR,
  semanaISO,
  validarAutorizacion,
  validarRespuesta,
  verificarPin,
  exportarMatrizCSV,
  claseRiesgo,
  componerItems,
  elegirPreguntas,
  estadoPlazo,
  ipercVacio,
  modulosDe,
  nivelRiesgo,
  plazoMaximo,
  semaforoCuota,
  semanaDe,
  validarIperc,
  type ItemModulo,
  type Area,
  type ContextoChecklist,
  type Item,
  type Zona,
} from '../src';

const oficina: Area = { id: 'a1', codigo: 'TI', nombre: 'Tecnología', tipo: 'oficina', oculta_s7_t3: true, gps_requerido: false };
const taller: Area = { id: 'a2', codigo: 'TALLER-MANT', nombre: 'Taller de Mantenimiento', tipo: 'operativa', oculta_s7_t3: false, gps_requerido: true };
const soldadura: Zona = { id: 'z1', area_id: 'a2', codigo: 'SOLDADURA', nombre: 'Soldadura' };
const zonas = [soldadura];

const mk = (p: Partial<Item> & Pick<Item, 'codigo'>): Item => ({
  area_ref: 'BASE',
  zona_codigo: null,
  rol: 'supervisor',
  obligacion_codigo: 'S1',
  articulo: '38.2',
  texto: p.codigo,
  evidencia_tipo: 'Ninguna',
  evidencia_detalle: null,
  frecuencia: 'Diaria',
  permite_na: false,
  orden: 0,
  ...p,
});

const items: Item[] = [
  mk({ codigo: 'B-S-01', obligacion_codigo: 'S4', articulo: '38.5', evidencia_tipo: 'Formulario' }),
  mk({ codigo: 'B-S-02', obligacion_codigo: 'S2', articulo: '38.3', evidencia_tipo: 'Dato', evidencia_detalle: 'N.º de IPERC revisados' }),
  mk({ codigo: 'B-S-03', obligacion_codigo: 'S1' }), // diaria → semanal en oficina
  mk({ codigo: 'B-S-04', obligacion_codigo: 'S7', articulo: '38.11' }),
  mk({ codigo: 'OF-S-01', area_ref: 'OFICINAS', obligacion_codigo: 'S6', articulo: '38.10', frecuencia: 'Mensual', texto: 'Extintor vigente' }),
  mk({ codigo: 'B-S-05', obligacion_codigo: 'S3', frecuencia: 'Al salir a campo' }),
  mk({ codigo: 'B-S-06', obligacion_codigo: 'S5', frecuencia: 'Cuando ocurra' }),
  mk({ codigo: 'B-T-01', rol: 'colaborador', obligacion_codigo: 'T1', articulo: '44.a' }),
  mk({ codigo: 'TM-S-01', area_ref: 'TALLER-MANT', obligacion_codigo: 'S7' }),
  mk({ codigo: 'TM-S-02', area_ref: 'TALLER-MANT', zona_codigo: 'SOLDADURA', obligacion_codigo: 'S3', frecuencia: 'Al intervenir' }),
];

const ctx = (p: Partial<ContextoChecklist> = {}): ContextoChecklist => ({
  items,
  area: oficina,
  zona: null,
  rol: 'supervisor',
  actividades: [],
  hoy: '2026-12-15',
  diariosHechosHoy: new Set(),
  periodicosCubiertos: new Set(),
  capacitacionHoy: false,
  ...p,
});

const codigos = (c: ContextoChecklist) => armarChecklist(c).flatMap((g) => g.items.map((i) => i.codigo));

describe('QR', () => {
  it('lee y escribe el formato DS024', () => {
    expect(leerQR('DS024|AREA:TALLER-MANT|ZONA:SOLDADURA')).toEqual({ area: 'TALLER-MANT', zona: 'SOLDADURA' });
    expect(leerQR('DS024|AREA:TI|ZONA:')).toEqual({ area: 'TI', zona: null });
    expect(leerQR('https://evil.example')).toBeNull();
    expect(escribirQR('ti')).toBe('DS024|AREA:TI|ZONA:');
    const enlace = escribirEnlaceQR('https://portal.example/cumplimiento/?x=1#qr', 'TALLER-MANT', 'SOLDADURA');
    expect(enlace).toBe('https://portal.example/cumplimiento/?qr=DS024%7CAREA%3ATALLER-MANT%7CZONA%3ASOLDADURA');
    expect(leerQR(enlace)).toEqual({ area: 'TALLER-MANT', zona: 'SOLDADURA' });
    expect(leerQR('https://x.example/?qr=DS024|AREA:TI|ZONA:')).toEqual({ area: 'TI', zona: null });
    expect(leerQR('https://x.example/?qr=https://evil.example')).toBeNull();
  });
});

describe('Checklist por capas y frecuencias', () => {
  it('supervisor de oficina en un día normal: diarios (S2, S4) + mensual del extintor + semanal la primera vez', () => {
    expect(codigos(ctx())).toEqual(['B-S-03', 'B-S-02', 'B-S-01', 'OF-S-01']);
  });

  it('oculta S7 en oficinas y no muestra "Cuando ocurra"', () => {
    const c = codigos(ctx());
    expect(c).not.toContain('B-S-04');
    expect(c).not.toContain('B-S-06');
  });

  it('el mensual del extintor desaparece cuando otro supervisor lo completó en el mes', () => {
    const cubiertos = new Set([clavePeriodica('OF-S-01', 'Mensual', '2026-12-02'), clavePeriodica('B-S-03', 'Semanal', '2026-12-14')]);
    expect(codigos(ctx({ periodicosCubiertos: cubiertos }))).toEqual(['B-S-02', 'B-S-01']);
    // vuelve a aparecer el mes siguiente
    expect(codigos(ctx({ periodicosCubiertos: cubiertos, hoy: '2027-01-04' }))).toContain('OF-S-01');
  });

  it('un diario ya llenado hoy por la persona no se repite', () => {
    expect(codigos(ctx({ diariosHechosHoy: new Set(['B-S-01', 'B-S-02']) }))).not.toContain('B-S-01');
  });

  it('"Al salir a campo" solo aparece si se eligió Salir a campo', () => {
    expect(codigos(ctx())).not.toContain('B-S-05');
    expect(codigos(ctx({ actividades: ['campo'] }))).toContain('B-S-05');
  });

  it('suma área y sub-zona en áreas operativas, sin ítems de oficina', () => {
    const c = codigos(ctx({ area: taller, zona: soldadura, actividades: ['caliente'] }));
    expect(c).toContain('TM-S-01');
    expect(c).toContain('TM-S-02');
    expect(c).toContain('B-S-04');
    expect(c).not.toContain('OF-S-01');
    expect(codigos(ctx({ area: taller, zona: null, actividades: ['intervenir'] }))).not.toContain('TM-S-02');
  });

  it('agrupa por obligación en orden', () => {
    const grupos = armarChecklist(ctx({ area: taller, zona: soldadura, actividades: ['campo', 'intervenir'] }));
    expect(grupos.map((g) => g.obligacion)).toEqual(['S1', 'S2', 'S3', 'S4', 'S7']);
  });

  it('semana ISO correcta', () => {
    expect(semanaISO('2026-12-15')).toBe('2026-W51');
    expect(semanaISO('2027-01-01')).toBe('2026-W53');
  });
});

describe('Trabajos de alto riesgo y matriz v2', () => {
  const ar: Item[] = [
    mk({ codigo: 'AR-S-01', obligacion_codigo: 'S11', frecuencia: 'Al realizar trabajo de alto riesgo' }),
    mk({ codigo: 'ALT-S-01', obligacion_codigo: 'S11', frecuencia: 'Al trabajar en altura' }),
    mk({ codigo: 'CON-S-01', obligacion_codigo: 'S11', frecuencia: 'Al ingresar a espacio confinado' }),
    mk({ codigo: 'VEH-S-01', obligacion_codigo: 'S9', frecuencia: 'Al conducir' }),
    mk({ codigo: 'B-S-08', obligacion_codigo: 'S8', frecuencia: 'Al salir a campo' }),
  ];
  const cod = (act: Parameters<typeof armarChecklist>[0]['actividades']) =>
    armarChecklist(ctx({ items: ar, area: taller, actividades: act })).flatMap((g) => g.items.map((i) => i.codigo));

  it('sin actividades no aparece nada de alto riesgo ni conducción', () => {
    expect(cod([])).toEqual([]);
  });
  it('trabajo en altura: PETAR general + ítems de altura, y cuenta como salir a campo', () => {
    expect(cod(['altura'])).toEqual(['B-S-08', 'ALT-S-01', 'AR-S-01']);
  });
  it('conducir activa solo lo de conducción y salir a campo', () => {
    expect(cod(['conducir'])).toEqual(['B-S-08', 'VEH-S-01']);
  });
  it('obligaciones ordenadas como el reglamento: 38.1 (S8) antes que 38.9 (S9) y 38.13 (S11)', () => {
    const g = armarChecklist(ctx({ items: ar, area: taller, actividades: ['altura', 'conducir', 'confinado'] }));
    expect(g.map((x) => x.obligacion)).toEqual(['S8', 'S9', 'S11']);
  });
  it('la matriz v2 del repositorio se importa sin errores', async () => {
    const { readFileSync } = await import('node:fs');
    const areas: Area[] = ['TI', 'GEO', 'MA', 'GS', 'TALLER-MANT', 'ALM-CEN', 'TI-SERV', 'MA-MUEST', 'GEO-TEST'].map((c) => ({
      id: c, codigo: c, nombre: c, tipo: 'oficina', oculta_s7_t3: true, gps_requerido: false,
    }));
    const zs: Zona[] = [['TALLER-MANT', 'MAQ-HERR'], ['TALLER-MANT', 'SOLDADURA'], ['TALLER-MANT', 'LAVADO-LUB'],
      ['ALM-CEN', 'RECEP-DESP'], ['ALM-CEN', 'ESTANTERIAS'], ['ALM-CEN', 'MAT-PELIG']].map(([a, c]) => ({ id: `${a}/${c}`, area_id: a, codigo: c, nombre: c }));
    const { filas, errores: e1 } = leerMatrizCSV(readFileSync(new URL('../../../matriz/matriz_ds024_v2.csv', import.meta.url), 'utf8'));
    const { items: it, errores: e2 } = filasAItems(filas, areas, zs);
    expect([...e1, ...e2]).toEqual([]);
    expect(it.length).toBeGreaterThan(100);
    // Un solo formulario de charla (S4) y uno de IPERC (T6): la app los dibuja como formularios especiales
    expect(it.filter((i) => i.obligacion_codigo === 'S4' && i.evidencia_tipo === 'Formulario')).toHaveLength(1);
    expect(it.filter((i) => i.obligacion_codigo === 'T6' && i.evidencia_tipo === 'Formulario')).toHaveLength(1);
  });
});

describe('Validaciones', () => {
  const vacia = { comentario: '', accion_inmediata: '', dato: '', fotos: 0 };
  it('un ❌ sin comentario ni foto no se puede guardar', () => {
    const e = validarRespuesta(items[2], { ...vacia, valor: 'no_cumple' });
    expect(e).toHaveLength(3);
    expect(validarRespuesta(items[2], { valor: 'no_cumple', comentario: 'x', accion_inmediata: 'Se detuvo la tarea', dato: '', fotos: 1 })).toEqual([]);
  });
  it('Foto y Dato se exigen también con ✅', () => {
    expect(validarRespuesta(mk({ codigo: 'x', evidencia_tipo: 'Foto' }), { ...vacia, valor: 'cumple' })).toHaveLength(1);
    expect(validarRespuesta(items[1], { ...vacia, valor: 'cumple' })).toHaveLength(1);
  });
  it('N/A solo si el ítem lo permite', () => {
    expect(validarRespuesta(items[2], { ...vacia, valor: 'na' })).toHaveLength(1);
  });
  it('autorización de montacargas vencida → ❌', () => {
    const aut = [{ trabajador_id: 't1', equipo: 'Montacargas', numero: 'MC-001', vence: '2026-12-01' }];
    expect(validarAutorizacion('mc-001', 't1', aut, '2026-12-15')).toMatchObject({ ok: false, motivo: 'vencida' });
    expect(validarAutorizacion('MC-001', 't2', aut, '2026-11-15')).toMatchObject({ ok: false, motivo: 'otra_persona' });
    expect(validarAutorizacion('MC-999', 't1', aut, '2026-11-15')).toMatchObject({ ok: false, motivo: 'no_existe' });
    expect(validarAutorizacion('MC-001', 't1', aut, '2026-11-15').ok).toBe(true);
  });
});

describe('CSV de la matriz', () => {
  const csv = [
    'Código;Área;Rol;Obligación;Art. DS 024;Ítem a verificar;Evidencia;Frecuencia;¿Permite N/A?',
    'B-S-02;Todas (base);Supervisor;S2 Controlar riesgos/IPERC;38.3;Revisé los IPERC;Dato: N.º de IPERC revisados;Diaria;No',
    'TM-S-03;Taller de Mantenimiento – Soldadura;Supervisor;S7 Guardas;38.11;"Guardas ""instaladas""";Foto;Al intervenir;Sí',
    'X-1;Área inventada;Supervisor;S1;38.2;x;—;Diaria;No',
  ].join('\n');

  it('lee, valida y reporta errores por fila', () => {
    const { filas, errores } = leerMatrizCSV(csv);
    expect(errores).toEqual([]);
    const r = filasAItems(filas, [oficina, taller], zonas);
    expect(r.items).toHaveLength(2);
    expect(r.items[0]).toMatchObject({ evidencia_tipo: 'Dato', evidencia_detalle: 'N.º de IPERC revisados', area_ref: 'BASE' });
    expect(r.items[1]).toMatchObject({ area_ref: 'TALLER-MANT', zona_codigo: 'SOLDADURA', texto: 'Guardas "instaladas"', permite_na: true });
    expect(r.errores[0].mensaje).toContain('no existe');
  });

  it('exporta e importa sin perder datos', () => {
    const { filas } = leerMatrizCSV(csv);
    const { items: a } = filasAItems(filas, [oficina, taller], zonas);
    const obs = [{ codigo: 'S2', nombre: 'Controlar riesgos/IPERC' }, { codigo: 'S7', nombre: 'Guardas' }];
    const vuelta = leerMatrizCSV(exportarMatrizCSV(a, [oficina, taller], zonas, obs));
    const { items: b } = filasAItems(vuelta.filas, [oficina, taller], zonas);
    expect(b).toEqual(a);
  });
});

describe('Hashes', () => {
  it('PIN con PBKDF2', async () => {
    const sal = 'AAAAAAAAAAAAAAAAAAAAAA==';
    const h = await hashPin('1234', sal, 1000);
    expect(await verificarPin('1234', h, sal, 1000)).toBe(true);
    expect(await verificarPin('4321', h, sal, 1000)).toBe(false);
  });
  it('dHash detecta fotos similares', () => {
    const base = Array.from({ length: 72 }, (_, i) => (i * 37) % 255);
    const parecida = base.map((v, i) => (i === 10 ? v + 1 : v));
    expect(distanciaHamming(dHash(base), dHash(parecida))).toBeLessThanOrEqual(2);
  });
});

describe('v3: módulos por área', () => {
  const banco = [
    { codigo: 'G1', modulo: 'INSP', alcance: 'GENERAL', para: 'todos', texto: 'g1', criticidad: 'media', referencia: null, orden: 1 },
    { codigo: 'G2', modulo: 'INSP', alcance: 'GENERAL', para: 'todos', texto: 'g2', criticidad: 'media', referencia: null, orden: 2 },
    ...Array.from({ length: 5 }, (_, i) => ({ codigo: `E${i}`, modulo: 'INSP', alcance: 'entorno:almacen', para: 'todos', texto: '', criticidad: 'media', referencia: null, orden: 10 + i })),
    ...Array.from({ length: 6 }, (_, i) => ({ codigo: `A${i}`, modulo: 'INSP', alcance: 'area:GRIFO', para: 'todos', texto: '', criticidad: 'alta', referencia: null, orden: 50 + i })),
    { codigo: 'X', modulo: 'EPP', alcance: 'excepto:oficina', para: 'todos', texto: '', criticidad: 'media', referencia: null, orden: 1 },
  ] as ItemModulo[];
  it('máximo 10: primero los del área, luego generales y luego el entorno', () => {
    const r = componerItems(banco, 'INSP', { codigo: 'GRIFO', entorno: 'almacen' }, 'campo').map((i) => i.codigo);
    expect(r).toHaveLength(10);
    expect(r).toEqual(['G1', 'G2', 'E0', 'E1', 'A0', 'A1', 'A2', 'A3', 'A4', 'A5']);
  });
  it('“excepto:oficina” no aparece en oficinas', () => {
    expect(componerItems(banco, 'EPP', { codigo: 'TI', entorno: 'oficina' }, 'trabajador')).toEqual([]);
    expect(componerItems(banco, 'EPP', { codigo: 'GRIFO', entorno: 'almacen' }, 'trabajador')).toHaveLength(1);
  });
  it('módulos y cuotas por categoría', () => {
    expect(modulosDe('trabajador')).toEqual(['EPP', 'OL', 'VEO', 'IPERC']);
    expect(modulosDe('lider')).toHaveLength(5);
    expect(semaforoCuota(2, 'lider')).toBe('ambar');
    expect(semaforoCuota(3, 'lider')).toBe('verde');
    expect(semaforoCuota(1, 'lider')).toBe('rojo');
    expect(semaforoCuota(5, 'trabajador')).toBe('verde');
    expect(semaforoCuota(1, 'campo')).toBe('rojo');
  });
  it('matriz IPERC igual a la de línea base', () => {
    expect(nivelRiesgo(3, 'C')).toBe(13);
    expect(nivelRiesgo(2, 'D')).toBe(12);
    expect(nivelRiesgo(5, 'B')).toBe(19);
    expect(nivelRiesgo(2, 'E')).toBe(16);
    expect(claseRiesgo(8)).toBe('A');
    expect(claseRiesgo(13)).toBe('M');
    expect(claseRiesgo(22)).toBe('B');
  });
  it('plazos: alta 24 h, el resto 48 h; estado del plazo', () => {
    const d = new Date('2026-12-16T15:00:00Z');
    expect(plazoMaximo('alta', d).toISOString()).toBe('2026-12-17T15:00:00.000Z');
    expect(plazoMaximo('baja', d).toISOString()).toBe('2026-12-18T15:00:00.000Z');
    expect(estadoPlazo('2026-12-16T14:00:00Z', d)).toBe('vencida');
    expect(estadoPlazo('2026-12-16T22:00:00Z', d)).toBe('vence_hoy');
  });
  it('semana con el formato del servidor', () => {
    expect(semanaDe(new Date('2026-12-16T15:00:00Z'))).toBe('2026-S51');
  });
  it('IPERC: valida filas y que el residual no empeore', () => {
    const i = ipercVacio('Grifo', 'Juan Pérez', new Date('2026-12-16T15:00:00Z'));
    expect(i.hora).toBe('10:00');
    expect(validarIperc(i).length).toBeGreaterThan(0);
    i.actividad = 'Reparación de tubería de 6"';
    i.filas = [{ peligro: 'Trabajo en caliente', riesgo: 'Quemaduras', nivel: 8, controles: 'EPP de soldador', residual: 22 }];
    expect(validarIperc(i)).toEqual([]);
    i.filas[0].residual = 5;
    expect(validarIperc(i)[0]).toMatch(/residual/);
  });
  it('preguntas: 5 al azar y reproducibles con la semilla', () => {
    const banco2 = Array.from({ length: 12 }, (_, k) => ({ p: `p${k}`, opciones: ['a', 'b'], correcta: 0 }));
    const a = elegirPreguntas(banco2, 5, 42);
    expect(a).toHaveLength(5);
    expect(elegirPreguntas(banco2, 5, 42)).toEqual(a);
    expect(new Set(a.map((x) => x.p)).size).toBe(5);
  });
});
