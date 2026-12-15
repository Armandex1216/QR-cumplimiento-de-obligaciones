// "Reportar ahora": reporte de acto o condición subestándar (T4), disponible siempre.
import { useState } from 'react';
import { fechaLima } from '@ds024/core';
import { APP_VERSION } from '../config';
import { db } from '../db';
import type { FotoTomada } from '../foto';
import { Camara } from '../componentes/Camara';
import { Aviso, Boton, Etiqueta, Pantalla } from '../ui';
import type { ContextoLlenado } from './Checklist';

const TIPOS = [
  { id: 'acto', etiqueta: 'Acto subestándar' },
  { id: 'condicion', etiqueta: 'Condición subestándar' },
  { id: 'incidente', etiqueta: 'Incidente' },
] as const;

export function Reporte({ ctx, onGuardado, onVolver }: { ctx: ContextoLlenado; onGuardado: () => void; onVolver: () => void }) {
  const [tipo, setTipo] = useState<(typeof TIPOS)[number]['id'] | ''>('');
  const [descripcion, setDescripcion] = useState('');
  const [foto, setFoto] = useState<FotoTomada | null>(null);
  const [camara, setCamara] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const inicio = useState(() => new Date().toISOString())[0];

  const guardar = async () => {
    if (!tipo || !descripcion.trim() || !foto) {
      setError('Completa el tipo, la descripción y la foto.');
      return;
    }
    const uuid = crypto.randomUUID();
    const hoy = fechaLima();
    const ahora = Date.now();
    await db.transaction('rw', db.registros, db.blobs, async () => {
      await db.registros.add({
        uuid,
        estado: 'pendiente',
        creado_en: ahora,
        trabajador_id: ctx.sesion.trabajador_id,
        area_id: ctx.area.id,
        fecha_local: hoy,
        resumen: `Reporte: ${TIPOS.find((t) => t.id === tipo)!.etiqueta} · ${ctx.area.nombre}`,
        payload: {
          uuid,
          area_id: ctx.area.id,
          zona_id: ctx.zona?.id ?? null,
          rol: ctx.rol,
          modo: 'normal',
          trabajador_id: ctx.sesion.trabajador_id,
          actividades_dia: [],
          matriz_version: ctx.paquete.matriz_version,
          padron_version: ctx.paquete.padron_version,
          inicio_llenado: inicio,
          fin_llenado: new Date().toISOString(),
          fecha_local: hoy,
          app_version: APP_VERSION,
          tiene_firma: false,
          respuestas: [],
          periodicos: [],
          evidencias: [{ id: foto.id, item_codigo: null, sha256: foto.sha256, phash: foto.phash, tomada_en: foto.tomada_en, gps: foto.gps }],
          reportes: [{ id: crypto.randomUUID(), tipo, descripcion: descripcion.trim(), evidencia_id: foto.id }],
        },
        intentos: 0,
        proximo_intento: 0,
      });
      await db.blobs.put({ id: foto.id, registro_uuid: uuid, blob: foto.blob, creado_en: ahora });
    });
    onGuardado();
  };

  return (
    <Pantalla titulo="Reportar ahora" volver={onVolver}>
      <p className="font-semibold">
        Ubicación: {ctx.area.nombre}
        {ctx.zona ? ` · ${ctx.zona.nombre}` : ''} (del QR)
      </p>
      <p className="text-sm font-semibold text-neutral-700">Art. 44.e · DS 024-2016-EM</p>
      <Etiqueta>Tipo</Etiqueta>
      <div className="grid gap-2">
        {TIPOS.map((t) => (
          <button
            key={t.id}
            onClick={() => setTipo(t.id)}
            className={`min-h-14 rounded-xl border-[3px] border-neutral-900 text-lg font-bold ${tipo === t.id ? 'bg-neutral-900 text-white' : 'bg-white'}`}
          >
            {t.etiqueta}
          </button>
        ))}
      </div>
      <Etiqueta>Descripción corta</Etiqueta>
      <textarea rows={3} maxLength={280} value={descripcion} onChange={(e) => setDescripcion(e.target.value)} />
      <div className="mt-3">
        {foto && <img src={foto.url} alt="Evidencia" className="mb-2 h-40 rounded-lg border-2 border-neutral-900 object-cover" />}
        <Boton variante="secundario" onClick={() => setCamara(true)}>
          📷 {foto ? 'Cambiar foto' : 'Tomar foto (obligatoria)'}
        </Boton>
      </div>
      {error && <Aviso tipo="error">{error}</Aviso>}
      <Boton variante="exito" className="mt-4" onClick={guardar}>
        Guardar reporte
      </Boton>
      {camara && (
        <Camara
          conGps={ctx.area.gps_requerido}
          onCerrar={() => setCamara(false)}
          onFoto={(f) => {
            setFoto(f);
            setCamara(false);
          }}
        />
      )}
    </Pantalla>
  );
}
