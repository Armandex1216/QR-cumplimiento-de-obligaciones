// Panel v3: cumplimiento de cuotas semanales, desviaciones y su levantamiento, registros con hora de inicio y fin,
// detalle con fotos (IPERC continuo en su formato, exportable) y peligros reportados para el IPERC de línea base.
import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { CATEGORIAS, claseRiesgo, cuotaDe, MODULOS, modulosDe, semaforoCuota, type Categoria, type IpercContinuo, type Modulo } from '@ds024/core';
import {
  ErrorMonitoreo,
  fotosPanel,
  panelV3,
  peligrosV3,
  registroV3,
  salir,
  type DesviacionV3,
  type DetalleRegistroV3,
  type PanelV3 as Datos,
  type PeligroAgregado,
  type Sesion,
} from './api';
import { exportarIperc, exportarLineaBase, exportarTabla } from './exportar';
import { Chip, Franja, Hero, Kpi, Panel, Tabla, Vacio } from './Monitoreo';

type Pestana = 'resumen' | 'personas' | 'desviaciones' | 'registros' | 'peligros';
const SEM = { verde: ['bg-ok', 'Cumple'], ambar: ['bg-oro', 'En camino'], rojo: ['bg-mal', 'Bajo cuota'] } as const;
const fh = (iso: string | null) => (iso ? new Date(iso).toLocaleString('es-PE', { weekday: 'short', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) : '—');
const dur = (s: number) => (s < 60 ? `${s} s` : `${Math.round(s / 60)} min`);
const nombreMod = (m: string) => MODULOS[m as Modulo]?.nombre ?? m;

function moverSemana(sem: string, delta: number): string {
  const [y, w] = sem.split('-S').map(Number);
  const jan4 = new Date(Date.UTC(y, 0, 4));
  const lunes = new Date(jan4.getTime() - ((jan4.getUTCDay() || 7) - 1) * 86_400_000 + (w - 1 + delta) * 7 * 86_400_000);
  const t = new Date(lunes.getTime() + 3 * 86_400_000);
  const ini = new Date(Date.UTC(t.getUTCFullYear(), 0, 1));
  const n = Math.ceil(((t.getTime() - ini.getTime()) / 86_400_000 + 1) / 7);
  return `${t.getUTCFullYear()}-S${String(n).padStart(2, '0')}`;
}

function Estado({ s }: { s: keyof typeof SEM }) {
  return (
    <span className="inline-flex items-center gap-1.5 text-sm font-bold">
      <span className={`h-2.5 w-2.5 rounded-full ${SEM[s][0]}`} />
      {SEM[s][1]}
    </span>
  );
}

function BarraValor({ valor, max, etiqueta, titulo }: { valor: number; max: number; etiqueta: string; titulo: string }) {
  return (
    <div className="flex items-center gap-3" title={titulo}>
      <span className="w-40 shrink-0 truncate text-sm font-semibold">{etiqueta}</span>
      <div className="h-4 flex-1 rounded-r-[4px] bg-[#eee6d6]">
        <div className="h-full rounded-r-[4px] bg-oro3" style={{ width: `${max ? (valor / max) * 100 : 0}%` }} />
      </div>
      <span className="w-10 text-right text-sm font-bold">{valor}</span>
    </div>
  );
}

export function PanelV3({ sesion, onSalir, onQR }: { sesion: Sesion; onSalir: () => void; onQR: () => void }) {
  const [semana, setSemana] = useState<string | undefined>();
  const [d, setD] = useState<Datos | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [cargando, setCargando] = useState(true);
  const [pestana, setPestana] = useState<Pestana>('resumen');
  const [detalle, setDetalle] = useState<string | null>(null);

  const manejar = useCallback(
    async (e: unknown) => {
      if (e instanceof ErrorMonitoreo && e.sesionVencida) {
        await salir(sesion);
        onSalir();
      } else setError((e as Error).message);
    },
    [sesion, onSalir],
  );

  const cargar = useCallback(async () => {
    setCargando(true);
    setError(null);
    try {
      setD(await panelV3(sesion, semana));
    } catch (e) {
      await manejar(e);
    } finally {
      setCargando(false);
    }
  }, [sesion, semana, manejar]);
  useEffect(() => {
    void cargar();
  }, [cargar]);

  return (
    <div className="min-h-screen bg-arena">
      <Franja />
      <Hero
        derecha={
          <div className="flex items-center gap-2">
            <span className="hidden text-sm font-semibold text-[#bdb6a6] md:inline">{sesion.email}</span>
            <button onClick={onQR} className="rounded-xl bg-gradient-to-b from-[#d9b866] to-oro px-3 py-2 text-sm font-extrabold text-tinta">
              ▦ Generar QR
            </button>
            <button
              onClick={async () => {
                await salir(sesion);
                onSalir();
              }}
              className="rounded-xl bg-white/10 px-3 py-2 text-sm font-bold text-[#d8d2c4]"
            >
              Salir
            </button>
          </div>
        }
      >
        <h1 className="titulo-osw mt-6 text-4xl leading-none">
          Cumplimiento <span className="text-oro">SSOMA</span>
        </h1>
        <p className="mt-2 font-semibold text-[#d8d2c4]">Orden y limpieza · Inspección · VEO · IP · EPP · IPERC continuo</p>
        {d && (
          <div className="mt-4 flex items-center gap-2">
            <button onClick={() => setSemana(moverSemana(d.semana, -1))} className="rounded-lg bg-white/10 px-3 py-1.5 font-bold">
              ←
            </button>
            <span className="font-bold">
              Semana {d.semana.split('-S')[1]} · {new Date(d.desde + 'T12:00').toLocaleDateString('es-PE', { day: '2-digit', month: 'short' })} al{' '}
              {new Date(d.hasta + 'T12:00').toLocaleDateString('es-PE', { day: '2-digit', month: 'short' })}
            </span>
            <button onClick={() => setSemana(moverSemana(d.semana, 1))} className="rounded-lg bg-white/10 px-3 py-1.5 font-bold">
              →
            </button>
            <button onClick={() => void cargar()} className="ml-2 rounded-lg bg-white/10 px-3 py-1.5 text-sm font-bold">
              {cargando ? 'Cargando…' : '↻ Actualizar'}
            </button>
          </div>
        )}
      </Hero>
      <main className="relative z-10 mx-auto -mt-12 max-w-6xl px-4 pb-16">
        <div className="mb-4 flex flex-wrap gap-2">
          {(
            [
              ['resumen', 'Resumen'],
              ['personas', 'Cuotas por persona'],
              ['desviaciones', 'Desviaciones'],
              ['registros', 'Registros'],
              ['peligros', 'Peligros → IPERC línea base'],
            ] as [Pestana, string][]
          ).map(([k, t]) => (
            <Chip key={k} activo={pestana === k} onClick={() => setPestana(k)}>
              {t}
            </Chip>
          ))}
        </div>
        {error && <p className="mb-4 rounded-xl border-2 border-mal bg-mal-suave p-3 font-bold text-mal">{error}</p>}
        {!d && !error && <Vacio>Cargando…</Vacio>}
        {d && pestana === 'resumen' && <Resumen d={d} irA={setPestana} />}
        {d && pestana === 'personas' && <Personas d={d} />}
        {d && pestana === 'desviaciones' && <Desviaciones d={d} sesion={sesion} onRegistro={setDetalle} />}
        {d && pestana === 'registros' && <Registros d={d} onRegistro={setDetalle} />}
        {pestana === 'peligros' && <Peligros sesion={sesion} onError={manejar} />}
      </main>
      {detalle && <Detalle uuid={detalle} sesion={sesion} onCerrar={() => setDetalle(null)} onError={manejar} />}
    </div>
  );
}

// ── Resumen ───────────────────────────────────────────────────────────────────
function Resumen({ d, irA }: { d: Datos; irA: (p: Pestana) => void }) {
  const porCat = (c: Categoria) => {
    const ps = d.personas.filter((p) => p.categoria === c);
    const cumplen = ps.filter((p) => semaforoCuota(p.hechos, c, d.cuotas) === 'verde').length;
    return { total: ps.length, cumplen, activos: ps.filter((p) => p.hechos > 0).length, llenados: ps.reduce((s, p) => s + p.hechos, 0) };
  };
  const abiertas = d.desviaciones.filter((x) => x.estado === 'abierta');
  const vencidas = abiertas.filter((x) => x.vencida).length;
  const levantadas = d.desviaciones.filter((x) => x.estado === 'levantada');
  const aTiempo = levantadas.filter((x) => !x.levantada_fuera_de_plazo).length;
  const totC = d.registros.reduce((s, r) => s + r.cumple, 0);
  const totNC = d.registros.reduce((s, r) => s + r.no_cumple, 0);
  const maxDia = Math.max(1, ...d.por_dia.map((x) => x.n));
  const modulos: Modulo[] = ['OL', 'INSP', 'VEO', 'IP', 'EPP', 'IPERC'];
  const maxMod = Math.max(1, ...modulos.map((m) => d.modulos[m] ?? 0));
  const areasTop = [...d.areas].filter((a) => a.registros || a.desv_abiertas).sort((a, b) => b.desv_abiertas - a.desv_abiertas || b.registros - a.registros).slice(0, 10);
  return (
    <div className="grid gap-4">
      <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
        <Kpi titulo="Llenados esta semana" valor={d.registros.length} nota={`${new Set(d.registros.map((r) => r.persona)).size} personas`} />
        <Kpi titulo="Cumplimiento de ítems" valor={totC + totNC ? `${Math.round((totC / (totC + totNC)) * 100)}%` : '—'} nota={`${totNC} no cumple`} tono="oro" />
        <Kpi titulo="Desviaciones abiertas" valor={abiertas.length} nota={`${vencidas} vencidas`} tono={vencidas ? 'mal' : ''} />
        <Kpi titulo="Levantadas a tiempo" valor={levantadas.length ? `${Math.round((aTiempo / levantadas.length) * 100)}%` : '—'} nota={`${levantadas.length} levantadas`} tono="ok" />
        <Kpi titulo="Personas activas" valor={d.personas.filter((p) => p.hechos > 0).length} nota={`de ${d.personas.length} registradas`} />
      </div>
      <div className="grid gap-4 md:grid-cols-3">
        {(['campo', 'lider', 'trabajador'] as Categoria[]).map((c) => {
          const x = porCat(c);
          const { meta, minimo } = cuotaDe(c, d.cuotas);
          return (
            <Panel key={c} titulo={CATEGORIAS[c]} sub={`Cuota: ${c === 'lider' ? `${minimo} a ${meta}` : meta} por semana`}>
              <p className="titulo-osw text-4xl">
                {x.cumplen}
                <span className="text-xl text-mut"> / {x.total} cumplen</span>
              </p>
              <div className="mt-2 h-3 overflow-hidden rounded-full bg-[#eee6d6]">
                <div className="h-full bg-ok" style={{ width: `${x.total ? (x.cumplen / x.total) * 100 : 0}%` }} />
              </div>
              <p className="mt-2 text-sm font-semibold text-mut">
                {x.activos} con al menos un llenado · {x.llenados} llenados en total
              </p>
              <button onClick={() => irA('personas')} className="mt-2 text-sm font-bold text-oro3 underline">
                Ver quiénes faltan →
              </button>
            </Panel>
          );
        })}
      </div>
      <div className="grid gap-4 md:grid-cols-2">
        <Panel titulo="Llenados por módulo" sub="Esta semana">
          <div className="grid gap-2">
            {modulos.map((m) => (
              <BarraValor key={m} etiqueta={MODULOS[m].nombre} valor={d.modulos[m] ?? 0} max={maxMod} titulo={`${MODULOS[m].nombre}: ${d.modulos[m] ?? 0}`} />
            ))}
          </div>
        </Panel>
        <Panel titulo="Llenados por día" sub="Lunes a domingo">
          {d.por_dia.length ? (
            <div className="grid gap-2">
              {d.por_dia.map((x) => (
                <BarraValor
                  key={x.fecha}
                  etiqueta={new Date(x.fecha + 'T12:00').toLocaleDateString('es-PE', { weekday: 'long', day: '2-digit' })}
                  valor={x.n}
                  max={maxDia}
                  titulo={`${x.fecha}: ${x.n}`}
                />
              ))}
            </div>
          ) : (
            <Vacio>Aún no hay llenados esta semana.</Vacio>
          )}
        </Panel>
      </div>
      <Panel titulo="Áreas" sub="Con actividad o desviaciones abiertas">
        {areasTop.length ? (
          <Tabla cab={['Área', 'Llenados', 'Ítems cumple', 'No cumple', 'Desv. abiertas', 'Vencidas']}>
            {areasTop.map((a) => (
              <tr key={a.codigo} className="border-b border-linea">
                <td className="py-2 pr-2 font-semibold">{a.nombre}</td>
                <td>{a.registros}</td>
                <td>{a.cumple}</td>
                <td>{a.no_cumple}</td>
                <td>{a.desv_abiertas}</td>
                <td className={a.desv_vencidas ? 'font-extrabold text-mal' : ''}>{a.desv_vencidas}</td>
              </tr>
            ))}
          </Tabla>
        ) : (
          <Vacio>Sin actividad esta semana.</Vacio>
        )}
      </Panel>
      {d.tendencia.length > 1 && (
        <Panel titulo="Últimas semanas" sub="Llenados y personas que llenaron">
          <Tabla cab={['Semana', 'Llenados', 'Personas']}>
            {d.tendencia.map((t) => (
              <tr key={t.semana} className="border-b border-linea">
                <td className="py-1.5">{t.semana}</td>
                <td>{t.registros}</td>
                <td>{t.personas}</td>
              </tr>
            ))}
          </Tabla>
        </Panel>
      )}
    </div>
  );
}

// ── Personas ──────────────────────────────────────────────────────────────────
function Personas({ d }: { d: Datos }) {
  const [cat, setCat] = useState<Categoria | 'todas'>('todas');
  const [q, setQ] = useState('');
  const [soloFaltan, setSoloFaltan] = useState(false);
  const lista = d.personas.filter(
    (p) =>
      (cat === 'todas' || p.categoria === cat) &&
      (!q || `${p.nombre} ${p.cargo} ${p.area}`.toLowerCase().includes(q.toLowerCase())) &&
      (!soloFaltan || semaforoCuota(p.hechos, p.categoria, d.cuotas) !== 'verde'),
  );
  const exportar = () =>
    exportarTabla(
      `cumplimiento_${d.semana}.xlsx`,
      d.semana,
      ['Persona', 'Cargo', 'Categoría', 'Área', 'Llenados', 'Cuota', 'Estado', 'Módulos hechos', 'Último llenado', 'Desv. abiertas', 'Desv. vencidas'],
      lista.map((p) => [
        p.nombre,
        p.cargo,
        CATEGORIAS[p.categoria],
        p.area,
        p.hechos,
        cuotaDe(p.categoria, d.cuotas).meta,
        SEM[semaforoCuota(p.hechos, p.categoria, d.cuotas)][1],
        p.modulos.map(nombreMod).join(', '),
        fh(p.ultimo),
        p.desv_abiertas,
        p.desv_vencidas,
      ]),
    );
  return (
    <Panel titulo="Cuotas por persona" sub={`Semana ${d.semana}: supervisión de campo ${d.cuotas.campo}, líderes ${d.cuotas.lider_min}–${d.cuotas.lider}, trabajadores ${d.cuotas.trabajador}`}>
      <div className="mb-3 flex flex-wrap items-center gap-2">
        {(['todas', 'campo', 'lider', 'trabajador'] as const).map((c) => (
          <Chip key={c} activo={cat === c} onClick={() => setCat(c)}>
            {c === 'todas' ? 'Todas' : CATEGORIAS[c]}
          </Chip>
        ))}
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar persona, cargo o área" className="!w-64 !py-2" />
        <label className="flex items-center gap-2 text-sm font-bold">
          <input type="checkbox" className="!w-auto" checked={soloFaltan} onChange={(e) => setSoloFaltan(e.target.checked)} /> Solo los que faltan
        </label>
        <button onClick={exportar} className="ml-auto rounded-xl border-2 border-linea bg-white px-3 py-2 text-sm font-bold">
          ⬇ Excel
        </button>
      </div>
      {lista.length ? (
        <Tabla cab={['Persona', 'Cargo', 'Llenados', 'Estado', 'Módulos', 'Último', 'Desv.']}>
          {lista.map((p) => {
            const meta = cuotaDe(p.categoria, d.cuotas).meta;
            return (
              <tr key={p.id} className="border-b border-linea align-top">
                <td className="py-2 pr-2">
                  <b>{p.nombre}</b>
                  <div className="text-xs text-mut">{p.area}</div>
                </td>
                <td className="pr-2 text-sm">
                  {p.cargo ?? '—'}
                  <div className="text-xs text-mut">{CATEGORIAS[p.categoria]}</div>
                </td>
                <td className="pr-2 font-bold">
                  {p.hechos} / {meta}
                </td>
                <td className="pr-2">
                  <Estado s={semaforoCuota(p.hechos, p.categoria, d.cuotas)} />
                </td>
                <td className="pr-2">
                  <div className="flex flex-wrap gap-1">
                    {modulosDe(p.categoria).map((m) => (
                      <span key={m} className={`rounded px-1.5 py-0.5 text-xs font-bold ${p.modulos.includes(m) ? 'bg-ok-suave text-ok' : 'bg-arena text-mut'}`}>
                        {p.modulos.includes(m) ? '✓' : '·'} {MODULOS[m].corto}
                      </span>
                    ))}
                  </div>
                </td>
                <td className="pr-2 text-sm">{fh(p.ultimo)}</td>
                <td className="text-sm">
                  {p.desv_abiertas}
                  {p.desv_vencidas > 0 && <span className="ml-1 font-extrabold text-mal">({p.desv_vencidas} venc.)</span>}
                </td>
              </tr>
            );
          })}
        </Tabla>
      ) : (
        <Vacio>Nadie con esos filtros.</Vacio>
      )}
    </Panel>
  );
}

// ── Desviaciones ──────────────────────────────────────────────────────────────
function Foto({ url, etiqueta }: { url?: string; etiqueta: string }) {
  if (!url) return <div className="grid h-28 w-28 place-items-center rounded-lg bg-arena text-center text-xs font-semibold text-mut">{etiqueta}</div>;
  return (
    <a href={url} target="_blank" rel="noreferrer">
      <img src={url} alt={etiqueta} className="h-28 w-28 rounded-lg border border-linea object-cover" />
    </a>
  );
}

function Desviaciones({ d, sesion, onRegistro }: { d: Datos; sesion: Sesion; onRegistro: (u: string) => void }) {
  const [filtro, setFiltro] = useState<'abiertas' | 'vencidas' | 'levantadas' | 'todas'>('abiertas');
  const [urls, setUrls] = useState<Record<string, string>>({});
  const lista = d.desviaciones.filter((x) =>
    filtro === 'todas' ? true : filtro === 'abiertas' ? x.estado === 'abierta' : filtro === 'vencidas' ? x.vencida : x.estado === 'levantada',
  );
  const visibles = lista.slice(0, 40);
  useEffect(() => {
    const paths = visibles.flatMap((x) => [x.foto_subida ? x.foto_path : null, x.levantamiento_foto_subida ? x.levantamiento_foto_path : null]).filter((p): p is string => !!p && !urls[p]);
    if (paths.length) fotosPanel(sesion, paths).then((u) => setUrls((x) => ({ ...x, ...u }))).catch(() => undefined);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filtro, d]);
  const exportar = () =>
    exportarTabla(
      `desviaciones_${d.semana}.xlsx`,
      'Desviaciones',
      ['Estado', 'Área', 'Módulo', 'Ítem', 'Descripción', 'Criticidad', 'Reportó', 'Registrada', 'Plazo', 'Levantada', 'Fuera de plazo', 'Cómo se levantó'],
      lista.map((x) => [
        x.estado === 'abierta' ? (x.vencida ? 'VENCIDA' : 'Abierta') : 'Levantada',
        x.area,
        nombreMod(x.modulo),
        x.item_texto,
        x.descripcion,
        x.criticidad,
        x.persona,
        fh(x.creado_en),
        fh(x.plazo),
        fh(x.levantado_en),
        x.levantada_fuera_de_plazo ? 'Sí' : '',
        x.levantamiento_desc,
      ]),
    );
  const n = (f: typeof filtro) =>
    d.desviaciones.filter((x) => (f === 'todas' ? true : f === 'abiertas' ? x.estado === 'abierta' : f === 'vencidas' ? x.vencida : x.estado === 'levantada')).length;
  return (
    <Panel titulo="Desviaciones" sub="Abiertas de cualquier fecha y todas las registradas desde la semana anterior. Plazo máximo: 24 h críticas, 48 h el resto.">
      <div className="mb-3 flex flex-wrap gap-2">
        {(['abiertas', 'vencidas', 'levantadas', 'todas'] as const).map((f) => (
          <Chip key={f} activo={filtro === f} onClick={() => setFiltro(f)}>
            {f[0].toUpperCase() + f.slice(1)} ({n(f)})
          </Chip>
        ))}
        <button onClick={exportar} className="ml-auto rounded-xl border-2 border-linea bg-white px-3 py-2 text-sm font-bold">
          ⬇ Excel
        </button>
      </div>
      {!lista.length && <Vacio>No hay desviaciones en este filtro.</Vacio>}
      <div className="grid gap-3">
        {visibles.map((x: DesviacionV3) => (
          <div key={x.id} className={`rounded-xl border-2 bg-white p-3 ${x.vencida ? 'border-mal' : 'border-linea'}`}>
            <div className="flex flex-wrap items-center gap-2 text-xs font-bold uppercase">
              <span className={`rounded px-2 py-0.5 text-white ${x.estado === 'levantada' ? 'bg-ok' : x.vencida ? 'bg-mal' : 'bg-tinta'}`}>
                {x.estado === 'levantada' ? (x.levantada_fuera_de_plazo ? 'Levantada fuera de plazo' : 'Levantada a tiempo') : x.vencida ? 'Vencida' : 'Abierta'}
              </span>
              <span className="text-oro3">{nombreMod(x.modulo)}</span>
              <span className="text-mut">{x.area}</span>
              <span className={x.criticidad === 'alta' ? 'text-mal' : 'text-mut'}>{x.criticidad === 'alta' ? '● Crítica' : x.criticidad}</span>
            </div>
            <div className="mt-2 flex flex-wrap gap-3">
              <Foto url={urls[x.foto_path]} etiqueta={x.foto_subida ? 'Cargando…' : 'Foto aún no sincronizada'} />
              {x.estado === 'levantada' && (
                <Foto url={x.levantamiento_foto_path ? urls[x.levantamiento_foto_path] : undefined} etiqueta={x.levantamiento_foto_subida ? 'Cargando…' : 'Foto pendiente'} />
              )}
              <div className="min-w-60 flex-1">
                <p className="font-extrabold">{x.item_texto}</p>
                <p className="text-sm">{x.descripcion}</p>
                <p className="mt-1 text-xs font-semibold text-mut">
                  Reportó {x.persona} · {fh(x.creado_en)} · plazo {fh(x.plazo)}
                </p>
                {x.estado === 'levantada' && (
                  <p className="mt-1 text-sm text-ok">
                    <b>Levantamiento ({fh(x.levantado_en)}):</b> {x.levantamiento_desc}
                  </p>
                )}
                <button onClick={() => onRegistro(x.registro_uuid)} className="mt-1 text-sm font-bold text-oro3 underline">
                  Ver registro completo
                </button>
              </div>
            </div>
          </div>
        ))}
      </div>
      {lista.length > visibles.length && <p className="mt-3 text-sm text-mut">Mostrando 40 de {lista.length}. Descarga el Excel para ver todas.</p>}
    </Panel>
  );
}

// ── Registros ─────────────────────────────────────────────────────────────────
function Registros({ d, onRegistro }: { d: Datos; onRegistro: (u: string) => void }) {
  const [mod, setMod] = useState<string>('todos');
  const lista = d.registros.filter((r) => mod === 'todos' || r.modulo === mod);
  return (
    <Panel titulo="Registros de la semana" sub="Hora en que se empezó y terminó de llenar (del celular) y hora en que llegó al servidor">
      <div className="mb-3 flex flex-wrap gap-2">
        {['todos', 'OL', 'INSP', 'VEO', 'IP', 'EPP', 'IPERC'].map((m) => (
          <Chip key={m} activo={mod === m} onClick={() => setMod(m)}>
            {m === 'todos' ? 'Todos' : MODULOS[m as Modulo].corto}
          </Chip>
        ))}
        <button
          onClick={() =>
            exportarTabla(
              `registros_${d.semana}.xlsx`,
              'Registros',
              ['Persona', 'Cargo', 'Área', 'Módulo', 'Inicio', 'Fin', 'Duración', 'Recibido', 'Cumple', 'No cumple', 'N/A', 'Cuestionario %'],
              lista.map((r) => [r.persona, r.cargo, r.area, nombreMod(r.modulo), fh(r.iniciado_en), fh(r.terminado_en), dur(r.segundos), fh(r.recibido_en), r.cumple, r.no_cumple, r.no_aplica, r.puntaje_quiz]),
            )
          }
          className="ml-auto rounded-xl border-2 border-linea bg-white px-3 py-2 text-sm font-bold"
        >
          ⬇ Excel
        </button>
      </div>
      {lista.length ? (
        <Tabla cab={['Persona', 'Área', 'Módulo', 'Inicio → fin', 'Resultado', '']}>
          {lista.map((r) => (
            <tr key={r.uuid} className="border-b border-linea">
              <td className="py-2 pr-2">
                <b>{r.persona}</b>
                <div className="text-xs text-mut">{r.cargo}</div>
              </td>
              <td className="pr-2 text-sm">{r.area}</td>
              <td className="pr-2 text-sm font-bold">{nombreMod(r.modulo)}</td>
              <td className="pr-2 text-sm">
                {fh(r.iniciado_en)} → {new Date(r.terminado_en).toLocaleTimeString('es-PE', { hour: '2-digit', minute: '2-digit' })}
                <div className={`text-xs ${r.segundos < 60 ? 'font-bold text-mal' : 'text-mut'}`}>{dur(r.segundos)}{r.segundos < 60 ? ' · muy rápido' : ''}</div>
              </td>
              <td className="pr-2 text-sm">
                {r.modulo === 'IP' || r.modulo === 'IPERC' ? `${r.total_items} peligro(s)` : `${r.cumple} C · ${r.no_cumple} NC · ${r.no_aplica} N/A`}
                {r.puntaje_quiz != null && <div className="text-xs font-bold">Cuestionario {r.puntaje_quiz}%</div>}
              </td>
              <td>
                <button onClick={() => onRegistro(r.uuid)} className="font-bold text-oro3 underline">
                  Ver
                </button>
              </td>
            </tr>
          ))}
        </Tabla>
      ) : (
        <Vacio>Sin registros.</Vacio>
      )}
    </Panel>
  );
}

// ── Peligros para el IPERC de línea base ──────────────────────────────────────
function Peligros({ sesion, onError }: { sesion: Sesion; onError: (e: unknown) => void }) {
  const [dias, setDias] = useState(30);
  const [lista, setLista] = useState<PeligroAgregado[] | null>(null);
  useEffect(() => {
    setLista(null);
    const desde = new Date(Date.now() - dias * 86_400_000 - 5 * 3_600_000).toISOString().slice(0, 10);
    peligrosV3(sesion, desde).then(setLista).catch(onError);
  }, [dias, sesion, onError]);
  const exportar = () => {
    if (!lista) return;
    const hoy = new Date(Date.now() - 5 * 3_600_000).toISOString().slice(0, 10);
    const desde = new Date(Date.now() - dias * 86_400_000 - 5 * 3_600_000).toISOString().slice(0, 10);
    return exportarLineaBase(
      lista.map((p) => ({
        area: p.area,
        actividad: p.actividades,
        peligro: p.peligro,
        riesgos: p.riesgos,
        nivel: p.peor_nivel,
        controles: p.controles,
        residual: p.residual,
        veces: p.veces,
        fuente: p.fuentes.map((f) => (f === 'IP' ? 'IP supervisión' : 'IPERC continuo')).join(', '),
      })),
      { desde, hasta: hoy },
    );
  };
  return (
    <Panel titulo="Peligros reportados en campo" sub="Del módulo IP (supervisión) y de los IPERC continuos (trabajadores), agrupados por área: insumo para actualizar el IPERC de línea base">
      <div className="mb-3 flex flex-wrap gap-2">
        {[7, 30, 90, 365].map((n) => (
          <Chip key={n} activo={dias === n} onClick={() => setDias(n)}>
            Últimos {n} días
          </Chip>
        ))}
        <button onClick={exportar} disabled={!lista?.length} className="ml-auto rounded-xl border-2 border-linea bg-white px-3 py-2 text-sm font-bold disabled:opacity-40">
          ⬇ Excel formato IPERC línea base
        </button>
      </div>
      {!lista ? (
        <Vacio>Cargando…</Vacio>
      ) : !lista.length ? (
        <Vacio>Aún no hay peligros reportados en este periodo.</Vacio>
      ) : (
        <Tabla cab={['Área', 'Peligro', 'Riesgo', 'Nivel', 'Controles', 'Veces']}>
          {lista.map((p) => (
            <tr key={`${p.area_codigo}-${p.peligro}`} className="border-b border-linea align-top">
              <td className="py-2 pr-2 text-sm font-semibold">{p.area}</td>
              <td className="pr-2 font-bold">{p.peligro}</td>
              <td className="pr-2 text-sm">{p.riesgos ?? '—'}</td>
              <td className="pr-2 text-sm font-bold">
                {p.peor_nivel ?? '—'} {claseRiesgo(p.peor_nivel) && <span className="text-xs">({claseRiesgo(p.peor_nivel)})</span>}
              </td>
              <td className="pr-2 text-sm">{p.controles ?? '—'}</td>
              <td className="text-sm">
                {p.veces} · {p.personas} pers.
              </td>
            </tr>
          ))}
        </Tabla>
      )}
    </Panel>
  );
}

// ── Detalle de un registro ────────────────────────────────────────────────────
function Detalle({ uuid, sesion, onCerrar, onError }: { uuid: string; sesion: Sesion; onCerrar: () => void; onError: (e: unknown) => void }) {
  const [r, setR] = useState<DetalleRegistroV3 | null>(null);
  const [urls, setUrls] = useState<Record<string, string>>({});
  useEffect(() => {
    registroV3(sesion, uuid)
      .then(async (x) => {
        setR(x);
        const paths = [...x.fotos.filter((f) => f.subida).map((f) => f.path), ...x.desviaciones.flatMap((d) => [d.foto_path, d.levantamiento_foto_path].filter((p): p is string => !!p))];
        setUrls(await fotosPanel(sesion, [...new Set(paths)]).catch(() => ({})));
      })
      .catch(onError);
  }, [uuid, sesion, onError]);
  const urlFoto = (id?: string | null) => {
    const f = r?.fotos.find((x) => x.id === id);
    return f ? urls[f.path] : undefined;
  };
  const datos = (r?.datos ?? {}) as Record<string, unknown>;
  const respuestas = (datos.respuestas as { codigo: string; texto: string; valor: string }[] | undefined) ?? [];
  const iperc = r?.modulo === 'IPERC' ? (datos as unknown as IpercContinuo & { foto_id: string }) : null;
  const filasIP = r?.modulo === 'IP' ? ((datos.filas as { peligro: string; riesgo: string; controles: string; foto_id: string | null; desviacion: boolean }[]) ?? []) : [];
  const quiz = datos.cuestionario as { p: string; opciones: string[]; correcta: number; elegida: number }[] | null | undefined;
  const proc = datos.procedimiento as { codigo: string; nombre: string; foto_id?: string } | string | null | undefined;

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-black/50 p-4 print:static print:bg-white print:p-0" onClick={onCerrar}>
      <div className="mx-auto max-w-4xl rounded-2xl bg-papel p-5 print:max-w-none print:rounded-none" onClick={(e) => e.stopPropagation()}>
        {!r ? (
          <Vacio>Cargando…</Vacio>
        ) : (
          <>
            <div className="flex items-start gap-3 print:hidden">
              <div>
                <p className="text-xs font-bold uppercase text-oro3">{r.area}</p>
                <h2 className="titulo-osw text-3xl">{nombreMod(r.modulo)}</h2>
                <p className="font-semibold">
                  {r.persona} · {r.cargo ?? CATEGORIAS[r.categoria as Categoria]}
                </p>
              </div>
              <button onClick={onCerrar} className="ml-auto rounded-xl bg-arena px-3 py-2 font-bold">
                Cerrar ✕
              </button>
            </div>
            <div className="mt-3 grid grid-cols-2 gap-2 text-sm md:grid-cols-4 print:hidden">
              <Dato t="Empezó a llenar" v={fh(r.iniciado_en)} />
              <Dato t="Terminó" v={fh(r.terminado_en)} />
              <Dato t="Llegó al servidor" v={fh(r.recibido_en)} />
              <Dato t="Ubicación" v={r.gps ? `${r.gps.lat.toFixed(5)}, ${r.gps.lng.toFixed(5)} (±${r.gps.precision_m} m)` : 'Sin GPS'} />
            </div>

            {iperc && (
              <IpercVista i={iperc} foto={urlFoto(iperc.foto_id)} onExcel={() => exportarIperc(iperc, { persona: r.persona, area: r.area, uuid: r.uuid })} />
            )}

            {typeof datos.tarea === 'string' && datos.tarea && (
              <p className="mt-4 print:hidden">
                <b>Tarea:</b> {datos.tarea as string}
                {typeof datos.observado === 'string' && <> · <b>Observado:</b> {datos.observado}</>}
              </p>
            )}
            {proc && (
              <div className="mt-2 flex items-center gap-3 print:hidden">
                {typeof proc === 'object' && proc.foto_id && <Foto url={urlFoto(proc.foto_id)} etiqueta="Procedimiento" />}
                <p>
                  <b>Procedimiento:</b> {typeof proc === 'string' ? proc : `${proc.codigo} · ${proc.nombre}`}
                </p>
              </div>
            )}
            {respuestas.length > 0 && (
              <div className="mt-4 print:hidden">
                <Tabla cab={['#', 'Ítem', 'Resultado']}>
                  {respuestas.map((x, i) => (
                    <tr key={x.codigo} className="border-b border-linea">
                      <td className="py-1.5 pr-2 text-sm">{i + 1}</td>
                      <td className="pr-2 text-sm">{x.texto}</td>
                      <td className={`text-sm font-extrabold ${x.valor === 'NC' ? 'text-mal' : x.valor === 'C' ? 'text-ok' : 'text-mut'}`}>
                        {x.valor === 'C' ? 'Cumple' : x.valor === 'NC' ? 'No cumple' : 'N/A'}
                      </td>
                    </tr>
                  ))}
                </Tabla>
              </div>
            )}
            {filasIP.length > 0 && (
              <div className="mt-4">
                <Tabla cab={['Peligro', 'Riesgo', 'Controles', 'Foto']}>
                  {filasIP.map((f, i) => (
                    <tr key={i} className="border-b border-linea align-top">
                      <td className="py-2 pr-2 font-bold">
                        {f.peligro}
                        {f.desviacion && <div className="text-xs font-extrabold text-mal">Desviación</div>}
                      </td>
                      <td className="pr-2 text-sm">{f.riesgo || '—'}</td>
                      <td className="pr-2 text-sm">{f.controles}</td>
                      <td>{f.foto_id && <Foto url={urlFoto(f.foto_id)} etiqueta="Foto" />}</td>
                    </tr>
                  ))}
                </Tabla>
              </div>
            )}
            {quiz && quiz.length > 0 && (
              <div className="mt-4 print:hidden">
                <p className="titulo-osw text-xl">Cuestionario: {r.puntaje_quiz}%</p>
                {quiz.map((q, i) => (
                  <p key={i} className="mt-1 text-sm">
                    {q.elegida === q.correcta ? '✅' : '❌'} {q.p} → <b>{q.opciones[q.elegida]}</b>
                    {q.elegida !== q.correcta && <span className="text-mut"> (correcta: {q.opciones[q.correcta]})</span>}
                  </p>
                ))}
              </div>
            )}
            {r.desviaciones.length > 0 && (
              <div className="mt-4 print:hidden">
                <p className="titulo-osw text-xl">Desviaciones</p>
                {r.desviaciones.map((x) => (
                  <div key={x.id} className="mt-2 flex flex-wrap gap-3 rounded-xl border border-linea bg-white p-3">
                    <Foto url={urls[x.foto_path]} etiqueta="Desviación" />
                    {x.levantamiento_foto_path && <Foto url={urls[x.levantamiento_foto_path]} etiqueta="Levantamiento" />}
                    <div className="min-w-60 flex-1 text-sm">
                      <b>{x.item_texto}</b>
                      <p>{x.descripcion}</p>
                      <p className="text-xs text-mut">Plazo {fh(x.plazo)} · {x.estado === 'levantada' ? `levantada ${fh(x.levantado_en)}: ${x.levantamiento_desc}` : 'abierta'}</p>
                    </div>
                  </div>
                ))}
              </div>
            )}
            {typeof datos.observaciones === 'string' && <p className="mt-3 text-sm print:hidden"><b>Observaciones:</b> {datos.observaciones}</p>}
          </>
        )}
      </div>
    </div>
  );
}

