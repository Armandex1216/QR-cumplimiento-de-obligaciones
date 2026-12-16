// Pantallas generales v3: inicio con progreso semanal, menú del área, mis desviaciones (con levantamiento),
// historial, registro por cargo e ingreso con DNI y PIN.
import { useEffect, useMemo, useState } from 'react';
import { CATEGORIAS, cuotaDe, estadoPlazo, MODULOS, modulosDe, semaforoCuota, type Modulo } from '@ds024/core';
import { llamar, ErrorApi } from '../api';
import { Escaner } from '../componentes/Escaner';
import { db, type DesviacionLocal, type RegistroModuloLocal } from '../db';
import type { FotoTomada } from '../foto';
import { identificar, ErrorIdentidad } from '../identidad';
import { TarjetaInstalar } from '../instalar-ui';
import { Anillo, Aviso, Boton, Etiqueta, Pantalla, Tarjeta } from '../ui';
import { FotoCampo, hora, useReloj } from './comunes';
import { categoriaDe, type AreaV3, type PaqueteV3, type SesionV3 } from './datos';

const COLOR_SEM = { verde: '#2f8a57', ambar: '#c39531', rojo: '#b02a2a' } as const;

/** Color de cada módulo (fondo suave del ícono) */
export const TONO: Record<Modulo, string> = {
  OL: 'bg-[#e7f0fb]',
  INSP: 'bg-[#f1ecfb]',
  VEO: 'bg-[#fdf0dc]',
  IP: 'bg-[#fdebe7]',
  EPP: 'bg-[#e6f5ec]',
  IPERC: 'bg-[#eef0f3]',
};

export function ProgresoSemana({ sesion, paquete, hechos }: { sesion: SesionV3; paquete?: PaqueteV3; hechos: { modulo: Modulo }[] }) {
  const cat = categoriaDe(sesion, paquete);
  const { meta, minimo } = cuotaDe(cat, paquete?.cuotas);
  const n = hechos.length;
  const sem = semaforoCuota(n, cat, paquete?.cuotas);
  const porMod = (m: Modulo) => hechos.filter((h) => h.modulo === m).length;
  const falta = Math.max(0, meta - n);
  return (
    <Tarjeta>
      <div className="flex items-center gap-4">
        <div className="relative">
          <Anillo valor={n} meta={meta} color={COLOR_SEM[sem]} tam={104} />
          <div className="absolute inset-0 grid place-items-center text-center leading-none">
            <span>
              <span className="block text-3xl font-black">{n}</span>
              <span className="text-sm font-bold text-mut">de {meta}</span>
            </span>
          </div>
        </div>
        <div className="min-w-0">
          <p className="titulo-osw text-xl leading-tight">Mi semana</p>
          <p className="mt-1 text-base font-bold leading-snug">
            {falta === 0 ? '¡Cuota cumplida! 🎉' : `Te ${falta === 1 ? 'falta 1 registro' : `faltan ${falta} registros`}`}
          </p>
          <p className="mt-0.5 text-xs font-semibold text-mut">
            {CATEGORIAS[cat]}
            {cat === 'lider' ? ` · mínimo ${minimo}` : ''} · lunes a domingo
          </p>
        </div>
      </div>
      <div className="mt-4 grid grid-cols-5 gap-1.5">
        {modulosDe(cat).map((m) => {
          const k = porMod(m);
          return (
            <div key={m} className={`relative rounded-2xl px-1 py-2 text-center ${k ? 'bg-ok-suave ring-2 ring-ok/60' : 'bg-arena'}`}>
              <span className={`block text-2xl ${k ? '' : 'opacity-50 grayscale'}`}>{MODULOS[m].icono}</span>
              <span className="mt-0.5 block truncate text-[11px] font-extrabold">{MODULOS[m].corto === 'Orden y limpieza' ? 'O. y L.' : MODULOS[m].corto}</span>
              {k > 0 && <span className="absolute -right-1 -top-1 grid h-5 min-w-5 place-items-center rounded-full bg-ok px-1 text-[11px] font-black text-white">{k > 1 ? k : '✓'}</span>}
            </div>
          );
        })}
      </div>
    </Tarjeta>
  );
}

