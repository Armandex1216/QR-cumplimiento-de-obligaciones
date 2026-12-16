// Piezas comunes de los módulos v3: foto con la cámara de la app, botones Cumple / No cumple / N/A,
// plazo de levantamiento y guardado local del registro (queda en cola y se envía con señal).
import { useEffect, useMemo, useState } from 'react';
import { MODULOS, plazoMaximo, semanaDe, type Criticidad, type Modulo, type Valor } from '@ds024/core';
import { Camara } from '../componentes/Camara';
import { APP_VERSION } from '../config';
import { db } from '../db';
import type { FotoTomada } from '../foto';
import type { AreaV3, SesionV3 } from './datos';

export function FotoCampo({
  foto,
  onFoto,
  texto = 'Tomar foto de evidencia',
  falta = false,
}: {
  foto: FotoTomada | null;
  onFoto: (f: FotoTomada | null) => void;
  texto?: string;
  falta?: boolean;
}) {
  const [abierta, setAbierta] = useState(false);
  return (
    <>
      {foto ? (
        <div className="mt-2 flex items-center gap-3">
          <img src={foto.url} alt="Evidencia" className="h-20 w-20 rounded-lg border-2 border-linea object-cover" />
          <div className="text-sm font-semibold text-mut">
            Foto tomada {new Date(foto.tomada_en).toLocaleTimeString('es-PE', { hour: '2-digit', minute: '2-digit' })}
            {foto.gps ? ' · con GPS' : ''}
            <button onClick={() => setAbierta(true)} className="mt-1 block font-bold text-oro3 underline">
              Cambiar foto
            </button>
          </div>
        </div>
      ) : (
        <button
          onClick={() => setAbierta(true)}
          className={`mt-2 w-full rounded-2xl border-2 border-dashed px-3 py-4 text-base font-extrabold ${falta ? 'border-mal bg-mal-suave text-mal' : 'border-oro bg-oro-suave text-tinta'}`}
        >
          📷 {texto}
        </button>
      )}
      {abierta && (
        <Camara
          conGps
          onFoto={(f) => {
            onFoto(f);
            setAbierta(false);
          }}
          onCerrar={() => setAbierta(false)}
        />
      )}
    </>
  );
}

export function BotonesCNA({ valor, onCambio }: { valor: Valor | null; onCambio: (v: Valor) => void }) {
  const b = (v: Valor, icono: string, txt: string, act: string, base: string) => (
    <button
      onClick={() => onCambio(v)}
      className={`flex min-h-[64px] flex-col items-center justify-center rounded-2xl border-2 px-1 font-extrabold leading-tight transition active:scale-95 ${valor === v ? act : base}`}
    >
      <span className="text-2xl leading-none">{icono}</span>
      <span className="mt-1 text-[15px]">{txt}</span>
    </button>
  );
  return (
    <div className="mt-3 grid grid-cols-[1fr_1fr_0.75fr] gap-2">
      {b('C', '✓', 'Cumple', 'border-ok bg-ok text-white shadow-[0_8px_18px_-10px_rgba(47,138,87,1)]', 'border-ok/40 bg-ok-suave text-ok')}
      {b('NC', '✕', 'No cumple', 'border-mal bg-mal text-white shadow-[0_8px_18px_-10px_rgba(176,42,42,1)]', 'border-mal/40 bg-mal-suave text-mal')}
      {b('NA', '—', 'N/A', 'border-tinta bg-tinta text-white', 'border-linea bg-papel text-mut')}
    </div>
  );
}

/** Opciones de plazo dentro del máximo (24 h si es crítica, 48 h si no) */
function opcionesPlazo(criticidad: Criticidad, desde: Date) {
  const max = plazoMaximo(criticidad, desde);
  const lima = (dias: number, h: number) => {
    const base = new Date(desde.getTime() - 5 * 3_600_000);
    const f = new Date(Date.UTC(base.getUTCFullYear(), base.getUTCMonth(), base.getUTCDate() + dias, h + 5, 0));
    return f;
  };
  const cands: { etiqueta: string; fecha: Date }[] = [
    { etiqueta: 'Hoy mismo (en el turno)', fecha: new Date(Math.min(desde.getTime() + 4 * 3_600_000, max.getTime())) },
    { etiqueta: 'Hoy 6:00 p. m.', fecha: lima(0, 18) },
    { etiqueta: 'Mañana 12:00 m.', fecha: lima(1, 12) },
    { etiqueta: 'Mañana 6:00 p. m.', fecha: lima(1, 18) },
    { etiqueta: 'Pasado mañana 12:00 m.', fecha: lima(2, 12) },
  ];
  const vistos = new Set<number>();
  return cands.filter((c) => {
    const ok = c.fecha > desde && c.fecha <= max && !vistos.has(c.fecha.getTime());
    vistos.add(c.fecha.getTime());
    return ok;
  });
}