function Dato({ t, v }: { t: string; v: ReactNode }) {
  return (
    <div className="rounded-xl bg-arena px-3 py-2">
      <small className="block text-[11px] font-bold uppercase text-mut">{t}</small>
      <b>{v}</b>
    </div>
  );
}

/** IPERC continuo con el mismo formato del papel (COF-DGG05) + foto original; se imprime o guarda como PDF */
function IpercVista({ i, foto, onExcel }: { i: IpercContinuo; foto?: string; onExcel: () => void }) {
  const AMA = 'bg-[#f2b705]';
  const c = 'border border-tinta px-2 py-1';
  const Clase = ({ n, t }: { n: number | null; t: 'A' | 'M' | 'B' }) => <td className={`${c} w-9 text-center font-bold`}>{claseRiesgo(n) === t ? n : ''}</td>;
  const filas = useMemo(() => [...i.filas, ...Array(Math.max(0, 5 - i.filas.length)).fill(null)], [i.filas]);
  return (
    <div className="mt-4">
      <div className="mb-3 flex flex-wrap gap-2 print:hidden">
        <button onClick={onExcel} className="rounded-xl border-2 border-linea bg-white px-3 py-2 text-sm font-bold">
          ⬇ Excel (formato COF-DGG05)
        </button>
        <button onClick={() => window.print()} className="rounded-xl border-2 border-linea bg-white px-3 py-2 text-sm font-bold">
          🖨 PDF / imprimir
        </button>
      </div>
      <style>{'@media print { @page { size: A4 landscape; margin: 8mm; } body * { visibility: hidden; } .iperc-imprimible, .iperc-imprimible * { visibility: visible; } .iperc-imprimible { position: absolute; inset: 0; } }'}</style>
      <div className="iperc-imprimible bg-white p-2 text-[12px] text-tinta">
        <div className="flex items-end justify-between">
          <span className="text-2xl font-black tracking-wide">ARES</span>
          <span className="text-right text-[10px] font-bold">
            COF-DGG05
            <br />
            VERSIÓN 3
          </span>
        </div>
        <div className="mt-1 bg-tinta py-1 text-center font-extrabold text-white">IPERC CONTINUO</div>
        <table className="mt-1 w-full border-collapse">
          <tbody>
            <tr>
              <td className={`${c} ${AMA} w-28 text-center font-bold`}>FECHA</td>
              <td className={`${c} ${AMA} text-center font-bold`}>LUGAR DE TRABAJO</td>
              <td className={`${c} ${AMA} text-center font-bold`}>APELLIDOS Y NOMBRES</td>
            </tr>
            <tr>
              <td className={`${c} text-center`}>{i.fecha}</td>
              <td className={c}>{i.lugar}</td>
              <td className={c} rowSpan={3}>
                {i.trabajadores.map((t) => (
                  <div key={t} className="border-b border-linea py-0.5 last:border-0">
                    {t}
                  </div>
                ))}
              </td>
            </tr>
            <tr>
              <td className={`${c} ${AMA} text-center font-bold`}>HORA</td>
              <td className={`${c} ${AMA} text-center font-bold`}>ACTIVIDAD A REALIZAR</td>
            </tr>
            <tr>
              <td className={`${c} text-center`}>{i.hora}</td>
              <td className={c}>{i.actividad}</td>
            </tr>
          </tbody>
        </table>
        <table className="mt-1 w-full border-collapse">
          <thead>
            <tr>
              <th className={`${c} ${AMA}`} rowSpan={2}>PELIGRO</th>
              <th className={`${c} ${AMA}`} rowSpan={2}>RIESGO</th>
              <th className={`${c} ${AMA} text-[10px]`} colSpan={3}>EVALUACIÓN DE RIESGO</th>
              <th className={`${c} ${AMA}`} rowSpan={2}>MEDIDAS DE CONTROL A IMPLEMENTAR</th>
              <th className={`${c} ${AMA} text-[10px]`} colSpan={3}>RIESGO RESIDUAL</th>
            </tr>
            <tr>
              {['A', 'M', 'B', 'A', 'M', 'B'].map((t, k) => (
                <th key={k} className={`${c} text-white ${t === 'A' ? 'bg-[#c0392b]' : t === 'M' ? 'bg-[#f2b705]' : 'bg-[#2e8b57]'}`}>
                  {t}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {filas.map((f, k) => (
              <tr key={k} className="h-8">
                <td className={c}>{f?.peligro}</td>
                <td className={c}>{f?.riesgo}</td>
                <Clase n={f?.nivel ?? null} t="A" />
                <Clase n={f?.nivel ?? null} t="M" />
                <Clase n={f?.nivel ?? null} t="B" />
                <td className={c}>{f?.controles}</td>
                <Clase n={f?.residual ?? null} t="A" />
                <Clase n={f?.residual ?? null} t="M" />
                <Clase n={f?.residual ?? null} t="B" />
              </tr>
            ))}
          </tbody>
        </table>
        <p className="mt-1 font-bold">SECUENCIA PARA CONTROLAR EL PELIGRO Y REDUCIR EL RIESGO DE LA ACTIVIDAD</p>
        {i.secuencia.map((s, k) => (
          <p key={k} className="border-b border-linea">
            {k + 1}.- {s}
          </p>
        ))}
        <p className="mt-1 font-bold">DATOS DE LOS SUPERVISORES</p>
        <table className="w-full border-collapse">
          <tbody>
            <tr>
              <td className={`${c} ${AMA} w-20 text-center font-bold`}>HORA</td>
              <td className={`${c} ${AMA} text-center font-bold`}>NOMBRE SUPERVISOR</td>
              <td className={`${c} ${AMA} text-center font-bold`}>MEDIDA CORRECTIVA</td>
            </tr>
            <tr>
              <td className={`${c} text-center`}>{i.supervisor.hora}</td>
              <td className={c}>{i.supervisor.nombre}</td>
              <td className={c}>{i.supervisor.medida}</td>
            </tr>
          </tbody>
        </table>
        {foto && (
          <div className="mt-3 break-before-page">
            <p className="text-[10px] font-bold text-mut">Foto del formato físico llenado en campo</p>
            <img src={foto} alt="IPERC físico" className="mt-1 max-h-[160mm] rounded border border-linea" />
          </div>
        )}
      </div>
    </div>
  );
}