/** Barra de navegación inferior (como una app) */
export function NavInferior({
  actual,
  desviaciones,
  pendientes,
  onInicio,
  onEscanear,
  onDesviaciones,
  onHistorial,
  onAreas,
}: {
  actual: 'inicio' | 'escanear' | 'desviaciones' | 'historial' | 'areas';
  desviaciones: number;
  pendientes: number;
  onInicio: () => void;
  onEscanear: () => void;
  onDesviaciones: () => void;
  onHistorial: () => void;
  onAreas: () => void;
}) {
  const it = (clave: typeof actual, txt: string, icono: React.ReactNode, f: () => void, badge = 0) => (
    <button onClick={f} className={`relative flex flex-1 flex-col items-center gap-0.5 py-2 text-[12px] font-extrabold ${actual === clave ? 'text-tinta' : 'text-mut'}`}>
      <span className={`grid h-8 w-14 place-items-center rounded-full ${actual === clave ? 'bg-oro2/60' : ''}`}>{icono}</span>
      {txt}
      {badge > 0 && <span className="absolute right-[22%] top-1 grid h-5 min-w-5 place-items-center rounded-full bg-mal px-1 text-[11px] font-black text-white">{badge}</span>}
    </button>
  );
  const svg = (d: string) => (
    <svg viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
      <path d={d} />
    </svg>
  );
  return (
    <nav className="fixed inset-x-0 bottom-0 z-30 border-t border-linea bg-papel/95 pb-[env(safe-area-inset-bottom)] backdrop-blur">
      <div className="mx-auto flex max-w-xl items-end px-2">
        {it('inicio', 'Inicio', svg('M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z'), onInicio)}
        {it('desviaciones', 'Desviaciones', svg('M12 3l9.5 17h-19zM12 10v4M12 17.5v.01'), onDesviaciones, desviaciones)}
        <div className="flex flex-1 justify-center">
          <button
            onClick={onEscanear}
            aria-label="Escanear QR"
            className="-mt-7 mb-1 grid h-[68px] w-[68px] place-items-center rounded-full border-4 border-crema bg-gradient-to-b from-[#e3c477] to-oro text-tinta shadow-[0_12px_26px_-10px_rgba(154,116,34,.9)] active:scale-95"
          >
            <svg viewBox="0 0 24 24" className="h-8 w-8" fill="none" stroke="currentColor" strokeWidth="2.3" strokeLinecap="round">
              <path d="M4 8V5a1 1 0 0 1 1-1h3M16 4h3a1 1 0 0 1 1 1v3M20 16v3a1 1 0 0 1-1 1h-3M8 20H5a1 1 0 0 1-1-1v-3M7 12h10" />
            </svg>
          </button>
        </div>
        {it('areas', 'Áreas', svg('M12 21s-7-6.2-7-11.5A7 7 0 0 1 19 9.5C19 14.8 12 21 12 21zM12 12a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5z'), onAreas)}
        {it('historial', 'Historial', svg('M12 7v5l3 2M3.5 12a8.5 8.5 0 1 0 2.5-6M3 4v4h4'), onHistorial, pendientes)}
      </div>
    </nav>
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
  onAreas,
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
  onHistorial?: () => void;
  onAreas: () => void;
  onSalir: () => void;
}) {
  const ahora = useReloj();
  const abiertas = desviaciones.filter((d) => d.estado === 'abierta');
  const vencidas = abiertas.filter((d) => estadoPlazo(d.plazo, ahora) === 'vencida').length;
  const hoy = abiertas.filter((d) => estadoPlazo(d.plazo, ahora) === 'vence_hoy').length;
  const iniciales = sesion.nombre
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0])
    .join('')
    .toUpperCase();
  const saludo = ahora.getHours() < 12 ? 'Buenos días' : ahora.getHours() < 19 ? 'Buenas tardes' : 'Buenas noches';
  return (
    <Pantalla
      titulo={`${saludo}, ${sesion.nombre.split(' ')[0]}`}
      sub={sesion.cargo ?? CATEGORIAS[categoriaDe(sesion, paquete)]}
      conNav
      extra={
        <button onClick={onSalir} className="flex items-center gap-2 rounded-full bg-white/10 py-1 pl-1 pr-3 text-sm font-bold text-[#e9e3d4]" aria-label="Cerrar sesión">
          <span className="grid h-8 w-8 place-items-center rounded-full bg-oro text-sm font-black text-tinta">{iniciales}</span>
          Salir
        </button>
      }
    >
      <TarjetaInstalar />
      <ProgresoSemana sesion={sesion} paquete={paquete} hechos={hechos} />

      <button
        onClick={onEscanear}
        className="anim-latido mt-4 flex w-full items-center gap-4 rounded-3xl bg-gradient-to-br from-[#e6c97c] via-[#d2a948] to-oro p-5 text-left text-tinta shadow-[0_18px_36px_-18px_rgba(154,116,34,1)] active:scale-[0.99]"
      >
        <span className="grid h-16 w-16 shrink-0 place-items-center rounded-2xl bg-tinta text-oro2">
          <svg viewBox="0 0 24 24" className="h-9 w-9" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round">
            <path d="M4 8V5a1 1 0 0 1 1-1h3M16 4h3a1 1 0 0 1 1 1v3M20 16v3a1 1 0 0 1-1 1h-3M8 20H5a1 1 0 0 1-1-1v-3M7 12h10" />
          </svg>
        </span>
        <span>
          <span className="block text-2xl font-black leading-tight">Escanear QR</span>
          <span className="block text-sm font-bold opacity-80">Apunta al código pegado en el área</span>
        </span>
      </button>

      {abiertas.length > 0 && (
        <button
          onClick={onDesviaciones}
          className={`mt-4 flex w-full items-center gap-4 rounded-3xl border-2 p-4 text-left ${vencidas ? 'border-mal bg-mal-suave' : 'border-oro bg-oro-suave'}`}
        >
          <span className={`grid h-14 w-14 shrink-0 place-items-center rounded-2xl text-2xl font-black text-white ${vencidas ? 'bg-mal' : 'bg-oro'}`}>{abiertas.length}</span>
          <span className="flex-1">
            <span className="block text-lg font-extrabold leading-tight">Desviaciones por levantar</span>
            <span className={`text-sm font-bold ${vencidas ? 'text-mal' : 'text-oro3'}`}>
              {vencidas ? `${vencidas} vencida${vencidas > 1 ? 's' : ''} · ` : ''}
              {hoy ? `${hoy} vence${hoy > 1 ? 'n' : ''} hoy · ` : ''}Toca para levantarlas
            </span>
          </span>
          <span className="text-2xl text-mut">›</span>
        </button>
      )}

      {pendientesEnvio > 0 && (
        <p className="mt-3 rounded-2xl bg-arena px-4 py-3 text-sm font-bold text-mut">
          ⏳ {pendientesEnvio} registro{pendientesEnvio > 1 ? 's' : ''} guardado{pendientesEnvio > 1 ? 's' : ''} en el celular. Se envían solos cuando hay señal.
        </p>
      )}

      {paquete && (
        <button onClick={onAreas} className="mt-6 w-full rounded-2xl border-2 border-dashed border-linea px-4 py-3 text-center font-bold text-oro3">
          ¿No tienes el QR a la mano? Elige el área de la lista
        </button>
      )}
      {!paquete && <Aviso tipo="alerta">Conéctate a internet una vez para descargar las áreas y los checklists.</Aviso>}
    </Pantalla>
  );
}

