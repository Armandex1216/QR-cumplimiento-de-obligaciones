import { useMemo, useRef, useState } from 'react';
import {
  armarChecklist,
  fechaLima,
  frecuenciaEfectiva,
  MOTIVO_AUTORIZACION,
  periodoDe,
  validarAutorizacion,
  validarRespuesta,
  verificarPin,
  type Actividad,
  type Area,
  type Item,
  type RolApp,
  type ValorRespuesta,
  type Zona,
} from '@ds024/core';
import { APP_VERSION } from '../config';
import { db, type Paquete, type RegistroLocal, type Sesion } from '../db';
import { obtenerGps, type FotoTomada } from '../foto';
import { Camara } from '../componentes/Camara';
import { Firma } from '../componentes/Firma';
import { Aviso, Boton, Etiqueta, Pantalla } from '../ui';

interface EstadoItem {
  valor: ValorRespuesta | null;
  comentario: string;
  accion_inmediata: string;
  dato: string;
  fotos: FotoTomada[];
  auto: boolean;
}

interface Charla {
  tema: string;
  asistentes: string[];
}

interface Iperc {
  tarea: string;
  peligros: string[];
  riesgo: 'bajo' | 'medio' | 'alto' | '';
  controles: string;
  supervisor_id: string | null;
  firma: Blob | null;
}

const vacio = (): EstadoItem => ({ valor: null, comentario: '', accion_inmediata: '', dato: '', fotos: [], auto: false });

export type TipoEspecial = 'charla' | 'iperc' | 'autorizacion' | null;

export function tipoEspecial(it: Item): TipoEspecial {
  if (it.obligacion_codigo === 'S4' && it.evidencia_tipo === 'Formulario') return 'charla';
  if (it.obligacion_codigo === 'T6' && it.evidencia_tipo === 'Formulario') return 'iperc';
  if (it.obligacion_codigo === 'T3' && it.evidencia_tipo === 'Dato') return 'autorizacion';
  return null;
}

export interface ContextoLlenado {
  paquete: Paquete;
  sesion: Sesion;
  area: Area;
  zona: Zona | null;
  rol: RolApp;
  actividades: Actividad[];
}

/** Ítems diarios y periódicos ya hechos según los registros guardados en este celular */
async function hechosLocales(trabajadorId: string, areaId: string, hoy: string) {
  const regs = await db.registros.where('area_id').equals(areaId).toArray();
  const diarios = new Set<string>();
  const periodicos = new Set<string>();
  for (const r of regs) {
    for (const p of r.payload.periodicos ?? []) periodicos.add(`${p.item_codigo}|${p.periodo}`);
    if (r.trabajador_id === trabajadorId && r.fecha_local === hoy) r.payload.respuestas.forEach((x) => diarios.add(x.item_codigo));
  }
  return { diarios, periodicos };
}

export async function prepararChecklist(ctx: ContextoLlenado) {
  const hoy = fechaLima();
  const { diarios, periodicos } = await hechosLocales(ctx.sesion.trabajador_id, ctx.area.id, hoy);
  for (const p of ctx.paquete.periodicos) if (p.area_id === ctx.area.id) periodicos.add(`${p.item_codigo}|${p.periodo}`);
  return armarChecklist({
    items: ctx.paquete.items,
    area: ctx.area,
    zona: ctx.zona,
    rol: ctx.rol === 'auditor' ? 'supervisor' : ctx.rol,
    actividades: ctx.actividades,
    hoy,
    diariosHechosHoy: diarios,
    periodicosCubiertos: periodicos,
    capacitacionHoy: ctx.paquete.capacitaciones.some((c) => c.area_id === ctx.area.id && c.fecha === hoy),
  });
}

