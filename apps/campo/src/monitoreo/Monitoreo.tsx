import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { fechaLima } from '@ds024/core';
import { EN_DESARROLLO } from '../config';
import { recurso } from '../ui';
import { ErrorMonitoreo, ingresar, resumen, salir, sesionGuardada, type Resumen, type Sesion } from './api';
import { GeneradorQR } from './GeneradorQR';
import { PanelV3 } from './PanelV3';

const TIPO_ALERTA: Record<string, string> = {
  autorizacion_invalida: 'Autorización inválida o vencida (T3)',
  llenado_rapido: 'Checklist llenado demasiado rápido',
  reloj_desfasado: 'Reloj del celular desfasado',
  foto_repetida: 'Foto repetida',
  iperc_no_coincide: 'IPERC revisados ≠ IPERC enviados',
  charla_no_coincide: 'Asistentes de charla sin checklist',
  supervisor_sin_registro: 'Supervisor sin registro',
};

const pct = (c: number, n: number) => (c + n === 0 ? null : Math.round((c / (c + n)) * 100));
const hora = (iso: string) => new Date(iso).toLocaleString('es-PE', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });

export function Franja() {
  if (!EN_DESARROLLO) return null;
  return (
    <div className="bg-oro px-3 py-1.5 text-center text-sm font-extrabold text-tinta">Módulo en desarrollo – los datos pueden ser de prueba</div>
  );
}

export function Hero({ children, derecha }: { children: ReactNode; derecha?: ReactNode }) {
  return (
    <header className="relative overflow-hidden bg-[radial-gradient(120%_140%_at_85%_-20%,#3b3427_0%,#1a1917_55%)] px-5 pb-20 pt-5 text-white">
      <div className="pointer-events-none absolute -bottom-16 -right-16 h-56 w-56 rounded-full border-[28px] border-oro/15" />
      <div className="relative mx-auto flex max-w-6xl items-center gap-3">
        <img src={recurso('img/logo-hochschild-blanco.png')} alt="Hochschild Mining" className="h-11" />
        <span className="rounded-full border border-oro/40 bg-oro/20 px-3 py-1 text-xs font-bold uppercase tracking-wider text-oro2">Monitoreo</span>
        <div className="ml-auto">{derecha}</div>
      </div>
      <div className="relative mx-auto max-w-6xl">{children}</div>
    </header>
  );
}

export function Monitoreo() {
  const [sesion, setSesion] = useState<Sesion | null>(() => sesionGuardada());
  const [vista, setVista] = useState<'tablero' | 'qr'>(() => (location.hash === '#qr' ? 'qr' : 'tablero'));
  const cambiar = (v: 'tablero' | 'qr') => {
    history.replaceState(null, '', v === 'qr' ? '#qr' : location.pathname + location.search);
    setVista(v);
  };
  if (!sesion) return <Login onEntrar={setSesion} />;
  return vista === 'qr' ? (
    <GeneradorQR sesion={sesion} onVolver={() => cambiar('tablero')} onSalir={() => setSesion(null)} />
  ) : (
    <PanelV3 sesion={sesion} onSalir={() => setSesion(null)} onQR={() => cambiar('qr')} />
  );
}