export function Areas({ paquete, onArea, onVolver }: { paquete?: PaqueteV3; onArea: (a: AreaV3) => void; onVolver: () => void }) {
  const [buscar, setBuscar] = useState('');
  const norm = (t: string) => t.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
  const areas = (paquete?.areas ?? []).filter((a) => !buscar.trim() || norm(a.nombre).includes(norm(buscar.trim())));
  return (
    <Pantalla titulo="Áreas" sub="Si no tienes el QR a la mano, elige el área aquí" volver={onVolver} conNav>
      <input value={buscar} onChange={(e) => setBuscar(e.target.value)} placeholder="🔍 Buscar: grifo, planta, taller…" />
      <div className="mt-3 grid gap-2">
        {areas.map((a) => (
          <button key={a.id} onClick={() => onArea(a)} className="flex items-center justify-between gap-3 rounded-2xl border border-linea/70 bg-papel px-4 py-3.5 text-left font-bold active:bg-arena">
            {a.nombre}
            <span className="text-xl text-mut">›</span>
          </button>
        ))}
        {!areas.length && <p className="p-4 text-center font-semibold text-mut">{paquete ? 'No hay áreas con ese nombre.' : 'Conéctate a internet una vez para descargar las áreas.'}</p>}
      </div>
    </Pantalla>
  );
}