export function Checklist({
  ctx,
  grupos,
  onGuardado,
  onVolver,
}: {
  ctx: ContextoLlenado;
  grupos: ReturnType<typeof armarChecklist>;
  onGuardado: (uuid: string) => void;
  onVolver: () => void;
}) {
  const inicio = useRef(new Date().toISOString());
  const items = useMemo(() => grupos.flatMap((g) => g.items), [grupos]);
  const [estado, setEstado] = useState<Record<string, EstadoItem>>(() => Object.fromEntries(items.map((i) => [i.codigo, vacio()])));
  const [charla, setCharla] = useState<Charla>({ tema: '', asistentes: [] });
  const [iperc, setIperc] = useState<Iperc>({ tarea: '', peligros: [], riesgo: '', controles: '', supervisor_id: null, firma: null });
  const [camaraPara, setCamaraPara] = useState<string | null>(null);
  const [firma, setFirma] = useState<Blob | null>(null);
  const [intentoGuardar, setIntentoGuardar] = useState(false);
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const hoy = fechaLima();
  const p = ctx.paquete;
  const companeros = p.trabajadores.filter((t) => t.area_id === ctx.area.id && t.id !== ctx.sesion.trabajador_id);
  const nombreOblig = (c: string) => p.obligaciones.find((o) => o.codigo === c);

  const actualizar = (codigo: string, cambio: Partial<EstadoItem>) =>
    setEstado((s) => ({ ...s, [codigo]: { ...s[codigo], ...cambio } }));

  const formularioCompleto = (it: Item): boolean | undefined => {
    const t = tipoEspecial(it);
    if (t === 'charla') return charla.tema.trim() !== '' && charla.asistentes.length > 0;
    if (t === 'iperc')
      return (
        iperc.tarea.trim() !== '' &&
        iperc.peligros.length > 0 &&
        iperc.riesgo !== '' &&
        iperc.controles.trim() !== '' &&
        (iperc.riesgo !== 'alto' || (!!iperc.supervisor_id && !!iperc.firma))
      );
    return undefined;
  };

  const errores = (it: Item) => {
    const e = estado[it.codigo];
    return validarRespuesta(it, { ...e, fotos: e.fotos.length, formularioCompleto: formularioCompleto(it) });
  };

  const completos = items.filter((it) => errores(it).length === 0).length;
  const todoValido = completos === items.length && !!firma;

  const validarT3 = (it: Item, numero: string) => {
    if (!numero.trim()) return;
    const r = validarAutorizacion(numero, ctx.sesion.trabajador_id, p.autorizaciones, hoy);
    if (r.ok) actualizar(it.codigo, { valor: 'cumple', auto: false, comentario: '' });
    else
      actualizar(it.codigo, {
        valor: 'no_cumple',
        auto: true,
        comentario: `${MOTIVO_AUTORIZACION[r.motivo]} (N.º ${numero.trim().toUpperCase()})`,
      });
  };

  const guardar = async () => {
    setIntentoGuardar(true);
    setError(null);
    if (!todoValido) {
      setError(!firma ? 'Falta tu firma.' : 'Hay ítems incompletos (marcados en rojo).');
      return;
    }
    setGuardando(true);
    try {
      const uuid = crypto.randomUUID();
      const fin = new Date().toISOString();
      const gps = ctx.area.gps_requerido ? await obtenerGps() : null;
      const todasFotos = items.flatMap((it) => estado[it.codigo].fotos.map((f) => ({ f, item: it.codigo })));
      const periodicos = items
        .map((it) => ({ it, f: frecuenciaEfectiva(it, ctx.area) }))
        .filter((x): x is { it: Item; f: 'Semanal' | 'Mensual' } => x.f === 'Semanal' || x.f === 'Mensual')
        .map(({ it, f }) => ({ item_codigo: it.codigo, periodo: periodoDe(f, hoy) }));
      const tieneCharla = items.some((it) => tipoEspecial(it) === 'charla');
      const tieneIperc = items.some((it) => tipoEspecial(it) === 'iperc');

      const payload: RegistroLocal['payload'] = {
        uuid,
        area_id: ctx.area.id,
        zona_id: ctx.zona?.id ?? null,
        rol: ctx.rol,
        modo: 'normal',
        trabajador_id: ctx.sesion.trabajador_id,
        actividades_dia: ctx.actividades,
        matriz_version: p.matriz_version,
        padron_version: p.padron_version,
        inicio_llenado: inicio.current,
        fin_llenado: fin,
        fecha_local: hoy,
        gps,
        app_version: APP_VERSION,
        tiene_firma: true,
        respuestas: items.map((it) => {
          const e = estado[it.codigo];
          return {
            item_codigo: it.codigo,
            obligacion_codigo: it.obligacion_codigo,
            articulo: it.articulo,
            valor: e.valor!,
            comentario: e.comentario,
            dato: e.dato,
            accion_inmediata: e.accion_inmediata,
            auto: e.auto,
          };
        }),
        evidencias: todasFotos.map(({ f, item }) => ({
          id: f.id,
          item_codigo: item,
          sha256: f.sha256,
          phash: f.phash,
          tomada_en: f.tomada_en,
          gps: f.gps,
        })),
        periodicos,
        charla: tieneCharla ? charla : null,
        iperc: tieneIperc
          ? {
              tarea: iperc.tarea,
              peligros: iperc.peligros,
              riesgo: iperc.riesgo,
              controles: iperc.controles,
              supervisor_firmante_id: iperc.riesgo === 'alto' ? iperc.supervisor_id : null,
              tiene_firma_supervisor: iperc.riesgo === 'alto' && !!iperc.firma,
            }
          : null,
        reportes: [],
      };

      const ahora = Date.now();
      await db.transaction('rw', db.registros, db.blobs, async () => {
        await db.registros.add({
          uuid,
          estado: 'pendiente',
          creado_en: ahora,
          trabajador_id: ctx.sesion.trabajador_id,
          area_id: ctx.area.id,
          fecha_local: hoy,
          resumen: `${ctx.area.nombre}${ctx.zona ? ` · ${ctx.zona.nombre}` : ''} · ${items.length} ítems`,
          payload,
          intentos: 0,
          proximo_intento: 0,
        });
        for (const { f } of todasFotos) await db.blobs.put({ id: f.id, registro_uuid: uuid, blob: f.blob, creado_en: ahora });
        await db.blobs.put({ id: `${uuid}.firma`, registro_uuid: uuid, blob: firma!, creado_en: ahora });
        if (iperc.riesgo === 'alto' && iperc.firma)
          await db.blobs.put({ id: `${uuid}.firma_supervisor`, registro_uuid: uuid, blob: iperc.firma, creado_en: ahora });
      });
      onGuardado(uuid);
    } catch (e) {
      setError(`No se pudo guardar: ${(e as Error).message}`);
    } finally {
      setGuardando(false);
    }
  };

  const itemCamara = items.find((i) => i.codigo === camaraPara);

  return (
    <Pantalla titulo={`${ctx.area.nombre}${ctx.zona ? ` · ${ctx.zona.nombre}` : ''}`} volver={onVolver}>
      <div className="sticky top-[76px] z-30 -mx-4 mb-3 border-b-2 border-neutral-900 bg-white px-4 py-2">
        <div className="flex justify-between text-base font-bold">
          <span>
            {completos} de {items.length} ítems
          </span>
          <span>{ctx.rol === 'supervisor' ? 'Supervisor' : 'Colaborador'}</span>
        </div>
        <div className="mt-1 h-3 overflow-hidden rounded-full bg-neutral-200">
          <div className="h-full bg-[#0a7a2f] transition-all" style={{ width: `${items.length ? (completos / items.length) * 100 : 0}%` }} />
        </div>
      </div>

      {items.length === 0 && <Aviso tipo="ok">Hoy no tienes ítems pendientes en esta área.</Aviso>}

      {grupos.map((g) => {
        const ob = nombreOblig(g.obligacion);
        return (
          <section key={g.obligacion} className="mb-5">
            <h2 className="mb-2 rounded-lg bg-[#0b3d91] px-3 py-2 text-lg font-extrabold text-white">
              {g.obligacion} · {ob?.nombre ?? ''}
            </h2>
            {g.items.map((it) => {
              const e = estado[it.codigo];
              const errs = errores(it);
              const especial = tipoEspecial(it);
              const marcarRojo = intentoGuardar && errs.length > 0;
              return (
                <article key={it.codigo} className={`mb-3 rounded-xl border-[3px] p-3 ${marcarRojo ? 'border-[#b00020]' : 'border-neutral-900'}`}>
                  <p className="text-lg font-bold leading-snug">{it.texto}</p>
                  <p className="mt-1 text-sm font-semibold text-neutral-700">
                    Art. {it.articulo} · DS 024-2016-EM · {it.codigo}
                    {it.evidencia_tipo !== 'Ninguna' && it.evidencia_tipo !== 'Formulario' && (
                      <> · Evidencia: {it.evidencia_tipo}{it.evidencia_detalle ? ` (${it.evidencia_detalle})` : ''}</>
                    )}
                  </p>

                  {especial === 'autorizacion' && (
                    <>
                      <Etiqueta>{it.evidencia_detalle ?? 'N.º de autorización'}</Etiqueta>
                      <input
                        value={e.dato}
                        onChange={(ev) => actualizar(it.codigo, { dato: ev.target.value })}
                        onBlur={(ev) => validarT3(it, ev.target.value)}
                        autoCapitalize="characters"
                        placeholder="Ej. MC-001"
                      />
                      {e.auto && <Aviso tipo="error">{e.comentario}. Se marcó ❌ y se alertará al supervisor.</Aviso>}
                    </>
                  )}

                  <div className={`mt-3 grid gap-2 ${it.permite_na ? 'grid-cols-3' : 'grid-cols-2'}`}>
                    <button
                      disabled={e.auto}
                      onClick={() => actualizar(it.codigo, { valor: 'cumple' })}
                      className={`min-h-14 rounded-xl border-[3px] border-[#0a7a2f] text-lg font-extrabold ${e.valor === 'cumple' ? 'bg-[#0a7a2f] text-white' : 'bg-white text-[#0a7a2f]'} disabled:opacity-30`}
                    >
                      ✅ Cumple
                    </button>
                    <button
                      onClick={() => actualizar(it.codigo, { valor: 'no_cumple' })}
                      className={`min-h-14 rounded-xl border-[3px] border-[#b00020] text-lg font-extrabold ${e.valor === 'no_cumple' ? 'bg-[#b00020] text-white' : 'bg-white text-[#b00020]'}`}
                    >
                      ❌ No cumple
                    </button>
                    {it.permite_na && (
                      <button
                        disabled={e.auto}
                        onClick={() => actualizar(it.codigo, { valor: 'na' })}
                        className={`min-h-14 rounded-xl border-[3px] border-neutral-700 text-lg font-extrabold ${e.valor === 'na' ? 'bg-neutral-700 text-white' : 'bg-white text-neutral-800'} disabled:opacity-30`}
                      >
                        ➖ N/A
                      </button>
                    )}
                  </div>

                  {e.valor === 'cumple' && (it.evidencia_tipo === 'Dato' && especial !== 'autorizacion') && (
                    <>
                      <Etiqueta>{it.evidencia_detalle ?? 'Dato'}</Etiqueta>
                      <input
                        inputMode={/n\.?º|n[uú]mero|cantidad/i.test(it.evidencia_detalle ?? '') ? 'numeric' : 'text'}
                        value={e.dato}
                        onChange={(ev) => actualizar(it.codigo, { dato: ev.target.value })}
                      />
                    </>
                  )}

                  {e.valor === 'cumple' && it.evidencia_tipo === 'Selección' && (
                    <>
                      <Etiqueta>{it.evidencia_detalle ?? 'Elige una opción'}</Etiqueta>
                      <select value={e.dato} onChange={(ev) => actualizar(it.codigo, { dato: ev.target.value })}>
                        <option value="">— Elige —</option>
                        {(it.evidencia_detalle ?? '')
                          .split(/\s*[/,;|]\s*|\s+o\s+/)
                          .filter(Boolean)
                          .map((o) => (
                            <option key={o}>{o}</option>
                          ))}
                      </select>
                    </>
                  )}

                  {e.valor === 'cumple' && especial === 'charla' && (
                    <div className="mt-2">
                      <Etiqueta>Tema de la charla</Etiqueta>
                      <input value={charla.tema} onChange={(ev) => setCharla({ ...charla, tema: ev.target.value })} />
                      <Etiqueta>Asistentes ({charla.asistentes.length})</Etiqueta>
                      <div className="max-h-64 overflow-y-auto rounded-xl border-[3px] border-neutral-900">
                        {companeros.map((t) => (
                          <label key={t.id} className="flex min-h-12 items-center gap-3 border-b border-neutral-300 px-3 text-base font-semibold">
                            <input
                              type="checkbox"
                              className="!w-6 h-6"
                              checked={charla.asistentes.includes(t.id)}
                              onChange={(ev) =>
                                setCharla({
                                  ...charla,
                                  asistentes: ev.target.checked ? [...charla.asistentes, t.id] : charla.asistentes.filter((x) => x !== t.id),
                                })
                              }
                            />
                            {t.nombre}
                          </label>
                        ))}
                        {companeros.length === 0 && <p className="p-3">No hay más personas en el padrón de esta área.</p>}
                      </div>
                    </div>
                  )}

                  {e.valor === 'cumple' && especial === 'iperc' && (
                    <FormIperc paquete={p} areaId={ctx.area.id} iperc={iperc} setIperc={setIperc} />
                  )}

                  {e.valor === 'no_cumple' && (
                    <>
                      <Etiqueta>Comentario (obligatorio)</Etiqueta>
                      <textarea rows={2} value={e.comentario} onChange={(ev) => actualizar(it.codigo, { comentario: ev.target.value })} />
                      <Etiqueta>Acción inmediata (obligatoria)</Etiqueta>
                      <select value={e.accion_inmediata} onChange={(ev) => actualizar(it.codigo, { accion_inmediata: ev.target.value })}>
                        <option value="">— Elige —</option>
                        {p.acciones_inmediatas.map((a) => (
                          <option key={a}>{a}</option>
                        ))}
                      </select>
                    </>
                  )}

                  {(e.valor === 'no_cumple' || (e.valor === 'cumple' && it.evidencia_tipo === 'Foto')) && (
                    <div className="mt-3">
                      <div className="mb-2 flex flex-wrap gap-2">
                        {e.fotos.map((f) => (
                          <div key={f.id} className="relative">
                            <img src={f.url} alt="Evidencia" className="h-24 w-24 rounded-lg border-2 border-neutral-900 object-cover" />
                            <button
                              aria-label="Quitar foto"
                              onClick={() => actualizar(it.codigo, { fotos: e.fotos.filter((x) => x.id !== f.id) })}
                              className="absolute -right-2 -top-2 h-9 w-9 rounded-full border-2 border-white bg-[#b00020] font-bold text-white"
                            >
                              ✕
                            </button>
                          </div>
                        ))}
                      </div>
                      <Boton variante="secundario" onClick={() => setCamaraPara(it.codigo)}>
                        📷 Tomar foto {e.fotos.length ? `(${e.fotos.length})` : '(obligatoria)'}
                      </Boton>
                    </div>
                  )}

                  {marcarRojo && <p className="mt-2 font-bold text-[#b00020]">{errs.join(' · ')}</p>}
                </article>
              );
            })}
          </section>
        );
      })}

      {items.length > 0 && (
        <section className="mt-6">
          <Firma onListo={setFirma} etiqueta={`Firma de ${ctx.sesion.nombre}`} />
          {error && <Aviso tipo="error">{error}</Aviso>}
          <Boton variante="exito" className="mt-4" onClick={guardar} disabled={guardando}>
            {guardando ? 'Guardando…' : 'Firmar y guardar'}
          </Boton>
        </section>
      )}

      {itemCamara && (
        <Camara
          conGps={ctx.area.gps_requerido}
          onCerrar={() => setCamaraPara(null)}
          onFoto={(f) => {
            actualizar(itemCamara.codigo, { fotos: [...estado[itemCamara.codigo].fotos, f] });
            setCamaraPara(null);
          }}
        />
      )}
    </Pantalla>
  );
}

