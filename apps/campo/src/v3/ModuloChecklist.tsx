// Checklist de un módulo (Orden y limpieza, Inspección de área, EPP o VEO) con Cumple / No cumple / N/A.
// "No cumple" exige descripción de la desviación, foto y plazo de levantamiento: sin eso no se puede guardar.
// El VEO suma, si se elige un procedimiento: foto del documento, verificación de sus pasos y 5 preguntas.
import { useMemo, useRef, useState } from 'react';
import { componerItems, elegirPreguntas, MODULOS, type Criticidad, type ItemModulo, type Valor } from '@ds024/core';
import type { FotoTomada } from '../foto';
import { Aviso, Boton, Etiqueta, Pantalla, Progreso, Tarjeta } from '../ui';
import { BotonesCNA, FotoCampo, guardarModulo, PlazoLevantamiento, type DesviacionNueva } from './comunes';
import { categoriaDe, type AreaV3, type PaqueteV3, type Procedimiento, type SesionV3 } from './datos';

interface Respuesta {
  valor: Valor | null;
  descripcion: string;
  foto: FotoTomada | null;
  plazo: string | null;
}
const vacia = (): Respuesta => ({ valor: null, descripcion: '', foto: null, plazo: null });

interface Fila {
  codigo: string;
  texto: string;
  criticidad: Criticidad;
  referencia: string | null;
}

function faltantes(r: Respuesta): string[] {
  if (!r.valor) return ['respuesta'];
  if (r.valor !== 'NC') return [];
  const f: string[] = [];
  if (r.descripcion.trim().length < 5) f.push('descripción');
  if (!r.foto) f.push('foto');
  if (!r.plazo) f.push('plazo');
  return f;
}

function ItemCNA({
  n,
  fila,
  r,
  onCambio,
  marcar,
  onSiguiente,
}: {
  n: number;
  fila: Fila;
  r: Respuesta;
  onCambio: (r: Respuesta) => void;
  marcar: boolean;
  onSiguiente: () => void;
}) {
  const falta = marcar ? faltantes(r) : [];
  const [abierto, setAbierto] = useState(true);
  const plegado = !abierto && (r.valor === 'C' || r.valor === 'NA');
  const chip =
    fila.criticidad === 'alta'
      ? 'bg-mal-suave text-mal'
      : fila.criticidad === 'media'
        ? 'bg-oro-suave text-oro3'
        : 'bg-arena text-mut';
  if (plegado)
    return (
      <button id={`it-${fila.codigo}`} onClick={() => setAbierto(true)} className="mt-2 flex w-full items-center gap-3 rounded-2xl border border-linea/70 bg-papel px-3 py-2.5 text-left active:bg-arena">
        <span className={`grid h-9 w-9 shrink-0 place-items-center rounded-full text-lg font-black text-white ${r.valor === 'C' ? 'bg-ok' : 'bg-tinta'}`}>
          {r.valor === 'C' ? '✓' : '—'}
        </span>
        <span className="line-clamp-2 flex-1 text-[15px] font-semibold leading-snug text-mut">
          {n}. {fila.texto}
        </span>
        <span className="text-xs font-bold text-oro3">Cambiar</span>
      </button>
    );
  return (
    <div
      id={`it-${fila.codigo}`}
      className={`anim-entrar mt-3 rounded-3xl border bg-papel p-4 shadow-[0_12px_30px_-18px_rgba(26,25,23,.45)] ${falta.length ? 'border-2 border-mal' : r.valor === 'NC' ? 'border-2 border-mal/50' : 'border-linea/70'}`}
    >
      <div className="flex items-start gap-3">
        <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-tinta text-sm font-black text-oro2">{n}</span>
        <p className="pt-0.5 text-lg font-bold leading-snug">{fila.texto}</p>
      </div>
      <p className="ml-11 mt-1.5 flex flex-wrap gap-1.5 text-xs font-bold">
        <span className={`rounded-full px-2 py-0.5 ${chip}`}>{fila.criticidad === 'alta' ? 'Crítico' : fila.criticidad === 'media' ? 'Importante' : 'Menor'}</span>
        {fila.referencia && <span className="rounded-full bg-arena px-2 py-0.5 text-mut">{fila.referencia} DS 024</span>}
      </p>
      <BotonesCNA
        valor={r.valor}
        onCambio={(v) => {
          onCambio({ ...r, valor: v });
          if (v !== 'NC') {
            setAbierto(false);
            onSiguiente();
          }
        }}
      />
      {r.valor === 'NC' && (
        <div className="anim-entrar mt-3 rounded-2xl bg-mal-suave p-3">
          <p className="text-sm font-extrabold text-mal">Registra la desviación (obligatorio)</p>
          <Etiqueta>1 · ¿Qué encontraste?</Etiqueta>
          <textarea
            rows={3}
            value={r.descripcion}
            onChange={(e) => onCambio({ ...r, descripcion: e.target.value })}
            placeholder="Ej.: pasadizo hacia el tablero obstruido con cajas de repuestos"
            className={falta.includes('descripción') ? 'border-mal' : ''}
          />
          <Etiqueta>2 · Foto</Etiqueta>
          <FotoCampo foto={r.foto} onFoto={(f) => onCambio({ ...r, foto: f })} falta={falta.includes('foto')} />
          <PlazoLevantamiento criticidad={fila.criticidad} valor={r.plazo} onCambio={(p) => onCambio({ ...r, plazo: p })} falta={falta.includes('plazo')} />
          {r.descripcion.trim().length >= 5 && r.foto && r.plazo && (
            <button onClick={onSiguiente} className="mt-3 w-full rounded-xl bg-white px-3 py-2.5 font-extrabold text-mal">
              Listo, siguiente ↓
            </button>
          )}
        </div>
      )}
      {falta.length > 0 && <p className="mt-2 text-sm font-extrabold text-mal">Falta: {falta.join(', ')}</p>}
    </div>
  );
}

