// Pantallas generales v3: inicio con progreso semanal, menú del área, mis desviaciones (con levantamiento),
// historial, registro por cargo e ingreso con DNI y PIN.
import { useEffect, useMemo, useState } from 'react';
import { CATEGORIAS, cuotaDe, estadoPlazo, MODULOS, modulosDe, semaforoCuota, type Modulo } from '@ds024/core';
import { llamar, ErrorApi } from '../api';
import { Escaner } from '../componentes/Escaner';
import { db, type DesviacionLocal, type RegistroModuloLocal } from '../db';
import type { FotoTomada } from '../foto';
import { identificar, ErrorIdentidad } from '../identidad';
import { Aviso, Boton, Etiqueta, Pantalla, Tarjeta } from '../ui';
import { FotoCampo, hora, useReloj } from './comunes';
import { categoriaDe, type AreaV3, type PaqueteV3, type SesionV3 } from './datos';

const SEMAFORO = { verde: 'bg-ok', ambar: 'bg-oro', rojo: 'bg-mal' } as const;

export function ProgresoSemana({ sesion, paquete, hechos }: { sesion: SesionV3; paquete?: PaqueteV3; hechos: { modulo: Modulo }[] }) {
  const cat = categoriaDe(sesion, paquete);
  const { meta, minimo } = cuotaDe(cat, paquete?.cuotas);
  const n = hechos.length;
  const sem = semaforoCuota(n, cat, paquete?.cuotas);
  const porMod = (m: Modulo) => hechos.filter((h) => h.modulo === m).length;
  return (
    <Tarjeta>
      <div className="flex items-baseline justify-between">
        <p className="titulo-osw text-xl">Mi semana</p>
        <p className="text-sm font-bold text-mut">{CATEGORIAS[cat]}</p>
      </div>
      <p className="mt-1 text-4xl font-extrabold">
        {n}
        <span className="text-xl text-mut"> / {meta}{cat === 'lider' ? ` (mín. ${minimo})` : ''}</span>
      </p>
      <div className="mt-2 h-3 overflow-hidden rounded-full bg-arena">
        <div className={`h-full ${SEMAFORO[sem]}`} style={{ width: `${Math.min(100, (n / meta) * 100)}%` }} />
      </div>
      <div className="mt-3 flex flex-wrap gap-2">
        {modulosDe(cat).map((m) => (
          <span key={m} className={`rounded-full border-2 px-3 py-1 text-sm font-bold ${porMod(m) ? 'border-ok bg-ok-suave text-ok' : 'border-linea text-mut'}`}>
            {porMod(m) ? '✓' : '○'} {MODULOS[m].corto}
            {porMod(m) > 1 ? ` ×${porMod(m)}` : ''}
          </span>
        ))}
      </div>
      <p className="mt-2 text-sm font-semibold text-mut">
        {n >= meta ? '¡Cuota cumplida esta semana!' : `Te faltan ${meta - n}. Puedes hacerlos un día cada uno o todos de una vez.`} La semana va de lunes a domingo.
      </p>
    </Tarjeta>
  );
}