function Login({ onEntrar }: { onEntrar: (s: Sesion) => void }) {
  const [correo, setCorreo] = useState('');
  const [clave, setClave] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);

  const enviar = async (e: React.FormEvent) => {
    e.preventDefault();
    setOcupado(true);
    setError(null);
    try {
      onEntrar(await ingresar(correo, clave));
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setOcupado(false);
      setClave('');
    }
  };

  return (
    <>
      <Franja />
      <Hero>
        <h1 className="titulo-osw mt-7 text-4xl leading-none">
          Cumplimiento <span className="text-oro">DS 024</span>
        </h1>
        <p className="mt-2 font-semibold text-[#d8d2c4]">Monitoreo de checklists QR · Art. 38 y 44 · Cuenta de Seguridad Industrial</p>
      </Hero>
      <main className="relative z-10 mx-auto -mt-14 max-w-md px-4 pb-16">
        <form onSubmit={enviar} className="rounded-2xl border border-linea bg-papel p-5 shadow-[0_10px_30px_-12px_rgba(26,25,23,.35)]">
          <label className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-oro3" htmlFor="correo">
            Correo
          </label>
          <input id="correo" type="email" autoComplete="username" placeholder="cuenta@gmail.com" value={correo} onChange={(e) => setCorreo(e.target.value)} />
          <label className="mb-1.5 mt-3 block text-xs font-bold uppercase tracking-wider text-oro3" htmlFor="clave">
            Contraseña
          </label>
          <input id="clave" type="password" autoComplete="current-password" placeholder="••••••••" value={clave} onChange={(e) => setClave(e.target.value)} />
          {error && <p className="mt-3 rounded-xl border-2 border-mal bg-mal-suave p-3 text-sm font-bold text-mal">{error}</p>}
          <button
            disabled={ocupado || !correo || !clave}
            className="mt-4 min-h-13 w-full rounded-xl bg-gradient-to-b from-[#d9b866] to-oro px-4 py-3 text-lg font-extrabold text-tinta disabled:opacity-50"
          >
            {ocupado ? 'Validando…' : 'Ingresar'}
          </button>
          <p className="mt-3 text-sm font-semibold text-mut">Usa la misma cuenta del Panel de Evaluaciones.</p>
        </form>
      </main>
    </>
  );
}

