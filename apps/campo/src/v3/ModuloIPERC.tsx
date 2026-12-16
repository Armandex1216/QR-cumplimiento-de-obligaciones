// IPERC continuo (trabajadores): foto del formato llenado a mano en campo + su registro digital con la misma
// estructura del formato COF-DGG05 (datos, peligros, evaluación A/M/B, controles, residual, secuencia y supervisor).
// La lectura automática de la foto se conectará después; por ahora se transcribe mirando la foto.
import { useRef, useState } from 'react';
import { claseRiesgo, ipercVacio, validarIperc, type FilaIperc, type IpercContinuo } from '@ds024/core';
import type { FotoTomada } from '../foto';
import { Aviso, Boton, Etiqueta, Pantalla, Tarjeta } from '../ui';
import { FotoCampo, guardarModulo } from './comunes';
import type { AreaV3, SesionV3 } from './datos';

const COLOR = { A: 'bg-mal text-white', M: 'bg-oro text-tinta', B: 'bg-ok text-white' } as const;

function Nivel({ valor, onCambio, etiqueta }: { valor: number | null; onCambio: (n: number | null) => void; etiqueta: string }) {
  const c = claseRiesgo(valor);
  return (
    <div>
      <Etiqueta>{etiqueta}</Etiqueta>
      <div className="flex items-center gap-2">
        <input
          inputMode="numeric"
          maxLength={2}
          value={valor ?? ''}
          onChange={(e) => {
            const n = parseInt(e.target.value.replace(/\D/g, ''), 10);
            onCambio(Number.isFinite(n) && n >= 1 && n <= 25 ? n : null);
          }}
          placeholder="1–25"
          className="!w-20 text-center text-xl font-bold"
        />
        {c && <span className={`rounded-lg px-3 py-2 text-lg font-extrabold ${COLOR[c]}`}>{c}</span>}
      </div>
    </div>
  );
}