export function Inicio({
  sesion,
  paquete,
  hechos,
  desviaciones,
  pendientesEnvio,
  onEscanear,
  onArea,
  onDesviaciones,
  onHistorial,
  onSalir,
}: {
  sesion: SesionV3;
  paquete?: PaqueteV3;
  hechos: { modulo: Modulo }[];
  desviaciones: DesviacionLocal[];
  pendientesEnvio: number;
  onEscanear: () => void;
  onArea: (a: AreaV3) => void;
  onDesviaciones: () => void;
  onHistorial: () => void;
  onSalir: () => void;
}) {
  const ahora = useReloj();
  const abiertas = desviaciones.filter((d) => d.estado === 'abierta');
  const vencidas = abiertas.filter((d) => estadoPlazo(d.plazo, ahora) === 'vencida').length;
  const [verLista, setVerLista] = useState(false);
  return (
    <Pantalla titulo={`Hola, ${sesion.nombre.split(' ')[0]}`} sub={sesion.cargo ?? CATEGORIAS[categoriaDe(sesion, paquete)]}>
      <ProgresoSemana sesion={sesion} paquete={paquete} hechos={hechos} />
      <Boton className="mt-4 !min-h-20 !text-2xl" onClick={onEscanear}>
        📷 Escanear QR del área
      </Boton>
      <button
        onClick={onDesviaciones}
        className={`mt-4 flex w-full items-center justify-between rounded-2xl border-2 p-4 text-left ${vencidas ? 'border-mal bg-mal-suave' : abiertas.length ? 'border-oro bg-oro-suave' : 'border-linea bg-papel'}`}
      >
        <span>
          <span className="block text-lg font-extrabold">Mis desviaciones</span>
          <span className="text-sm font-semibold">
            {abiertas.length ? `${abiertas.length} por levantar${vencidas ? ` · ${vencidas} vencida(s)` : ''}` : 'Sin pendientes'}
          </span>
        </span>
        <span className="text-3xl font-extrabold">{abiertas.length}</span>
      </button>
      {paquete && (
        <div className="mt-4">
          <button onClick={() => setVerLista(!verLista)} className="font-bold text-oro3 underline">
            {verLista ? 'Ocultar lista de áreas' : '¿No tienes el QR a la mano? Elige el área de la lista'}
          </button>
          {verLista && (
            <div className="mt-2 grid gap-2">
              {paquete.areas.map((a) => (
                <button key={a.id} onClick={() => onArea(a)} className="rounded-xl border-2 border-linea bg-papel px-3 py-2 text-left font-bold">
                  {a.nombre}
                </button>
              ))}
            </div>
          )}
        </div>
      )}
      <div className="mt-6 grid grid-cols-2 gap-3">
        <Boton variante="neutro" onClick={onHistorial}>
          Historial{pendientesEnvio ? ` (${pendientesEnvio} por enviar)` : ''}
        </Boton>
        <Boton variante="neutro" onClick={onSalir}>
          Cerrar sesión
        </Boton>
      </div>
      {!paquete && <Aviso tipo="alerta">Conéctate a internet una vez para descargar las áreas y los checklists.</Aviso>}
    </Pantalla>
  );
}

export function Escanear({ onArea, onVolver, paquete }: { onArea: (a: AreaV3) => void; onVolver: () => void; paquete?: PaqueteV3 }) {
  const [error, setError] = useState<string | null>(null);
  return (
    <Pantalla titulo="Escanear QR" sub="Apunta al código del área" volver={onVolver}>
      <Escaner
        onCodigo={(c) => {
          const a = paquete?.areas.find((x) => x.codigo === c.area);
          if (a) onArea(a);
          else setError(`El área ${c.area} no está activa o falta descargar los datos.`);
        }}
      />
      {error && <Aviso tipo="error">{error}</Aviso>}
    </Pantalla>
  );
}

export function MenuArea({
  sesion,
  paquete,
  area,
  hechos,
  onModulo,
  onVolver,
}: {
  sesion: SesionV3;
  paquete: PaqueteV3;
  area: AreaV3;
  hechos: { modulo: Modulo }[];
  onModulo: (m: Modulo) => void;
  onVolver: () => void;
}) {
  const cat = categoriaDe(sesion, paquete);
  return (
    <Pantalla titulo={area.nombre} sub="¿Cuál vas a hacer hoy?" volver={onVolver}>
      <div className="grid gap-3">
        {modulosDe(cat).map((m) => {
          const n = hechos.filter((h) => h.modulo === m).length;
          return (
            <button key={m} onClick={() => onModulo(m)} className="flex min-h-20 items-center gap-4 rounded-2xl border-2 border-linea bg-papel p-4 text-left shadow-[0_10px_30px_-18px_rgba(26,25,23,.5)] active:scale-[0.99]">
              <span className="text-4xl">{MODULOS[m].icono}</span>
              <span className="flex-1">
                <span className="block text-xl font-extrabold">{MODULOS[m].nombre}</span>
                <span className="block text-sm font-semibold text-mut">{MODULOS[m].ayuda}</span>
              </span>
              {n > 0 && <span className="rounded-full bg-ok px-2 py-1 text-xs font-extrabold text-white">✓ semana</span>}
            </button>
          );
        })}
      </div>
    </Pantalla>
  );
}