// Tablero de la versión anterior (obligaciones Art. 38/44); se conserva por si se necesita consultar
export function Tablero({ sesion, onSalir, onQR }: { sesion: Sesion; onSalir: () => void; onQR: () => void }) {
  const hoy = fechaLima();
  const [desde, setDesde] = useState(hoy);
  const [hasta, setHasta] = useState(hoy);
  const [datos, setDatos] = useState<Resumen | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [cargando, setCargando] = useState(false);

  const cargar = useCallback(async () => {
    setCargando(true);
    setError(null);
    try {
      setDatos(await resumen(sesion, desde, hasta));
    } catch (e) {
      if (e instanceof ErrorMonitoreo && e.sesionVencida) {
        await salir(sesion);
        onSalir();
        return;
      }
      setError((e as Error).message);
    } finally {
      setCargando(false);
    }
  }, [sesion, desde, hasta, onSalir]);

  useEffect(() => {
    void cargar();
  }, [cargar]);

  useEffect(() => {
    const t = setInterval(() => void cargar(), 60_000);
    return () => clearInterval(t);
  }, [cargar]);

  const rango = (dias: number) => {
    const d = new Date(Date.now() - 5 * 3600_000 - dias * 86_400_000).toISOString().slice(0, 10);
    setDesde(d);
    setHasta(hoy);
  };

  const k = datos?.kpis;
  const general = k ? pct(k.cumple, k.no_cumple) : null;

  return (
    <div className="min-h-screen bg-arena">
      <Franja />
      <Hero
        derecha={
          <div className="flex items-center gap-3">
            <span className="hidden text-sm font-semibold text-[#bdb6a6] sm:inline">{sesion.email}</span>
            <button onClick={onQR} className="rounded-xl bg-gradient-to-b from-[#d9b866] to-oro px-3 py-2 text-sm font-extrabold text-tinta">
              ▦ Generar QR
            </button>
            <button
              onClick={async () => {
                await salir(sesion);
                onSalir();
              }}
              className="rounded-xl bg-white/10 px-3 py-2 text-sm font-bold text-[#d8d2c4] hover:bg-white/20"
            >
              Cerrar sesión
            </button>
          </div>
        }
      >
        <h1 className="titulo-osw mt-6 text-4xl leading-none">
          Cumplimiento <span className="text-oro">DS 024</span>
        </h1>
        <p className="mt-2 font-semibold text-[#d8d2c4]">Checklists QR de Supervisores (Art. 38) y Trabajadores (Art. 44)</p>
      </Hero>

      <main className="relative z-10 mx-auto -mt-14 max-w-6xl px-4 pb-16">
        <section className="flex flex-wrap items-end gap-3 rounded-2xl border border-linea bg-papel p-4 shadow-[0_10px_30px_-12px_rgba(26,25,23,.35)]">
          <Campo etiqueta="Desde">
            <input type="date" value={desde} max={hasta} onChange={(e) => setDesde(e.target.value)} className="!py-2.5" />
          </Campo>
          <Campo etiqueta="Hasta">
            <input type="date" value={hasta} min={desde} max={hoy} onChange={(e) => setHasta(e.target.value)} className="!py-2.5" />
          </Campo>
          <div className="flex flex-wrap gap-2">
            <Chip onClick={() => rango(0)} activo={desde === hoy && hasta === hoy}>
              Hoy
            </Chip>
            <Chip onClick={() => rango(6)}>7 días</Chip>
            <Chip onClick={() => rango(29)}>30 días</Chip>
          </div>
          <button onClick={() => void cargar()} className="ml-auto rounded-xl bg-tinta px-4 py-2.5 text-sm font-bold text-white">
            {cargando ? 'Actualizando…' : '↻ Actualizar'}
          </button>
        </section>

        {error && <p className="mt-4 rounded-xl border-2 border-mal bg-mal-suave p-3 font-bold text-mal">{error}</p>}

        {k && datos && (
          <>
            <section className="mt-4 grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-6">
              <Kpi titulo="Cumplimiento" valor={general === null ? '—' : `${general}%`} tono={general === null ? '' : general >= 90 ? 'ok' : general >= 75 ? 'oro' : 'mal'} />
              <Kpi titulo="Registros" valor={k.registros} nota={`${k.personas} personas`} />
              <Kpi titulo="Ítems ❌" valor={k.no_cumple} tono={k.no_cumple ? 'mal' : ''} nota={`${k.cumple} ✅ · ${k.na} N/A`} />
              <Kpi titulo="Hallazgos abiertos" valor={k.hallazgos_abiertos} tono={k.hallazgos_vencidos ? 'mal' : 'oro'} nota={`${k.hallazgos_vencidos} vencidos`} />
              <Kpi titulo="Alertas abiertas" valor={k.alertas_abiertas} tono={k.alertas_abiertas ? 'mal' : ''} />
              <Kpi titulo="Fotos por llegar" valor={k.fotos_pendientes} nota={`${k.reportes_pendientes} reportes sin atender`} />
            </section>

            <div className="mt-4 grid gap-4 lg:grid-cols-2">
              <Panel titulo="Cumplimiento por área" sub="Registros y supervisores con checklist en el periodo">
                <Tabla cab={['Área', 'Registros', 'Cumplimiento', 'Supervisores', 'Colaboradores']}>
                  {datos.por_area.map((a) => {
                    const p = pct(a.cumple, a.no_cumple);
                    return (
                      <tr key={a.codigo} className="border-b border-[#eee6d6]">
                        <td className="py-2 pr-2 font-semibold">
                          {a.nombre}
                          {a.tipo === 'operativa' && <span className="ml-1 text-xs text-mut">(operativa)</span>}
                        </td>
                        <td className="py-2 pr-2 text-center">{a.registros}</td>
                        <td className="w-40 py-2 pr-2">
                          <Barra valor={p} />
                        </td>
                        <td className="py-2 pr-2 text-center">{a.supervisores ? `${a.supervisores_con_registro}/${a.supervisores}` : '—'}</td>
                        <td className="py-2 text-center">{a.colaboradores ? `${a.colaboradores_con_registro}/${a.colaboradores}` : '—'}</td>
                      </tr>
                    );
                  })}
                </Tabla>
              </Panel>

              <Panel titulo="Cumplimiento por obligación" sub="Art. 38 (S1–S7) y Art. 44 (T1–T7)">
                <Tabla cab={['Obligación', 'Art.', '✅', '❌', '%']}>
                  {datos.por_obligacion.map((o) => (
                    <tr key={o.codigo} className="border-b border-[#eee6d6]">
                      <td className="py-2 pr-2">
                        <b className="titulo-osw mr-1.5 text-oro3">{o.codigo}</b>
                        <span className="font-semibold">{o.nombre}</span>
                      </td>
                      <td className="py-2 pr-2 text-sm text-mut">{o.articulo}</td>
                      <td className="py-2 pr-2 text-center">{o.cumple}</td>
                      <td className={`py-2 pr-2 text-center ${o.no_cumple ? 'font-bold text-mal' : ''}`}>{o.no_cumple}</td>
                      <td className="w-32 py-2">
                        <Barra valor={pct(o.cumple, o.no_cumple)} />
                      </td>
                    </tr>
                  ))}
                </Tabla>
              </Panel>

              <Panel titulo="Ítems más incumplidos">
                {datos.incumplidos.length === 0 ? (
                  <Vacio>Sin incumplimientos en el periodo.</Vacio>
                ) : (
                  <ol className="grid gap-2">
                    {datos.incumplidos.map((i) => (
                      <li key={i.item_codigo} className="flex items-start gap-3 rounded-xl bg-arena p-3">
                        <span className="titulo-osw min-w-8 text-2xl text-mal">{i.veces}</span>
                        <span>
                          <b>{i.texto}</b>
                          <span className="block text-sm text-mut">
                            {i.obligacion_codigo} · Art. {i.articulo} · {i.item_codigo}
                          </span>
                        </span>
                      </li>
                    ))}
                  </ol>
                )}
              </Panel>

              <Panel titulo="Supervisores sin registro" sub={`Al ${datos.hasta}`}>
                {datos.sin_registro.length === 0 ? (
                  <Vacio>Todos los supervisores tienen registro.</Vacio>
                ) : (
                  <ul className="grid gap-1.5">
                    {datos.sin_registro.map((s) => (
                      <li key={`${s.area}-${s.nombre}`} className="flex justify-between rounded-lg bg-mal-suave px-3 py-2 text-sm">
                        <b>{s.nombre}</b>
                        <span className="text-mut">{s.area}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </Panel>

              <Panel titulo="Alertas de verificación" sub="Abiertas">
                {datos.alertas.length === 0 ? (
                  <Vacio>Sin alertas abiertas.</Vacio>
                ) : (
                  <ul className="grid gap-2">
                    {datos.alertas.map((a, n) => (
                      <li key={n} className="rounded-xl border-l-4 border-mal bg-arena p-3 text-sm">
                        <b>{TIPO_ALERTA[a.tipo] ?? a.tipo}</b>
                        <span className="block text-mut">
                          {a.persona ?? '—'} · {a.area ?? '—'} · {hora(a.creada_en)}
                        </span>
                        {typeof a.detalle?.motivo === 'string' && <span className="block">{a.detalle.motivo}</span>}
                      </li>
                    ))}
                  </ul>
                )}
              </Panel>

              <Panel titulo="Hallazgos abiertos" sub="Se cierran solo con foto de la corrección">
                {datos.hallazgos.length === 0 ? (
                  <Vacio>Sin hallazgos abiertos.</Vacio>
                ) : (
                  <Tabla cab={['Hallazgo', 'Área', 'Responsable', 'Plazo']}>
                    {datos.hallazgos.map((h, n) => (
                      <tr key={n} className="border-b border-[#eee6d6] text-sm">
                        <td className="py-2 pr-2">
                          <b>{h.descripcion ?? h.item_codigo}</b>
                          <span className="block text-xs text-mut">
                            {h.item_codigo} · {h.origen === 'auditoria' ? 'Auditoría' : 'Registro'}
                          </span>
                        </td>
                        <td className="py-2 pr-2">{h.area}</td>
                        <td className="py-2 pr-2">{h.responsable ?? '—'}</td>
                        <td className={`py-2 font-bold ${h.vencido ? 'text-mal' : ''}`}>{h.plazo ?? '—'}</td>
                      </tr>
                    ))}
                  </Tabla>
                )}
              </Panel>
            </div>

            <Panel titulo="Últimos registros" sub="Los más recientes del periodo" className="mt-4">
              {datos.registros.length === 0 ? (
                <Vacio>Sin registros en el periodo.</Vacio>
              ) : (
                <Tabla cab={['Llenado', 'Persona', 'Rol', 'Área', 'Ítems', '❌', 'Fotos', 'Duración', 'Alertas']}>
                  {datos.registros.map((r) => (
                    <tr key={r.uuid} className="border-b border-[#eee6d6] text-sm">
                      <td className="py-2 pr-2 whitespace-nowrap">{hora(r.fin_llenado)}</td>
                      <td className="py-2 pr-2 font-semibold">{r.persona}</td>
                      <td className="py-2 pr-2 capitalize">{r.rol}</td>
                      <td className="py-2 pr-2">
                        {r.area}
                        {r.zona ? ` · ${r.zona}` : ''}
                      </td>
                      <td className="py-2 pr-2 text-center">{r.items || (r.reportes ? 'Reporte' : 0)}</td>
                      <td className={`py-2 pr-2 text-center ${r.no_cumple ? 'font-bold text-mal' : ''}`}>{r.no_cumple}</td>
                      <td className={`py-2 pr-2 text-center ${r.fotos_subidas < r.fotos ? 'text-oro3' : ''}`}>
                        {r.fotos_subidas}/{r.fotos}
                      </td>
                      <td className="py-2 pr-2 text-center">{r.segundos < 60 ? `${r.segundos} s` : `${Math.round(r.segundos / 60)} min`}</td>
                      <td className={`py-2 text-center ${r.alertas ? 'font-bold text-mal' : ''}`}>{r.alertas}</td>
                    </tr>
                  ))}
                </Tabla>
              )}
            </Panel>

            <p className="mt-4 text-sm font-semibold text-mut">
              Actualizado {hora(datos.generado)} · se actualiza solo cada minuto. Fotos, firmas y detalle por registro llegan en la Fase 2.
            </p>
          </>
        )}
      </main>
    </div>
  );
}

export function Campo({ etiqueta, children }: { etiqueta: string; children: ReactNode }) {
  return (
    <label className="block w-40">
      <span className="mb-1 block text-xs font-bold uppercase tracking-wider text-oro3">{etiqueta}</span>
      {children}
    </label>
  );
}

export function Chip({ children, onClick, activo }: { children: ReactNode; onClick: () => void; activo?: boolean }) {
  return (
    <button
      onClick={onClick}
      className={`rounded-full border px-4 py-2 text-sm font-bold ${activo ? 'border-oro bg-oro text-tinta' : 'border-linea bg-white text-tinta'}`}
    >
      {children}
    </button>
  );
}

export function Kpi({ titulo, valor, nota, tono = '' }: { titulo: string; valor: number | string; nota?: string; tono?: '' | 'ok' | 'mal' | 'oro' }) {
  const color = { '': 'text-tinta', ok: 'text-ok', mal: 'text-mal', oro: 'text-oro3' }[tono];
  return (
    <div className="rounded-2xl border border-linea bg-papel px-4 py-3">
      <small className="block text-[11px] font-bold uppercase tracking-wider text-mut">{titulo}</small>
      <b className={`titulo-osw block text-3xl ${color}`}>{valor}</b>
      {nota && <span className="text-xs font-semibold text-mut">{nota}</span>}
    </div>
  );
}

export function Panel({ titulo, sub, children, className = '' }: { titulo: string; sub?: string; children: ReactNode; className?: string }) {
  return (
    <section className={`rounded-2xl border border-linea bg-papel p-4 ${className}`}>
      <h2 className="titulo-osw text-xl">{titulo}</h2>
      {sub && <p className="mb-2 text-sm font-semibold text-mut">{sub}</p>}
      <div className="mt-2">{children}</div>
    </section>
  );
}

export function Tabla({ cab, children }: { cab: string[]; children: ReactNode }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full border-collapse text-[15px]">
        <thead>
          <tr>
            {cab.map((c) => (
              <th key={c} className="border-b-2 border-tinta pb-1.5 pr-2 text-left text-[11px] font-bold uppercase tracking-wider text-mut">
                {c}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>{children}</tbody>
      </table>
    </div>
  );
}

export function Barra({ valor }: { valor: number | null }) {
  if (valor === null) return <span className="text-sm text-mut">Sin datos</span>;
  const color = valor >= 90 ? 'bg-ok' : valor >= 75 ? 'bg-oro' : 'bg-mal';
  return (
    <div className="flex items-center gap-2">
      <div className="h-2.5 flex-1 overflow-hidden rounded-full bg-[#eee6d6]">
        <div className={`h-full ${color}`} style={{ width: `${valor}%` }} />
      </div>
      <span className="w-10 text-right text-sm font-bold">{valor}%</span>
    </div>
  );
}

export function Vacio({ children }: { children: ReactNode }) {
  return <p className="rounded-xl bg-arena p-3 text-sm font-semibold text-mut">{children}</p>;
}