export function Escanear({ onArea, onVolver, paquete }: { onArea: (a: AreaV3) => void; onVolver: () => void; paquete?: PaqueteV3 }) {
  const [error, setError] = useState<string | null>(null);
  return (
    <Pantalla titulo="Escanear QR" sub="Apunta la cámara al código del área" volver={onVolver} conNav>
      <div className="overflow-hidden rounded-3xl">
        <Escaner
          onCodigo={(c) => {
            const a = paquete?.areas.find((x) => x.codigo === c.area);
            if (a) onArea(a);
            else setError(`El área ${c.area} no está activa o falta descargar los datos.`);
          }}
        />
      </div>
      <p className="mt-3 text-center text-sm font-semibold text-mut">Mantén el celular quieto a unos 20 cm del código.</p>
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
    <Pantalla titulo={area.nombre} sub="¿Qué vas a registrar hoy?" volver={onVolver}>
      <div className="grid gap-3">
        {modulosDe(cat).map((m, i) => {
          const n = hechos.filter((h) => h.modulo === m).length;
          return (
            <button
              key={m}
              onClick={() => onModulo(m)}
              style={{ animationDelay: `${i * 45}ms` }}
              className="anim-entrar flex items-center gap-4 rounded-3xl border border-linea/70 bg-papel p-4 text-left shadow-[0_12px_30px_-20px_rgba(26,25,23,.6)] active:scale-[0.99] active:bg-arena"
            >
              <span className={`grid h-16 w-16 shrink-0 place-items-center rounded-2xl text-4xl ${TONO[m]}`}>{MODULOS[m].icono}</span>
              <span className="min-w-0 flex-1">
                <span className="block text-xl font-extrabold leading-tight">{MODULOS[m].nombre}</span>
                <span className="mt-0.5 block text-sm font-semibold leading-snug text-mut">{MODULOS[m].ayuda}</span>
                {n > 0 && <span className="mt-1.5 inline-block rounded-full bg-ok-suave px-2 py-0.5 text-xs font-extrabold text-ok">✓ Hecho esta semana{n > 1 ? ` (${n})` : ''}</span>}
              </span>
              <span className="text-3xl text-linea">›</span>
            </button>
          );
        })}
      </div>
      <p className="mt-4 text-center text-sm font-semibold text-mut">Cada registro toma unos 3 minutos. Funciona sin señal.</p>
    </Pantalla>
  );
}