export function Guardado({ resumen, onOtro, onInicio, enviado }: { resumen: string; onOtro: () => void; onInicio: () => void; enviado: boolean | null }) {
  return (
    <Pantalla titulo="¡Guardado!">
      <Aviso tipo="ok">
        <p className="text-lg">{resumen}</p>
        <p className="mt-1 text-sm">
          {enviado === null ? 'Enviando…' : enviado ? 'Enviado al servidor ✓' : 'Quedó en el celular: se enviará solo cuando haya señal.'}
        </p>
      </Aviso>
      <div className="grid gap-3">
        <Boton onClick={onOtro}>Hacer otro en esta área</Boton>
        <Boton variante="secundario" onClick={onInicio}>
          Ir al inicio
        </Boton>
      </div>
    </Pantalla>
  );
}

// ── Mis desviaciones ──────────────────────────────────────────────────────────
function ChipPlazo({ d, ahora }: { d: DesviacionLocal; ahora: Date }) {
  if (d.estado === 'levantada') return <span className="rounded-full bg-ok px-2 py-1 text-xs font-extrabold text-white">Levantada</span>;
  const e = estadoPlazo(d.plazo, ahora);
  const c = { vencida: 'bg-mal text-white', vence_hoy: 'bg-oro text-tinta', a_tiempo: 'bg-arena text-tinta' }[e];
  const t = { vencida: 'VENCIDA', vence_hoy: 'Vence hoy', a_tiempo: 'A tiempo' }[e];
  return <span className={`rounded-full px-2 py-1 text-xs font-extrabold ${c}`}>{t}</span>;
}

function Miniatura({ id }: { id?: string }) {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    let u: string | null = null;
    if (id)
      db.blobs.get(id).then((b) => {
        if (b) setUrl((u = URL.createObjectURL(b.blob)));
      });
    return () => {
      if (u) URL.revokeObjectURL(u);
    };
  }, [id]);
  return url ? <img src={url} alt="" className="h-16 w-16 shrink-0 rounded-lg object-cover" /> : null;
}

export function MisDesviaciones({
  sesion,
  paquete,
  lista,
  onLevantar,
  onVolver,
}: {
  sesion: SesionV3;
  paquete?: PaqueteV3;
  lista: DesviacionLocal[];
  onLevantar: (d: DesviacionLocal) => void;
  onVolver: () => void;
}) {
  const ahora = useReloj();
  const area = (id: string) => paquete?.areas.find((a) => a.id === id)?.nombre ?? '';
  const abiertas = lista.filter((d) => d.estado === 'abierta').sort((a, b) => a.plazo.localeCompare(b.plazo));
  const cerradas = lista.filter((d) => d.estado === 'levantada');
  return (
    <Pantalla titulo="Mis desviaciones" sub={`${abiertas.length} por levantar · ${sesion.nombre}`} volver={onVolver}>
      {!abiertas.length && <Aviso tipo="ok">No tienes desviaciones pendientes.</Aviso>}
      {abiertas.map((d) => (
        <Tarjeta key={d.id} className={`mt-3 ${estadoPlazo(d.plazo, ahora) === 'vencida' ? 'border-2 border-mal' : ''}`}>
          <div className="flex gap-3">
            <Miniatura id={d.foto_id} />
            <div className="min-w-0 flex-1">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold uppercase text-oro3">{MODULOS[d.modulo as Modulo]?.corto ?? d.modulo}</span>
                <ChipPlazo d={d} ahora={ahora} />
              </div>
              <p className="font-extrabold leading-snug">{d.item_texto}</p>
              <p className="text-sm font-semibold">{d.descripcion}</p>
              <p className="mt-1 text-xs font-semibold text-mut">
                {area(d.area_id)} · plazo {hora(d.plazo)}
              </p>
            </div>
          </div>
          <Boton variante="exito" className="mt-3" onClick={() => onLevantar(d)}>
            Levantar con foto
          </Boton>
        </Tarjeta>
      ))}
      {cerradas.length > 0 && <p className="titulo-osw mt-6 text-xl">Levantadas (últimos 14 días)</p>}
      {cerradas.map((d) => (
        <Tarjeta key={d.id} className="mt-2 opacity-80">
          <div className="flex items-center justify-between gap-2">
            <p className="font-bold">{d.item_texto}</p>
            <ChipPlazo d={d} ahora={ahora} />
          </div>
          <p className="text-sm">{d.levantamiento_desc}</p>
          {d.levantado_en && <p className="text-xs text-mut">Levantada {hora(d.levantado_en)}{new Date(d.levantado_en) > new Date(d.plazo) ? ' · fuera de plazo' : ''}</p>}
        </Tarjeta>
      ))}
    </Pantalla>
  );
}

