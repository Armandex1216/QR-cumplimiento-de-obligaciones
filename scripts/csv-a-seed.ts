// Convierte el CSV de la matriz en una migración SQL versionada (nueva versión publicada).
// Uso: npx tsx scripts/csv-a-seed.ts ruta/matriz.csv <version> [nota]
// Genera supabase/migrations/<timestamp>_ds024_matriz_v<version>.sql y muestra los errores por fila.
import { readFileSync, writeFileSync } from 'node:fs';
import { filasAItems, leerMatrizCSV, type Area, type Zona } from '../packages/core/src/index';

// Mismas áreas y sub-zonas que la migración de catálogos (códigos estables)
const AREAS: [string, string, 'oficina' | 'operativa'][] = [
  ['SEG-IND', 'Seguridad Industrial', 'oficina'],
  ['TI', 'Tecnología', 'oficina'],
  ['PLAN', 'Planeamiento', 'oficina'],
  ['GH', 'Gestión Humana', 'oficina'],
  ['CONT', 'Contabilidad', 'oficina'],
  ['MA', 'Medio Ambiente', 'oficina'],
  ['GS', 'Gestión Social', 'oficina'],
  ['MANT-OF', 'Mantenimiento (oficina)', 'oficina'],
  ['GEO', 'Geología', 'oficina'],
  ['TALLER-MANT', 'Taller de Mantenimiento', 'operativa'],
  ['ALM-CEN', 'Almacén Central', 'operativa'],
  ['TI-SERV', 'Sala de servidores', 'operativa'],
  ['MA-MUEST', 'Almacén de muestras', 'operativa'],
  ['GEO-TEST', 'Almacén de testigos', 'operativa'],
];
const ZONAS: [string, string, string][] = [
  ['TALLER-MANT', 'MAQ-HERR', 'Máquinas herramientas'],
  ['TALLER-MANT', 'SOLDADURA', 'Soldadura'],
  ['TALLER-MANT', 'LAVADO-LUB', 'Lavado y lubricación'],
  ['ALM-CEN', 'RECEP-DESP', 'Recepción y despacho'],
  ['ALM-CEN', 'ESTANTERIAS', 'Estanterías'],
  ['ALM-CEN', 'MAT-PELIG', 'Materiales peligrosos'],
];

const [archivo, versionTxt, ...nota] = process.argv.slice(2);
const version = Number(versionTxt);
if (!archivo || !Number.isInteger(version) || version < 1) {
  console.error('Uso: npx tsx scripts/csv-a-seed.ts matriz.csv <version> [nota]');
  process.exit(1);
}

const areas: Area[] = AREAS.map(([codigo, nombre, tipo]) => ({ id: codigo, codigo, nombre, tipo, oculta_s7_t3: tipo === 'oficina', gps_requerido: false }));
const zonas: Zona[] = ZONAS.map(([area, codigo, nombre]) => ({ id: `${area}/${codigo}`, area_id: area, codigo, nombre }));

const { filas, errores: errCab } = leerMatrizCSV(readFileSync(archivo, 'utf8'));
const { items, errores } = filasAItems(filas, areas, zonas);
for (const e of [...errCab, ...errores]) console.error(`Fila ${e.fila}: ${e.mensaje}`);
if (errCab.length || errores.length) {
  console.error(`\n${errCab.length + errores.length} errores. No se generó la migración.`);
  process.exit(2);
}

const q = (v: string | null) => (v == null ? 'null' : `'${v.replace(/'/g, "''")}'`);
const filasSql = items.map(
  (it) =>
    `  (${q(it.codigo)}, ${version}, ${q(it.area_ref)}, ${q(it.zona_codigo)}, ${q(it.rol)}, ${q(it.obligacion_codigo)}, ${q(it.articulo)}, ${q(it.texto)}, ${q(it.evidencia_tipo)}, ${q(it.evidencia_detalle)}, ${q(it.frecuencia)}, ${it.permite_na}, ${it.orden})`,
);
const sql = `-- Matriz de checklists v${version} generada desde ${archivo.split('/').pop()} (${items.length} ítems)
insert into public.ds024_matriz_versiones (version, nota, publicada)
values (${version}, ${q(nota.join(' ') || `Importada desde CSV (${items.length} ítems)`)}, true)
on conflict (version) do update set publicada = true, nota = excluded.nota;

insert into public.ds024_items (codigo, version, area_ref, zona_codigo, rol, obligacion_codigo, articulo, texto,
  evidencia_tipo, evidencia_detalle, frecuencia, permite_na, orden) values
${filasSql.join(',\n')}
on conflict (codigo, version) do update set area_ref = excluded.area_ref, zona_codigo = excluded.zona_codigo,
  rol = excluded.rol, obligacion_codigo = excluded.obligacion_codigo, articulo = excluded.articulo, texto = excluded.texto,
  evidencia_tipo = excluded.evidencia_tipo, evidencia_detalle = excluded.evidencia_detalle, frecuencia = excluded.frecuencia,
  permite_na = excluded.permite_na, orden = excluded.orden;
`;
const ts = new Date().toISOString().replace(/\D/g, '').slice(0, 14);
const salida = `supabase/migrations/${ts}_ds024_matriz_v${version}.sql`;
writeFileSync(salida, sql);
const porRol = items.reduce<Record<string, number>>((a, i) => ((a[i.rol] = (a[i.rol] ?? 0) + 1), a), {});
console.log(`OK: ${items.length} ítems (${JSON.stringify(porRol)}) → ${salida}`);