export function PlazoLevantamiento({
  criticidad,
  valor,
  onCambio,
  falta,
}: {
  criticidad: Criticidad;
  valor: string | null;
  onCambio: (iso: string) => void;
  falta?: boolean;
}) {
  const desde = useMemo(() => new Date(), []);
  const ops = useMemo(() => opcionesPlazo(criticidad, desde), [criticidad, desde]);
  return (
    <div className="mt-3">
      <p className={`text-xs font-bold uppercase tracking-wider ${falta ? 'text-mal' : 'text-oro3'}`}>
        ¿Hasta cuándo la levantas? {criticidad === 'alta' ? '(crítica: máximo 24 h)' : '(máximo 48 h)'}
      </p>
      <div className="mt-1 flex flex-wrap gap-2">
        {ops.map((o) => {
          const iso = o.fecha.toISOString();
          return (
            <button
              key={iso}
              onClick={() => onCambio(iso)}
              className={`rounded-full border-2 px-4 py-2 text-[15px] font-bold ${valor === iso ? 'border-tinta bg-tinta text-white' : 'border-linea bg-white'}`}
            >
              {o.etiqueta}
            </button>
          );
        })}
      </div>
    </div>
  );
}

export interface DesviacionNueva {
  id: string;
  item_codigo: string | null;
  item_texto: string;
  descripcion: string;
  criticidad: Criticidad;
  plazo: string;
  foto: FotoTomada;
}

/** Guarda el módulo en el celular (cola de envío) y deja sus desviaciones visibles en "Mis desviaciones". */
export async function guardarModulo(p: {
  sesion: SesionV3;
  area: AreaV3;
  modulo: Modulo;
  iniciado: string;
  datos: Record<string, unknown>;
  fotos: FotoTomada[];
  desviaciones: DesviacionNueva[];
  conteo?: { total: number; C: number; NC: number; NA: number };
  puntaje?: number | null;
  resumen: string;
}): Promise<string> {
  const uuid = crypto.randomUUID();
  const ahora = new Date();
  const todas = [...p.fotos, ...p.desviaciones.map((d) => d.foto)];
  const unicas = [...new Map(todas.map((f) => [f.id, f])).values()];
  const gps = unicas.find((f) => f.gps)?.gps ?? null;
  const payload = {
    uuid,
    area_id: p.area.id,
    modulo: p.modulo,
    iniciado_en: p.iniciado,
    terminado_en: ahora.toISOString(),
    gps,
    app_version: APP_VERSION,
    total_items: p.conteo?.total ?? 0,
    cumple: p.conteo?.C ?? 0,
    no_cumple: p.conteo?.NC ?? 0,
    no_aplica: p.conteo?.NA ?? 0,
    puntaje_quiz: p.puntaje ?? null,
    datos: { ...p.datos, fotos_meta: unicas.map((f) => ({ id: f.id, sha256: f.sha256, phash: f.phash, tomada_en: f.tomada_en, gps: f.gps })) },
    fotos: unicas.map((f) => ({ id: f.id })),
    desviaciones: p.desviaciones.map((d) => ({
      id: d.id,
      item_codigo: d.item_codigo,
      item_texto: d.item_texto,
      descripcion: d.descripcion,
      criticidad: d.criticidad,
      plazo: d.plazo,
      foto_id: d.foto.id,
      creado_en: ahora.toISOString(),
    })),
  };
  await db.transaction('rw', db.m_registros, db.blobs, db.m_desviaciones, async () => {
    await db.m_registros.put({
      uuid,
      estado: 'pendiente',
      creado_en: ahora.getTime(),
      trabajador_id: p.sesion.trabajador_id,
      area_id: p.area.id,
      modulo: p.modulo,
      semana: semanaDe(ahora),
      payload,
      resumen: p.resumen,
      intentos: 0,
      proximo_intento: 0,
    });
    for (const f of unicas) await db.blobs.put({ id: f.id, registro_uuid: uuid, blob: f.blob, creado_en: ahora.getTime() });
    for (const d of p.desviaciones)
      await db.m_desviaciones.put({
        id: d.id,
        registro_uuid: uuid,
        trabajador_id: p.sesion.trabajador_id,
        area_id: p.area.id,
        modulo: p.modulo,
        item_texto: d.item_texto,
        descripcion: d.descripcion,
        criticidad: d.criticidad,
        plazo: d.plazo,
        creado_en: ahora.toISOString(),
        estado: 'abierta',
        foto_id: d.foto.id,
      });
  });
  return uuid;
}

export function useReloj(cadaMs = 30_000) {
  const [ahora, setAhora] = useState(() => new Date());
  useEffect(() => {
    const t = setInterval(() => setAhora(new Date()), cadaMs);
    return () => clearInterval(t);
  }, [cadaMs]);
  return ahora;
}

export const nombreModulo = (m: Modulo) => MODULOS[m].nombre;

export function hora(iso: string) {
  return new Date(iso).toLocaleString('es-PE', { weekday: 'short', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
}