export function Levantar({ d, sesion, onListo, onVolver }: { d: DesviacionLocal; sesion: SesionV3; onListo: () => void; onVolver: () => void }) {
  const [desc, setDesc] = useState('');
  const [foto, setFoto] = useState<FotoTomada | null>(null);
  const [marcar, setMarcar] = useState(false);
  const [guardando, setGuardando] = useState(false);
  const guardar = async () => {
    setMarcar(true);
    if (desc.trim().length < 5 || !foto) return;
    setGuardando(true);
    const ahora = new Date().toISOString();
    await db.transaction('rw', db.m_levantamientos, db.blobs, db.m_desviaciones, async () => {
      await db.m_levantamientos.put({
        id: d.id,
        estado: 'pendiente',
        creado_en: Date.now(),
        trabajador_id: sesion.trabajador_id,
        descripcion: desc.trim(),
        levantado_en: ahora,
        intentos: 0,
        proximo_intento: 0,
      });
      await db.blobs.put({ id: `lev-${d.id}`, registro_uuid: `lev-${d.id}`, blob: foto.blob, creado_en: Date.now() });
      await db.m_desviaciones.update(d.id, { estado: 'levantada', levantado_en: ahora, levantamiento_desc: desc.trim() });
    });
    onListo();
  };
  return (
    <Pantalla titulo="Levantar desviación" sub={d.item_texto} volver={onVolver}>
      <Tarjeta>
        <div className="flex gap-3">
          <Miniatura id={d.foto_id} />
          <div>
            <p className="text-xs font-bold uppercase text-oro3">Lo que se encontró</p>
            <p className="font-semibold">{d.descripcion}</p>
            <p className="text-xs text-mut">Plazo: {hora(d.plazo)}</p>
          </div>
        </div>
      </Tarjeta>
      <Etiqueta>¿Qué se hizo para corregirla?</Etiqueta>
      <textarea rows={3} value={desc} onChange={(e) => setDesc(e.target.value)} placeholder="Ej.: se retiraron las cajas y se demarcó el pasadizo" className={marcar && desc.trim().length < 5 ? 'border-mal' : ''} />
      <FotoCampo foto={foto} onFoto={setFoto} texto="Foto de cómo quedó (obligatoria)" falta={marcar && !foto} />
      {foto && <img src={foto.url} alt="" className="mt-3 w-full rounded-xl border-2 border-linea" />}
      <Boton variante="exito" className="mt-4" onClick={guardar} disabled={guardando}>
        {guardando ? 'Guardando…' : 'Marcar como levantada'}
      </Boton>
    </Pantalla>
  );
}

export function Historial({ sesion, paquete, version, onSync, onVolver }: { sesion: SesionV3; paquete?: PaqueteV3; version: number; onSync: () => Promise<string>; onVolver: () => void }) {
  const [regs, setRegs] = useState<RegistroModuloLocal[]>([]);
  const [msg, setMsg] = useState<string | null>(null);
  useEffect(() => {
    db.m_registros.where('trabajador_id').equals(sesion.trabajador_id).reverse().sortBy('creado_en').then((r) => setRegs(r.slice(0, 60)));
  }, [sesion.trabajador_id, version, msg]);
  const area = (id: string) => paquete?.areas.find((a) => a.id === id)?.nombre ?? '';
  const est = { pendiente: '⏳ Por enviar', enviando: '⏳ Enviando', enviado: '✅ Enviado', error: '⚠️ Reintentando' } as const;
  return (
    <Pantalla titulo="Historial" sub="Lo que llenaste en este celular" volver={onVolver}>
      <Boton variante="secundario" onClick={async () => setMsg(await onSync())}>
        Enviar ahora
      </Boton>
      {msg && <Aviso>{msg}</Aviso>}
      {regs.map((r) => (
        <Tarjeta key={r.uuid} className="mt-2">
          <div className="flex justify-between gap-2">
            <p className="font-extrabold">
              {MODULOS[r.modulo as Modulo]?.icono} {MODULOS[r.modulo as Modulo]?.nombre}
            </p>
            <span className="text-sm font-bold">{est[r.estado]}</span>
          </div>
          <p className="text-sm font-semibold">{area(r.area_id)}</p>
          <p className="text-sm">{r.resumen}</p>
          <p className="text-xs text-mut">
            {hora(String(r.payload.iniciado_en))} → {new Date(String(r.payload.terminado_en)).toLocaleTimeString('es-PE', { hour: '2-digit', minute: '2-digit' })}
          </p>
          {r.error && r.estado !== 'enviado' && <p className="text-xs font-bold text-mal">{r.error}</p>}
        </Tarjeta>
      ))}
    </Pantalla>
  );
}