function FormIperc({
  paquete,
  areaId,
  iperc,
  setIperc,
}: {
  paquete: Paquete;
  areaId: string;
  iperc: Iperc;
  setIperc: (i: Iperc) => void;
}) {
  const [dniSup, setDniSup] = useState('');
  const [pinSup, setPinSup] = useState('');
  const [msg, setMsg] = useState<string | null>(null);
  const supervisores = paquete.firmantes;
  const nombre = (id: string | null) => paquete.trabajadores.find((t) => t.id === id)?.nombre ?? '';

  const validarSupervisor = async () => {
    const id = dniSup.trim().toUpperCase();
    const s = supervisores.find((x) => x.dni === id || x.codigo?.toUpperCase() === id);
    if (!s) return setMsg('Ese DNI no corresponde a un supervisor de tu área en el padrón descargado');
    if (!(await verificarPin(pinSup, s.pin.hash, s.pin.salt, s.pin.iter))) return setMsg('PIN del supervisor incorrecto');
    setMsg(null);
    setIperc({ ...iperc, supervisor_id: s.id });
  };

  return (
    <div className="mt-2">
      <Etiqueta>Tarea</Etiqueta>
      <input value={iperc.tarea} onChange={(e) => setIperc({ ...iperc, tarea: e.target.value })} />
      <Etiqueta>Peligros ({iperc.peligros.length})</Etiqueta>
      <div className="flex flex-wrap gap-2">
        {paquete.peligros.map((pel) => {
          const sel = iperc.peligros.includes(pel);
          return (
            <button
              key={pel}
              onClick={() => setIperc({ ...iperc, peligros: sel ? iperc.peligros.filter((x) => x !== pel) : [...iperc.peligros, pel] })}
              className={`min-h-12 rounded-full border-[3px] border-neutral-900 px-3 text-base font-bold ${sel ? 'bg-neutral-900 text-white' : 'bg-white'}`}
            >
              {pel}
            </button>
          );
        })}
      </div>
      <Etiqueta>Nivel de riesgo</Etiqueta>
      <div className="grid grid-cols-3 gap-2">
        {(['bajo', 'medio', 'alto'] as const).map((r) => (
          <button
            key={r}
            onClick={() => setIperc({ ...iperc, riesgo: r, supervisor_id: r === 'alto' ? iperc.supervisor_id : null, firma: r === 'alto' ? iperc.firma : null })}
            className={`min-h-14 rounded-xl border-[3px] text-lg font-extrabold capitalize ${
              iperc.riesgo === r
                ? r === 'alto'
                  ? 'border-[#b00020] bg-[#b00020] text-white'
                  : 'border-neutral-900 bg-neutral-900 text-white'
                : 'border-neutral-900 bg-white'
            }`}
          >
            {r}
          </button>
        ))}
      </div>
      <Etiqueta>Controles</Etiqueta>
      <textarea rows={2} value={iperc.controles} onChange={(e) => setIperc({ ...iperc, controles: e.target.value })} />

      {iperc.riesgo === 'alto' && (
        <div className="mt-3 rounded-xl border-[3px] border-[#b00020] p-3">
          <p className="font-extrabold text-[#b00020]">Riesgo alto: el supervisor debe firmar antes de iniciar.</p>
          {!iperc.supervisor_id ? (
            <>
              <Etiqueta>DNI del supervisor</Etiqueta>
              <input inputMode="numeric" value={dniSup} onChange={(e) => setDniSup(e.target.value)} />
              <Etiqueta>PIN del supervisor</Etiqueta>
              <input type="password" inputMode="numeric" maxLength={4} value={pinSup} onChange={(e) => setPinSup(e.target.value.replace(/\D/g, ''))} />
              {msg && <Aviso tipo="error">{msg}</Aviso>}
              <Boton className="mt-3" onClick={validarSupervisor} disabled={pinSup.length !== 4 || !dniSup}>
                Validar supervisor
              </Boton>
              {supervisores.length === 0 && areaId && <Aviso tipo="alerta">No hay supervisores de tu área en el padrón descargado.</Aviso>}
            </>
          ) : (
            <>
              <Aviso tipo="ok">Supervisor validado: {nombre(iperc.supervisor_id)}</Aviso>
              <Firma etiqueta="Firma del supervisor" onListo={(b) => setIperc({ ...iperc, firma: b })} />
            </>
          )}
        </div>
      )}
    </div>
  );
}