export function ModuloChecklist({
  sesion,
  paquete,
  area,
  modulo,
  onGuardado,
  onVolver,
}: {
  sesion: SesionV3;
  paquete: PaqueteV3;
  area: AreaV3;
  modulo: 'OL' | 'INSP' | 'EPP' | 'VEO';
  onGuardado: (uuid: string, resumen: string) => void;
  onVolver: () => void;
}) {
  const iniciado = useRef(new Date().toISOString());
  const cat = categoriaDe(sesion, paquete);
  const items: ItemModulo[] = useMemo(() => componerItems(paquete.items, modulo, area, cat), [paquete.items, modulo, area, cat]);
  const [resp, setResp] = useState<Record<string, Respuesta>>(() => Object.fromEntries(items.map((i) => [i.codigo, vacia()])));
  const [marcar, setMarcar] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [guardando, setGuardando] = useState(false);
  const [obs, setObs] = useState('');

  // ── Solo VEO ──
  const esVeo = modulo === 'VEO';
  const [tarea, setTarea] = useState('');
  const [observado, setObservado] = useState(cat === 'trabajador' ? sesion.nombre : '');
  const procs = useMemo(
    () => paquete.procedimientos.filter((p) => !p.areas.length || p.areas.includes(area.codigo)),
    [paquete.procedimientos, area.codigo],
  );
  const [proc, setProc] = useState<Procedimiento | null>(null);
  const [otroProc, setOtroProc] = useState('');
  const [fotoProc, setFotoProc] = useState<FotoTomada | null>(null);
  const [pasos, setPasos] = useState<Record<string, Respuesta>>({});
  const preguntas = useMemo(() => (proc ? elegirPreguntas(proc.preguntas, 5) : []), [proc]);
  const [elegidas, setElegidas] = useState<(number | null)[]>([]);

  const filasPasos: Fila[] = (proc?.pasos ?? []).slice(0, 10).map((t, i) => ({
    codigo: `${proc!.codigo}#${i + 1}`,
    texto: `Paso ${i + 1}: ${t}`,
    criticidad: 'alta',
    referencia: null,
  }));

  const elegirProc = (codigo: string) => {
    const p = procs.find((x) => x.codigo === codigo) ?? null;
    setProc(p);
    setPasos(Object.fromEntries((p?.pasos ?? []).slice(0, 10).map((_, i) => [`${p!.codigo}#${i + 1}`, vacia()])));
    setElegidas([]);
  };

  const todas = { ...resp, ...pasos };
  const orden = [...items.map((i) => i.codigo), ...filasPasos.map((f) => f.codigo)];
  /** Lleva la vista a la siguiente pregunta sin responder */
  const siguiente = (desde: string) => {
    setTimeout(() => {
      const i = orden.indexOf(desde);
      const prox = orden.slice(i + 1).find((c) => !document.getElementById(`it-${c}`)?.querySelector('.bg-ok, .bg-tinta.text-white, .bg-mal.text-white'));
      const el = prox ? document.getElementById(`it-${prox}`) : document.getElementById('fin-checklist');
      el?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }, 120);
  };
  const respondidas = Object.values(todas).filter((r) => !faltantes(r).length).length;
  const total = items.length + filasPasos.length;

  const guardar = async () => {
    setMarcar(true);
    setError(null);
    const problemas: string[] = [];
    if (esVeo && !tarea.trim()) problemas.push('Escribe la tarea que observas');
    if (esVeo && cat !== 'trabajador' && !observado.trim()) problemas.push('Escribe a quién observas');
    if (esVeo && proc && !fotoProc) problemas.push('Toma la foto del procedimiento');
    if (esVeo && proc && preguntas.some((_, i) => elegidas[i] == null)) problemas.push('Responde las 5 preguntas del procedimiento');
    const incompletos = [...items.map((i) => i.codigo), ...filasPasos.map((f) => f.codigo)].filter((c) => faltantes(todas[c]).length);
    if (incompletos.length) problemas.push(`${incompletos.length} ítem(s) sin completar`);
    if (problemas.length) {
      setError(problemas.join(' · '));
      document.querySelector('main .border-mal')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      return;
    }
    setGuardando(true);
    try {
      const filas: Fila[] = [...items, ...filasPasos];
      const desviaciones: DesviacionNueva[] = filas
        .filter((f) => todas[f.codigo].valor === 'NC')
        .map((f) => ({
          id: crypto.randomUUID(),
          item_codigo: f.codigo,
          item_texto: f.texto,
          descripcion: todas[f.codigo].descripcion.trim(),
          criticidad: f.criticidad,
          plazo: todas[f.codigo].plazo!,
          foto: todas[f.codigo].foto!,
        }));
      const aciertos = preguntas.filter((q, i) => elegidas[i] === q.correcta).length;
      const puntaje = proc && preguntas.length ? Math.round((aciertos / preguntas.length) * 100) : null;
      // Conocimiento insuficiente del procedimiento: queda como desviación para reforzarlo
      if (proc && puntaje != null && puntaje < 60 && fotoProc) {
        const plazo = new Date(Date.now() + 48 * 3_600_000).toISOString();
        desviaciones.push({
          id: crypto.randomUUID(),
          item_codigo: `${proc.codigo}#quiz`,
          item_texto: `Conocimiento del procedimiento ${proc.codigo}`,
          descripcion: `${observado || sesion.nombre} respondió ${aciertos} de ${preguntas.length}: reforzar el procedimiento “${proc.nombre}”.`,
          criticidad: 'media',
          plazo,
          foto: fotoProc,
        });
      }
      const cuenta = (v: Valor) => Object.values(todas).filter((r) => r.valor === v).length;
      const conteo = { total, C: cuenta('C'), NC: cuenta('NC'), NA: cuenta('NA') };
      const datos: Record<string, unknown> = {
        respuestas: filas.map((f) => ({ codigo: f.codigo, texto: f.texto, valor: todas[f.codigo].valor, criticidad: f.criticidad })),
        observaciones: obs.trim() || null,
      };
      if (esVeo)
        Object.assign(datos, {
          tarea: tarea.trim(),
          observado: observado.trim() || sesion.nombre,
          procedimiento: proc ? { codigo: proc.codigo, nombre: proc.nombre, version: proc.version, foto_id: fotoProc?.id } : otroProc.trim() || null,
          cuestionario: proc
            ? preguntas.map((q, i) => ({ p: q.p, opciones: q.opciones, correcta: q.correcta, elegida: elegidas[i] }))
            : null,
        });
      const resumen = `${conteo.C} cumple · ${conteo.NC} no cumple · ${conteo.NA} N/A${puntaje != null ? ` · cuestionario ${puntaje}%` : ''}`;
      const uuid = await guardarModulo({
        sesion,
        area,
        modulo,
        iniciado: iniciado.current,
        datos,
        fotos: fotoProc ? [fotoProc] : [],
        desviaciones,
        conteo,
        puntaje,
        resumen,
      });
      onGuardado(uuid, resumen);
    } catch (e) {
      setError(`No se pudo guardar: ${(e as Error).message}`);
      setGuardando(false);
    }
  };

  return (
    <Pantalla
      titulo={MODULOS[modulo].nombre}
      sub={area.nombre}
      volver={onVolver}
      pie={
        <>
          <div className="mb-2 flex items-center gap-3">
            <Progreso valor={respondidas} total={total} className="flex-1" />
            <span className="text-sm font-extrabold">
              {respondidas}/{total}
            </span>
          </div>
          <Boton onClick={guardar} disabled={guardando || total === 0} variante={respondidas === total ? 'exito' : 'primario'}>
            {guardando ? 'Guardando…' : respondidas === total ? '✓ Guardar y enviar' : `Guardar (faltan ${total - respondidas})`}
          </Boton>
        </>
      }
    >
      <p className="text-sm font-semibold text-mut">
        🕒 Empezaste a las {new Date(iniciado.current).toLocaleTimeString('es-PE', { hour: '2-digit', minute: '2-digit' })} · Marca cada punto que ves en el área.
      </p>

      {esVeo && (
        <Tarjeta className="mt-3">
          <Etiqueta>Tarea o labor observada</Etiqueta>
          <input value={tarea} onChange={(e) => setTarea(e.target.value)} placeholder="Ej.: despacho de combustible a scoop" className={marcar && !tarea.trim() ? 'border-mal' : ''} />
          {cat !== 'trabajador' && (
            <>
              <Etiqueta>Trabajador observado</Etiqueta>
              <input value={observado} onChange={(e) => setObservado(e.target.value)} placeholder="Nombre de quien ejecuta la tarea" className={marcar && !observado.trim() ? 'border-mal' : ''} />
            </>
          )}
        </Tarjeta>
      )}

      {items.length === 0 && <Aviso>Esta área aún no tiene ítems para este módulo.</Aviso>}
      {items.map((it, i) => (
        <ItemCNA key={it.codigo} n={i + 1} fila={it} r={resp[it.codigo]} marcar={marcar} onSiguiente={() => siguiente(it.codigo)} onCambio={(r) => setResp((x) => ({ ...x, [it.codigo]: r }))} />
      ))}

      {esVeo && (
        <Tarjeta className="mt-5 border-2 border-oro">
          <p className="titulo-osw text-xl">Procedimiento de la tarea</p>
          <p className="text-sm font-semibold text-mut">Verifica sus pasos y evalúa con 5 preguntas si se conoce el procedimiento.</p>
          <Etiqueta>Procedimiento (PETS)</Etiqueta>
          <select value={proc?.codigo ?? ''} onChange={(e) => elegirProc(e.target.value)}>
            <option value="">Ninguno de la lista / otro estándar</option>
            {procs.map((p) => (
              <option key={p.codigo} value={p.codigo}>
                {p.codigo} · {p.nombre}
              </option>
            ))}
          </select>
          {!proc && (
            <>
              <Etiqueta>Código o nombre del estándar (opcional)</Etiqueta>
              <input value={otroProc} onChange={(e) => setOtroProc(e.target.value)} placeholder="Ej.: PETS-MIN-012 Desatado de rocas" />
            </>
          )}
          {proc && (
            <>
              <Etiqueta>Foto del procedimiento en el frente</Etiqueta>
              <FotoCampo foto={fotoProc} onFoto={setFotoProc} texto="Tomar foto del procedimiento" falta={marcar && !fotoProc} />
            </>
          )}
        </Tarjeta>
      )}
      {filasPasos.map((f, i) => (
        <ItemCNA key={f.codigo} n={items.length + i + 1} fila={f} r={pasos[f.codigo]} marcar={marcar} onSiguiente={() => siguiente(f.codigo)} onCambio={(r) => setPasos((x) => ({ ...x, [f.codigo]: r }))} />
      ))}
      {proc && preguntas.length > 0 && (
        <Tarjeta className="mt-5">
          <p className="titulo-osw text-xl">Cuestionario · {observado || 'trabajador'}</p>
          <p className="text-sm font-semibold text-mut">Lee cada pregunta al trabajador y marca su respuesta.</p>
          {preguntas.map((q, i) => (
            <div key={q.p} className={`mt-4 ${marcar && elegidas[i] == null ? 'rounded-xl border-2 border-mal p-2' : ''}`}>
              <p className="font-bold">
                {i + 1}. {q.p}
              </p>
              <div className="mt-2 grid gap-2">
                {q.opciones.map((o, k) => (
                  <button
                    key={o}
                    onClick={() => setElegidas((x) => Object.assign([...x], { [i]: k }))}
                    className={`rounded-xl border-2 px-3 py-2 text-left font-semibold ${elegidas[i] === k ? 'border-tinta bg-tinta text-white' : 'border-linea bg-papel'}`}
                  >
                    {String.fromCharCode(97 + k)}) {o}
                  </button>
                ))}
              </div>
            </div>
          ))}
        </Tarjeta>
      )}

      <div id="fin-checklist" />
      <Etiqueta>Observaciones (opcional)</Etiqueta>
      <textarea rows={2} value={obs} onChange={(e) => setObs(e.target.value)} placeholder="Algo más que quieras anotar" />
      {error && <Aviso tipo="error">{error}</Aviso>}
    </Pantalla>
  );
}