// ── Ingreso y registro ────────────────────────────────────────────────────────
export function Bienvenida({ onRegistro, onIngreso, qr }: { onRegistro: () => void; onIngreso: () => void; qr: string | null }) {
  return (
    <Pantalla titulo="Cumplimiento SSOMA" sub="Orden y limpieza · Inspección · VEO · IP · EPP · IPERC">
      {qr && <Aviso tipo="alerta">Escaneaste el QR de <b>{qr}</b>. Ingresa y se abrirá su menú.</Aviso>}
      <Aviso>La primera vez regístrate con tu DNI y crea tu PIN (necesitas conexión). Después la sesión queda abierta en este celular.</Aviso>
      <div className="grid gap-3">
        <Boton onClick={onRegistro}>📝 Registrarme (primera vez)</Boton>
        <Boton variante="secundario" onClick={onIngreso}>
          Ya estoy registrado: ingresar
        </Boton>
      </div>
    </Pantalla>
  );
}

export function Ingreso({ onListo, onVolver, onRegistro }: { onListo: (s: SesionV3) => void; onVolver: () => void; onRegistro: () => void }) {
  const [dni, setDni] = useState('');
  const [pin, setPin] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const entrar = async () => {
    setOcupado(true);
    setError(null);
    try {
      onListo((await identificar(dni, pin)) as SesionV3);
    } catch (e) {
      setError(e instanceof ErrorIdentidad ? e.message : 'No se pudo ingresar');
    } finally {
      setOcupado(false);
    }
  };
  return (
    <Pantalla titulo="Ingresar" sub="Con tu DNI y PIN" volver={onVolver}>
      <Etiqueta>DNI</Etiqueta>
      <input inputMode="numeric" autoComplete="username" value={dni} onChange={(e) => setDni(e.target.value.trim())} />
      <Etiqueta>PIN (4 dígitos)</Etiqueta>
      <input type="password" inputMode="numeric" autoComplete="current-password" maxLength={4} value={pin} onChange={(e) => setPin(e.target.value.replace(/\D/g, '').slice(0, 4))} className="text-2xl tracking-[0.6em]" />
      {error && <Aviso tipo="error">{error}</Aviso>}
      <Boton className="mt-4" onClick={entrar} disabled={ocupado || pin.length !== 4 || !dni}>
        {ocupado ? 'Validando…' : 'Ingresar'}
      </Boton>
      <button onClick={onRegistro} className="mt-5 block w-full text-center font-bold text-oro3 underline">
        ¿Primera vez? Regístrate aquí
      </button>
    </Pantalla>
  );
}