export function Guardado({ resumen, onOtro, onInicio, enviado }: { resumen: string; onOtro: () => void; onInicio: () => void; enviado: boolean | null }) {
  return (
    <div className="flex min-h-[calc(100vh-34px)] flex-col items-center justify-center bg-crema px-6 pb-10 text-center">
      <div className="anim-pop grid h-32 w-32 place-items-center rounded-full bg-ok text-white shadow-[0_20px_40px_-16px_rgba(47,138,87,.9)]">
        <svg viewBox="0 0 24 24" className="h-16 w-16" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
          <path d="M5 12.5l4.5 4.5L19 7.5" />
        </svg>
      </div>
      <h1 className="titulo-osw mt-6 text-4xl">¡Registro guardado!</h1>
      <p className="mt-2 text-lg font-bold">{resumen}</p>
      <p
        className={`mt-4 rounded-full px-4 py-2 text-sm font-extrabold ${enviado === null ? 'bg-arena text-mut' : enviado ? 'bg-ok-suave text-ok' : 'bg-oro-suave text-oro3'}`}
      >
        {enviado === null ? '⏳ Enviando…' : enviado ? '✓ Enviado al sistema' : '📱 Guardado en el celular · se envía solo con señal'}
      </p>
      <div className="mt-10 grid w-full max-w-sm gap-3">
        <Boton onClick={onOtro}>Hacer otro en esta área</Boton>
        <Boton variante="secundario" onClick={onInicio}>
          Ir al inicio
        </Boton>
      </div>
    </div>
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
  return url ? <img src={url} alt="" className="h-20 w-20 shrink-0 rounded-2xl object-cover" /> : null;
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
    <Pantalla titulo="Mis desviaciones" sub={abiertas.length ? `${abiertas.length} por levantar` : 'Todo al día'} volver={onVolver} conNav>
      {!abiertas.length && (
        <div className="py-8 text-center">
          <div className="anim-pop mx-auto grid h-20 w-20 place-items-center rounded-full bg-ok-suave text-4xl">👍</div>
          <p className="mt-3 text-lg font-extrabold">No tienes desviaciones pendientes</p>
          <p className="text-sm font-semibold text-mut">Cuando marques “No cumple”, aparecerán aquí para levantarlas.</p>
        </div>
      )}
      {abiertas.map((d) => (
        <Tarjeta key={d.id} className={`mt-3 ${estadoPlazo(d.plazo, ahora) === 'vencida' ? '!border-2 !border-mal' : ''}`}>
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
            📷 Levantar con foto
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
    <Pantalla
      titulo="Levantar desviación"
      sub={d.item_texto}
      volver={onVolver}
      pie={
        <Boton variante="exito" onClick={guardar} disabled={guardando}>
          {guardando ? 'Guardando…' : '✓ Marcar como levantada'}
        </Boton>
      }
    >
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
      {marcar && (desc.trim().length < 5 || !foto) && <Aviso tipo="error">Falta: {[desc.trim().length < 5 && 'qué se hizo', !foto && 'foto'].filter(Boolean).join(' y ')}</Aviso>}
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
    <Pantalla titulo="Historial" sub="Lo que llenaste en este celular" volver={onVolver} conNav>
      <Boton variante="secundario" onClick={async () => setMsg(await onSync())}>
        ↻ Enviar ahora
      </Boton>
      {!regs.length && <p className="py-8 text-center font-semibold text-mut">Aún no llenaste ningún registro en este celular.</p>}
      {msg && <Aviso>{msg}</Aviso>}
      {regs.map((r) => (
        <Tarjeta key={r.uuid} className="mt-2">
          <div className="flex justify-between gap-2">
            <p className="flex items-center gap-2 font-extrabold">
              <span className={`grid h-9 w-9 place-items-center rounded-xl text-xl ${TONO[r.modulo as Modulo] ?? 'bg-arena'}`}>{MODULOS[r.modulo as Modulo]?.icono}</span>
              {MODULOS[r.modulo as Modulo]?.nombre}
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
/** PIN de 4 dígitos en cuatro casillas grandes */
export function CampoPin({ valor, onCambio, nuevo = false, error = false }: { valor: string; onCambio: (v: string) => void; nuevo?: boolean; error?: boolean }) {
  const [foco, setFoco] = useState(false);
  return (
    <label className="relative mt-1 block">
      <input
        type="password"
        inputMode="numeric"
        autoComplete={nuevo ? 'new-password' : 'current-password'}
        maxLength={4}
        value={valor}
        onFocus={() => setFoco(true)}
        onBlur={() => setFoco(false)}
        onChange={(e) => onCambio(e.target.value.replace(/\D/g, '').slice(0, 4))}
        className="absolute inset-0 !border-0 opacity-0"
        aria-label="PIN de 4 dígitos"
      />
      <span className="grid grid-cols-4 gap-3">
        {[0, 1, 2, 3].map((i) => (
          <span
            key={i}
            className={`grid h-16 place-items-center rounded-2xl border-2 bg-white text-3xl font-black ${error ? 'border-mal' : foco && i === Math.min(valor.length, 3) ? 'border-oro ring-4 ring-oro/20' : 'border-linea'}`}
          >
            {valor[i] ? '●' : ''}
          </span>
        ))}
      </span>
    </label>
  );
}

export function Bienvenida({ onRegistro, onIngreso, qr }: { onRegistro: () => void; onIngreso: () => void; qr: string | null }) {
  const pasos = [
    ['📷', 'Escanea', 'el QR del área'],
    ['✅', 'Verifica', 'Cumple · No cumple · N/A'],
    ['📤', 'Envía', 'aunque no haya señal'],
  ];
  return (
    <Pantalla titulo="Cumplimiento SSOMA" sub="Inspecciones, VEO, EPP e IPERC desde tu celular">
      {qr && (
        <div className="mb-4 rounded-2xl border-2 border-oro bg-oro-suave p-4 font-bold">
          📍 Escaneaste el QR de <span className="font-black">{qr}</span>. Ingresa y se abrirá su menú.
        </div>
      )}
      <div className="grid grid-cols-3 gap-2">
        {pasos.map(([i, t, d], k) => (
          <div key={t} style={{ animationDelay: `${k * 70}ms` }} className="anim-entrar rounded-2xl bg-papel p-3 text-center shadow-[0_10px_24px_-18px_rgba(26,25,23,.6)]">
            <span className="text-3xl">{i}</span>
            <p className="mt-1 text-sm font-black">{t}</p>
            <p className="text-[11px] font-semibold leading-tight text-mut">{d}</p>
          </div>
        ))}
      </div>
      <div className="mt-6 grid gap-3">
        <Boton onClick={onIngreso} className="!min-h-16">
          Ingresar con mi DNI
        </Boton>
        <Boton variante="secundario" onClick={onRegistro} className="!min-h-16">
          📝 Es mi primera vez: registrarme
        </Boton>
      </div>
      <p className="mb-6 mt-3 text-center text-sm font-semibold text-mut">Solo ingresas una vez: la sesión queda abierta en este celular.</p>
      <TarjetaInstalar siempre />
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
    <Pantalla titulo="Ingresar" sub="Con tu DNI y tu PIN de 4 dígitos" volver={onVolver}>
      <Etiqueta>DNI</Etiqueta>
      <input inputMode="numeric" autoComplete="username" maxLength={8} placeholder="8 dígitos" value={dni} onChange={(e) => setDni(e.target.value.replace(/\D/g, '').slice(0, 8))} className="text-2xl tracking-widest" />
      <Etiqueta>PIN</Etiqueta>
      <CampoPin valor={pin} onCambio={setPin} error={!!error} />
      {error && <Aviso tipo="error">{error}</Aviso>}
      <Boton className="mt-6 !min-h-16" onClick={entrar} disabled={ocupado || pin.length !== 4 || dni.length < 8}>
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
      <p className="titulo-osw text-lg">1 · Tus datos</p>
      <Etiqueta>DNI (8 dígitos)</Etiqueta>
      <input inputMode="numeric" maxLength={8} value={dni} onChange={(e) => setDni(e.target.value.replace(/\D/g, '').slice(0, 8))} />
      <Etiqueta>Nombres y apellidos</Etiqueta>
      <input autoComplete="name" value={nombre} onChange={(e) => setNombre(e.target.value)} maxLength={80} />
      <p className="titulo-osw mt-6 text-lg">2 · Tu trabajo</p>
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
      <p className="titulo-osw mt-6 text-lg">3 · Tu PIN</p>
      <p className="text-sm font-semibold text-mut">4 números que recuerdes. Con tu DNI y este PIN ingresas en cualquier celular.</p>
      <Etiqueta>Crea tu PIN</Etiqueta>
      <CampoPin valor={pin} onCambio={setPin} nuevo />
      <Etiqueta>Repite tu PIN</Etiqueta>
      <CampoPin valor={pin2} onCambio={setPin2} nuevo error={pin2.length === 4 && pin !== pin2} />
      {pin2.length === 4 && pin !== pin2 && <Aviso tipo="error">Los PIN no coinciden.</Aviso>}
      {error && <Aviso tipo="error">{error}</Aviso>}
      {yaExiste && (
        <Boton variante="secundario" className="mt-2" onClick={onIngresar}>
          Ir a ingresar con mi PIN
        </Boton>
      )}
      <Boton className="mt-6 !min-h-16" onClick={registrar} disabled={ocupado || !listo}>
        {ocupado ? 'Registrando…' : 'Registrarme e ingresar'}
      </Boton>
      {!listo && !ocupado && (
        <p className="mt-2 text-center text-xs font-semibold text-mut">Completa DNI, nombre y apellido, cargo, área y PIN para continuar.</p>
      )}
    </Pantalla>
  );
}