export function ModuloIPERC({
  sesion,
  area,
  onGuardado,
  onVolver,
}: {
  sesion: SesionV3;
  area: AreaV3;
  onGuardado: (uuid: string, resumen: string) => void;
  onVolver: () => void;
}) {
  const iniciado = useRef(new Date().toISOString());
  const [foto, setFoto] = useState<FotoTomada | null>(null);
  const [f, setF] = useState<IpercContinuo>(() => ipercVacio(area.nombre, sesion.nombre));
  const [errores, setErrores] = useState<string[]>([]);
  const [guardando, setGuardando] = useState(false);

  const fila = (i: number, c: Partial<FilaIperc>) => setF((x) => ({ ...x, filas: x.filas.map((r, k) => (k === i ? { ...r, ...c } : r)) }));

  const guardar = async () => {
    const e = [...(foto ? [] : ['Toma la foto de tu IPERC llenado en campo']), ...validarIperc(f)];
    setErrores(e);
    if (e.length) return window.scrollTo({ top: 0, behavior: 'smooth' });
    setGuardando(true);
    try {
      const filas = f.filas.filter((r) => r.peligro.trim() || r.riesgo.trim() || r.controles.trim());
      const datos = { ...f, filas, trabajadores: f.trabajadores.filter((t) => t.trim()), foto_id: foto!.id, transcripcion: 'manual' };
      const altos = filas.filter((r) => claseRiesgo(r.residual ?? r.nivel) === 'A').length;
      const resumen = `${f.actividad} · ${filas.length} peligro(s)${altos ? ` · ${altos} con riesgo ALTO` : ''}`;
      const uuid = await guardarModulo({
        sesion,
        area,
        modulo: 'IPERC',
        iniciado: iniciado.current,
        datos,
        fotos: [foto!],
        desviaciones: [],
        conteo: { total: filas.length, C: filas.length, NC: 0, NA: 0 },
        resumen,
      });
      onGuardado(uuid, resumen);
    } catch (e) {
      setErrores([`No se pudo guardar: ${(e as Error).message}`]);
      setGuardando(false);
    }
  };

  return (
    <Pantalla titulo="IPERC continuo" sub={area.nombre} volver={onVolver}>
      {errores.length > 0 && (
        <Aviso tipo="error">
          {errores.map((x) => (
            <div key={x}>• {x}</div>
          ))}
        </Aviso>
      )}
      <Tarjeta>
        <p className="titulo-osw text-xl">1. Foto de tu IPERC</p>
        <p className="text-sm font-semibold text-mut">Toma la foto del formato completo, de frente y con buena luz, para que se lea bien la letra.</p>
        <FotoCampo foto={foto} onFoto={setFoto} texto="Fotografiar el IPERC llenado" falta={errores.length > 0 && !foto} />
        {foto && <img src={foto.url} alt="IPERC" className="mt-3 w-full rounded-xl border-2 border-linea" />}
      </Tarjeta>

      <Tarjeta className="mt-4">
        <p className="titulo-osw text-xl">2. Registro digital (formato COF-DGG05)</p>
        <p className="text-sm font-semibold text-mut">Transcribe lo que escribiste en el formato. Queda igual en Excel y PDF.</p>
        <div className="grid grid-cols-2 gap-x-3">
          <div>
            <Etiqueta>Fecha</Etiqueta>
            <input type="date" value={f.fecha} onChange={(e) => setF({ ...f, fecha: e.target.value })} />
          </div>
          <div>
            <Etiqueta>Hora</Etiqueta>
            <input type="time" value={f.hora} onChange={(e) => setF({ ...f, hora: e.target.value })} />
          </div>
        </div>
        <Etiqueta>Lugar de trabajo</Etiqueta>
        <input value={f.lugar} onChange={(e) => setF({ ...f, lugar: e.target.value })} />
        <Etiqueta>Actividad a realizar</Etiqueta>
        <input value={f.actividad} onChange={(e) => setF({ ...f, actividad: e.target.value })} placeholder='Ej.: reparación de tubería de 6"' />
        <Etiqueta>Apellidos y nombres de los trabajadores</Etiqueta>
        {f.trabajadores.map((t, i) => (
          <input
            key={i}
            className="mb-2"
            value={t}
            onChange={(e) => setF({ ...f, trabajadores: f.trabajadores.map((x, k) => (k === i ? e.target.value : x)) })}
            placeholder={`Trabajador ${i + 1}`}
          />
        ))}
        {f.trabajadores.length < 8 && (
          <button onClick={() => setF({ ...f, trabajadores: [...f.trabajadores, ''] })} className="font-bold text-oro3 underline">
            ＋ Agregar trabajador
          </button>
        )}
      </Tarjeta>

      <p className="titulo-osw mt-5 text-xl">Peligros, riesgos y controles</p>
      <p className="text-sm font-semibold text-mut">Nivel según la matriz IPERC: 1–8 Alto (A), 9–15 Medio (M), 16–25 Bajo (B).</p>
      {f.filas.map((r, i) => (
        <Tarjeta key={i} className="mt-3">
          <div className="flex items-center justify-between">
            <p className="font-extrabold">Fila {i + 1}</p>
            {f.filas.length > 1 && (
              <button onClick={() => setF({ ...f, filas: f.filas.filter((_, k) => k !== i) })} className="text-sm font-bold text-mal underline">
                Quitar
              </button>
            )}
          </div>
          <Etiqueta>Peligro</Etiqueta>
          <input value={r.peligro} onChange={(e) => fila(i, { peligro: e.target.value })} placeholder="Ej.: trabajo en caliente" />
          <Etiqueta>Riesgo</Etiqueta>
          <input value={r.riesgo} onChange={(e) => fila(i, { riesgo: e.target.value })} placeholder="Ej.: quemaduras" />
          <div className="grid grid-cols-2 gap-x-3">
            <Nivel etiqueta="Evaluación del riesgo" valor={r.nivel} onCambio={(n) => fila(i, { nivel: n })} />
            <Nivel etiqueta="Riesgo residual" valor={r.residual} onCambio={(n) => fila(i, { residual: n })} />
          </div>
          <Etiqueta>Medidas de control a implementar</Etiqueta>
          <textarea rows={2} value={r.controles} onChange={(e) => fila(i, { controles: e.target.value })} placeholder="Ej.: estar autorizado, EPP específico, comunicación y coordinación" />
        </Tarjeta>
      ))}
      {f.filas.length < 12 && (
        <Boton
          variante="secundario"
          className="mt-3"
          onClick={() => setF({ ...f, filas: [...f.filas, { peligro: '', riesgo: '', nivel: null, controles: '', residual: null }] })}
        >
          ＋ Agregar fila
        </Boton>
      )}

      <Tarjeta className="mt-5">
        <p className="font-extrabold">Secuencia para controlar el peligro</p>
        {f.secuencia.map((s, i) => (
          <div key={i} className="mt-2 flex items-center gap-2">
            <span className="w-6 font-bold">{i + 1}.</span>
            <input value={s} onChange={(e) => setF({ ...f, secuencia: f.secuencia.map((x, k) => (k === i ? e.target.value : x)) })} />
          </div>
        ))}
      </Tarjeta>

      <Tarjeta className="mt-4">
        <p className="font-extrabold">Datos del supervisor</p>
        <div className="grid grid-cols-[6rem_1fr] gap-x-3">
          <div>
            <Etiqueta>Hora</Etiqueta>
            <input type="time" value={f.supervisor.hora} onChange={(e) => setF({ ...f, supervisor: { ...f.supervisor, hora: e.target.value } })} />
          </div>
          <div>
            <Etiqueta>Nombre del supervisor</Etiqueta>
            <input value={f.supervisor.nombre} onChange={(e) => setF({ ...f, supervisor: { ...f.supervisor, nombre: e.target.value } })} />
          </div>
        </div>
        <Etiqueta>Medida correctiva</Etiqueta>
        <input value={f.supervisor.medida} onChange={(e) => setF({ ...f, supervisor: { ...f.supervisor, medida: e.target.value } })} />
      </Tarjeta>

      <Boton className="mt-5" onClick={guardar} disabled={guardando}>
        {guardando ? 'Guardando…' : 'Guardar IPERC'}
      </Boton>
    </Pantalla>
  );
}