export function Registro({ onListo, onVolver, onIngresar }: { onListo: (s: SesionV3) => void; onVolver: () => void; onIngresar: () => void }) {
  const [opc, setOpc] = useState<{ areas: { codigo: string; nombre: string }[]; cargos: { nombre: string; categoria: string }[] } | null>(null);
  const [dni, setDni] = useState('');
  const [nombre, setNombre] = useState('');
  const [area, setArea] = useState('');
  const [cargo, setCargo] = useState('');
  const [pin, setPin] = useState('');
  const [pin2, setPin2] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [yaExiste, setYaExiste] = useState(false);
  const [ocupado, setOcupado] = useState(false);
  useEffect(() => {
    llamar<typeof opc>('ds024-campo-registro', { accion: 'areas' })
      .then(setOpc)
      .catch(() => setError('Sin conexión: para registrarte necesitas internet.'));
  }, []);
  const grupos = useMemo(() => {
    const g: Record<string, string[]> = {};
    for (const c of opc?.cargos ?? []) (g[c.categoria] ??= []).push(c.nombre);
    return g;
  }, [opc]);
  const listo = /^\d{8}$/.test(dni) && nombre.trim().includes(' ') && area && cargo && pin.length === 4 && pin === pin2;
  const registrar = async () => {
    setOcupado(true);
    setError(null);
    setYaExiste(false);
    try {
      await llamar('ds024-campo-registro', { accion: 'registrar', dni, nombre, area, cargo, pin });
      onListo((await identificar(dni, pin)) as SesionV3);
    } catch (e) {
      if (e instanceof ErrorApi && e.status === 409) setYaExiste(true);
      setError(e instanceof ErrorApi || e instanceof ErrorIdentidad ? e.message : 'No se pudo registrar. Revisa la conexión.');
    } finally {
      setOcupado(false);
    }
  };
  const ETQ: Record<string, string> = { campo: 'Supervisión de campo (5 por semana)', lider: 'Líderes y gerencia (2 a 3 por semana)', trabajador: 'Trabajadores (5 por semana)' };
  return (
    <Pantalla titulo="Registrarme" sub="Solo la primera vez · necesitas conexión" volver={onVolver}>
      <Etiqueta>DNI (8 dígitos)</Etiqueta>
      <input inputMode="numeric" maxLength={8} value={dni} onChange={(e) => setDni(e.target.value.replace(/\D/g, '').slice(0, 8))} />
      <Etiqueta>Nombres y apellidos</Etiqueta>
      <input autoComplete="name" value={nombre} onChange={(e) => setNombre(e.target.value)} maxLength={80} />
      <Etiqueta>Cargo</Etiqueta>
      <select value={cargo} onChange={(e) => setCargo(e.target.value)} disabled={!opc}>
        <option value="">{opc ? 'Elige tu cargo…' : 'Cargando…'}</option>
        {['campo', 'lider', 'trabajador'].map((g) =>
          grupos[g] ? (
            <optgroup key={g} label={ETQ[g]}>
              {grupos[g].map((c) => (
                <option key={c}>{c}</option>
              ))}
            </optgroup>
          ) : null,
        )}
      </select>
      <Etiqueta>Área donde trabajas</Etiqueta>
      <select value={area} onChange={(e) => setArea(e.target.value)} disabled={!opc}>
        <option value="">{opc ? 'Elige tu área…' : 'Cargando…'}</option>
        {opc?.areas.map((a) => (
          <option key={a.codigo} value={a.codigo}>
            {a.nombre}
          </option>
        ))}
      </select>
      <Etiqueta>Crea tu PIN (4 dígitos)</Etiqueta>
      <input type="password" inputMode="numeric" autoComplete="new-password" maxLength={4} value={pin} onChange={(e) => setPin(e.target.value.replace(/\D/g, '').slice(0, 4))} className="text-2xl tracking-[0.6em]" />
      <Etiqueta>Repite tu PIN</Etiqueta>
      <input type="password" inputMode="numeric" autoComplete="new-password" maxLength={4} value={pin2} onChange={(e) => setPin2(e.target.value.replace(/\D/g, '').slice(0, 4))} className="text-2xl tracking-[0.6em]" />
      {pin2.length === 4 && pin !== pin2 && <Aviso tipo="error">Los PIN no coinciden.</Aviso>}
      {error && <Aviso tipo="error">{error}</Aviso>}
      {yaExiste && (
        <Boton variante="secundario" className="mt-2" onClick={onIngresar}>
          Ir a ingresar con mi PIN
        </Boton>
      )}
      <Boton className="mt-4" onClick={registrar} disabled={ocupado || !listo}>
        {ocupado ? 'Registrando…' : 'Registrarme e ingresar'}
      </Boton>
    </Pantalla>
  );
}
