import { useCallback, useEffect, useState } from 'react';
import { ACTIVIDADES, leerQR, type Actividad, type CodigoQR, type GrupoObligacion, type RolApp } from '@ds024/core';
import { db, leerKV, leerPaquete, type Paquete, type RegistroLocal, type Sesion } from './db';
import { identificar, ErrorIdentidad } from './identidad';
import { llamar, ErrorApi } from './api';
import { actualizarPaquete, sincronizar } from './sync';
import { SYNC_TAG } from './config';
import { Barra } from './componentes/Barra';
import { Escaner } from './componentes/Escaner';
import { Checklist, prepararChecklist, type ContextoLlenado } from './pantallas/Checklist';
import { Reporte } from './pantallas/Reporte';
import { Aviso, Boton, Etiqueta, Pantalla } from './ui';
import { alCambiar, esIOS, instalar, puedeInstalar, yaInstalada } from './instalar';

// QR escaneado con la cámara normal del celular: llega como ?qr=DS024|AREA:…|ZONA:…
// Se toma una vez y se limpia la dirección, para que recargar no repita el flujo.
function qrDeLaDireccion(): CodigoQR | null {
  const qr = new URLSearchParams(location.search).get('qr');
  if (!qr) return null;
  const u = new URL(location.href);
  u.searchParams.delete('qr');
  history.replaceState(null, '', u.pathname + u.search + u.hash);
  return leerQR(qr);
}

function validarQR(paquete: Paquete, qr: CodigoQR): string | null {
  const area = paquete.areas.find((a) => a.codigo === qr.area);
  if (!area) return `El área ${qr.area} no está activa en la matriz descargada.`;
  if (qr.zona && !paquete.zonas.some((z) => z.area_id === area.id && z.codigo === qr.zona)) return `La sub-zona ${qr.zona} no existe en ${area.nombre}.`;
  return null;
}

type Paso =
  | { p: 'inicio' }
  | { p: 'preparar' }
  | { p: 'registro' }
  | { p: 'escanear'; destino: 'checklist' | 'reporte' }
  | { p: 'rol'; qr: CodigoQR; destino: 'checklist' | 'reporte' }
  | { p: 'pin'; qr: CodigoQR; rol: RolApp; destino: 'checklist' | 'reporte' }
  | { p: 'actividades'; base: Omit<ContextoLlenado, 'actividades'> }
  | { p: 'checklist'; ctx: ContextoLlenado; grupos: GrupoObligacion[] }
  | { p: 'reporte'; ctx: ContextoLlenado }
  | { p: 'guardado'; texto: string }
  | { p: 'historial' };

async function pedirSync() {
  try {
    const reg = await navigator.serviceWorker?.ready;
    // Background Sync donde exista (Chrome/Android); si no, el evento "online" y el temporizador
    await (reg as ServiceWorkerRegistration & { sync?: { register(tag: string): Promise<void> } })?.sync?.register(SYNC_TAG);
  } catch {
    /* sin soporte */
  }
  if (navigator.onLine) void sincronizar();
}

export function App() {
  const [paso, setPaso] = useState<Paso>({ p: 'inicio' });
  const [paquete, setPaquete] = useState<Paquete | undefined>();
  const [cargando, setCargando] = useState(true);
  const [version, setVersion] = useState(0); // refresca la barra de estado
  const refrescar = () => setVersion((v) => v + 1);
  const [qrPendiente, setQrPendiente] = useState<CodigoQR | null>(() => qrDeLaDireccion());
  const [errorQR, setErrorQR] = useState<string | null>(null);

  // Abrir directo el área del QR apenas el celular tenga la matriz descargada
  useEffect(() => {
    if (cargando || !qrPendiente || !paquete || paso.p !== 'inicio') return;
    setQrPendiente(null);
    const error = validarQR(paquete, qrPendiente);
    if (error) setErrorQR(error);
    else setPaso({ p: 'rol', qr: qrPendiente, destino: 'checklist' });
  }, [cargando, qrPendiente, paquete, paso.p]);

  useEffect(() => {
    leerPaquete().then((p) => {
      setPaquete(p);
      setCargando(false);
    });
    const alVolverRed = async () => {
      await sincronizar().catch(() => undefined);
      const p = await actualizarPaquete().catch(() => undefined);
      if (p) setPaquete(p);
      refrescar();
    };
    window.addEventListener('online', alVolverRed);
    if (navigator.onLine) void alVolverRed();
    const t = setInterval(async () => {
      if (!navigator.onLine) return;
      const n = await db.registros.where('estado').anyOf('pendiente', 'error').count();
      if (n > 0) {
        await sincronizar().catch(() => undefined);
        refrescar();
      }
    }, 30_000);
    return () => {
      window.removeEventListener('online', alVolverRed);
      clearInterval(t);
    };
  }, []);

  const volverInicio = () => {
    setPaso({ p: 'inicio' });
    refrescar();
  };

  if (cargando) return null;

  let contenido;
  switch (paso.p) {
    case 'inicio':
      contenido = <Inicio paquete={paquete} ir={setPaso} qrPendiente={qrPendiente} errorQR={errorQR} />;
      break;
    case 'preparar':
      contenido = (
        <Preparar
          onListo={async () => {
            setPaquete(await leerPaquete());
            volverInicio();
          }}
          onVolver={volverInicio}
          onRegistro={() => setPaso({ p: 'registro' })}
        />
      );
      break;
    case 'registro':
      contenido = (
        <Registro
          onListo={async () => {
            setPaquete(await leerPaquete());
            volverInicio();
          }}
          onVolver={volverInicio}
          onIngresar={() => setPaso({ p: 'preparar' })}
        />
      );
      break;
    case 'escanear':
      contenido = <PasoEscanear paquete={paquete!} destino={paso.destino} ir={setPaso} onVolver={volverInicio} />;
      break;
    case 'rol':
      contenido = <PasoRol paquete={paquete!} paso={paso} ir={setPaso} onVolver={volverInicio} />;
      break;
    case 'pin':
      contenido = <PasoPin paquete={paquete!} paso={paso} ir={setPaso} onVolver={volverInicio} />;
      break;
    case 'actividades':
      contenido = <PasoActividades base={paso.base} ir={setPaso} onVolver={volverInicio} />;
      break;
    case 'checklist':
      contenido = (
        <Checklist
          ctx={paso.ctx}
          grupos={paso.grupos}
          onVolver={volverInicio}
          onGuardado={() => {
            setPaso({ p: 'guardado', texto: 'Checklist guardado en el celular. Se enviará solo cuando haya conexión.' });
            void pedirSync().then(refrescar);
          }}
        />
      );
      break;
    case 'reporte':
      contenido = (
        <Reporte
          ctx={paso.ctx}
          onVolver={volverInicio}
          onGuardado={() => {
            setPaso({ p: 'guardado', texto: 'Reporte guardado. Se enviará a tu supervisor cuando haya conexión.' });
            void pedirSync().then(refrescar);
          }}
        />
      );
      break;
    case 'guardado':
      contenido = (
        <Pantalla titulo="Guardado">
          <Aviso tipo="ok">{paso.texto}</Aviso>
          <p className="mb-4 font-semibold">Estado: Pendiente de envío.</p>
          <Boton onClick={volverInicio}>Volver al inicio</Boton>
        </Pantalla>
      );
      break;
    case 'historial':
      contenido = <Historial onVolver={volverInicio} onSync={refrescar} version={version} />;
      break;
  }

  return (
    <>
      <Barra version={version} />
      {contenido}
    </>
  );
}

function InstalarApp() {
  const [, setN] = useState(0);
  useEffect(() => alCambiar(() => setN((n) => n + 1)), []);
  if (yaInstalada()) return null;
  if (puedeInstalar())
    return (
      <Boton variante="secundario" className="mb-4" onClick={() => void instalar()}>
        📲 Instalar la app en este celular
      </Boton>
    );
  if (esIOS())
    return (
      <Aviso>
        <b>Instalar en iPhone:</b> toca el botón Compartir <span aria-hidden="true">⬆️</span> de Safari y elige <b>“Agregar a inicio”</b>.
      </Aviso>
    );
  return null;
}

function Inicio({ paquete, ir, qrPendiente, errorQR }: { paquete?: Paquete; ir: (p: Paso) => void; qrPendiente: CodigoQR | null; errorQR: string | null }) {
  if (!paquete) {
    return (
      <Pantalla titulo="Cumplimiento DS 024" sub="Art. 38 Supervisores · Art. 44 Trabajadores">
        <InstalarApp />
        {qrPendiente && (
          <Aviso tipo="alerta">
            Escaneaste el QR del área <b>{qrPendiente.area}</b>
            {qrPendiente.zona ? ` / ${qrPendiente.zona}` : ''}. Primero prepara este celular; luego se abrirá su checklist.
          </Aviso>
        )}
        <Aviso>
          La primera vez regístrate con tu DNI y crea tu PIN de 4 dígitos (necesitas conexión). Después ingresas con ese DNI y PIN,
          también sin internet.
        </Aviso>
        <div className="grid gap-3">
          <Boton onClick={() => ir({ p: 'registro' })}>📝 Registrarme (primera vez)</Boton>
          <Boton variante="secundario" onClick={() => ir({ p: 'preparar' })}>
            Ya estoy registrado: ingresar
          </Boton>
        </div>
      </Pantalla>
    );
  }
  return (
    <Pantalla titulo="Cumplimiento DS 024" sub={`Art. 38 Supervisores · Art. 44 Trabajadores · Matriz v${paquete.matriz_version}`}>
      <InstalarApp />
      {errorQR && <Aviso tipo="error">{errorQR}</Aviso>}
      <div className="grid gap-4">
        <Boton className="min-h-24 text-2xl" onClick={() => ir({ p: 'escanear', destino: 'checklist' })}>
          📷 Escanear QR
        </Boton>
        <Boton variante="peligro" className="min-h-20 text-xl" onClick={() => ir({ p: 'escanear', destino: 'reporte' })}>
          ⚠ Reportar ahora
        </Boton>
        <Boton variante="secundario" onClick={() => ir({ p: 'historial' })}>
          Mis registros en este celular
        </Boton>
        <Boton variante="neutro" onClick={() => ir({ p: 'preparar' })}>
          Agregar otra persona a este celular
        </Boton>
        <Boton variante="neutro" onClick={() => ir({ p: 'registro' })}>
          Registrar a una persona nueva
        </Boton>
      </div>
      {paquete.items.length === 0 && <Aviso tipo="alerta">La matriz descargada no tiene ítems todavía.</Aviso>}
      <a href="monitoreo.html" className="mt-6 block text-center text-base font-bold text-oro3 underline">
        Monitoreo (Seguridad Industrial)
      </a>
    </Pantalla>
  );
}

function Preparar({ onListo, onVolver, onRegistro }: { onListo: () => void; onVolver: () => void; onRegistro: () => void }) {
  const [dni, setDni] = useState('');
  const [pin, setPin] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);

  useEffect(() => {
    leerKV<string>('ultimo_dni').then((d) => d && setDni(d));
  }, []);

  const entrar = async () => {
    setOcupado(true);
    setError(null);
    try {
      await identificar(dni, pin);
      const p = await leerPaquete();
      if (!p) await actualizarPaquete(true);
      onListo();
    } catch (e) {
      setError(e instanceof ErrorIdentidad ? e.message : 'No se pudo descargar la información. Revisa la conexión.');
    } finally {
      setOcupado(false);
    }
  };

  return (
    <Pantalla titulo="Ingresar en este celular" volver={onVolver}>
      <CamposIdentidad dni={dni} pin={pin} setDni={setDni} setPin={setPin} />
      {error && <Aviso tipo="error">{error}</Aviso>}
      <Boton className="mt-4" onClick={entrar} disabled={ocupado || pin.length !== 4 || !dni}>
        {ocupado ? 'Validando…' : 'Ingresar y descargar'}
      </Boton>
      <button onClick={onRegistro} className="mt-5 block w-full text-center text-base font-bold text-oro3 underline">
        ¿Primera vez? Regístrate aquí
      </button>
    </Pantalla>
  );
}

function Registro({ onListo, onVolver, onIngresar }: { onListo: () => void; onVolver: () => void; onIngresar: () => void }) {
  const [areas, setAreas] = useState<{ codigo: string; nombre: string }[] | null>(null);
  const [dni, setDni] = useState('');
  const [nombre, setNombre] = useState('');
  const [area, setArea] = useState('');
  const [rol, setRol] = useState<'supervisor' | 'colaborador' | ''>('');
  const [pin, setPin] = useState('');
  const [pin2, setPin2] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const [yaExiste, setYaExiste] = useState(false);

  useEffect(() => {
    llamar<{ areas: { codigo: string; nombre: string }[] }>('ds024-campo-registro', { accion: 'areas' })
      .then((r) => setAreas(r.areas))
      .catch(() => setError('Sin conexión: para registrarte necesitas internet.'));
  }, []);

  const pinNoCoincide = pin2.length === 4 && pin !== pin2;
  const listo = /^\d{8}$/.test(dni) && nombre.trim().includes(' ') && area && rol && pin.length === 4 && pin === pin2;

  const registrar = async () => {
    setOcupado(true);
    setError(null);
    setYaExiste(false);
    try {
      await llamar('ds024-campo-registro', { accion: 'registrar', dni, nombre, area, rol, pin });
      // Registrado: ingresa de inmediato (guarda su PIN en el celular y descarga la matriz)
      await identificar(dni, pin);
      if (!(await leerPaquete())) await actualizarPaquete(true);
      onListo();
    } catch (e) {
      if (e instanceof ErrorApi && e.status === 409) setYaExiste(true);
      setError(e instanceof ErrorApi || e instanceof ErrorIdentidad ? e.message : 'No se pudo registrar. Revisa la conexión.');
    } finally {
      setOcupado(false);
    }
  };

  return (
    <Pantalla titulo="Registrarme" sub="Solo la primera vez · necesitas conexión" volver={onVolver}>
      <Etiqueta>DNI (8 dígitos)</Etiqueta>
      <input inputMode="numeric" autoComplete="username" maxLength={8} value={dni} onChange={(e) => setDni(e.target.value.replace(/\D/g, '').slice(0, 8))} />
      <Etiqueta>Nombres y apellidos</Etiqueta>
      <input autoComplete="name" value={nombre} onChange={(e) => setNombre(e.target.value)} maxLength={80} />
      <Etiqueta>Área donde trabajas</Etiqueta>
      <select value={area} onChange={(e) => setArea(e.target.value)} disabled={!areas}>
        <option value="">{areas ? 'Elige tu área…' : 'Cargando áreas…'}</option>
        {areas?.map((a) => (
          <option key={a.codigo} value={a.codigo}>
            {a.nombre}
          </option>
        ))}
      </select>
      <Etiqueta>Tu rol</Etiqueta>
      <div className="grid grid-cols-2 gap-3">
        <Boton variante={rol === 'supervisor' ? 'primario' : 'neutro'} onClick={() => setRol('supervisor')}>
          Supervisor
        </Boton>
        <Boton variante={rol === 'colaborador' ? 'primario' : 'neutro'} onClick={() => setRol('colaborador')}>
          Colaborador
        </Boton>
      </div>
      <Etiqueta>Crea tu PIN (4 dígitos)</Etiqueta>
      <input
        type="password"
        inputMode="numeric"
        autoComplete="new-password"
        maxLength={4}
        value={pin}
        onChange={(e) => setPin(e.target.value.replace(/\D/g, '').slice(0, 4))}
        className="tracking-[0.6em] text-2xl"
      />
      <Etiqueta>Repite tu PIN</Etiqueta>
      <input
        type="password"
        inputMode="numeric"
        autoComplete="new-password"
        maxLength={4}
        value={pin2}
        onChange={(e) => setPin2(e.target.value.replace(/\D/g, '').slice(0, 4))}
        className="tracking-[0.6em] text-2xl"
      />
      {pinNoCoincide && <Aviso tipo="error">Los PIN no coinciden.</Aviso>}
      {error && <Aviso tipo="error">{error}</Aviso>}
      {yaExiste && (
        <Boton variante="secundario" className="mt-2" onClick={onIngresar}>
          Ir a ingresar con mi PIN
        </Boton>
      )}
      <Boton className="mt-4" onClick={registrar} disabled={ocupado || !listo}>
        {ocupado ? 'Registrando…' : 'Registrarme e ingresar'}
      </Boton>
      <p className="mt-3 text-sm font-semibold text-mut">Guarda bien tu PIN: lo usarás cada vez que llenes un checklist.</p>
    </Pantalla>
  );
}

function CamposIdentidad({ dni, pin, setDni, setPin }: { dni: string; pin: string; setDni: (s: string) => void; setPin: (s: string) => void }) {
  return (
    <>
      <Etiqueta>DNI o código de trabajador</Etiqueta>
      <input value={dni} onChange={(e) => setDni(e.target.value.toUpperCase())} autoComplete="username" />
      <Etiqueta>PIN (4 dígitos)</Etiqueta>
      <input
        type="password"
        inputMode="numeric"
        autoComplete="off"
        maxLength={4}
        value={pin}
        onChange={(e) => setPin(e.target.value.replace(/\D/g, '').slice(0, 4))}
        className="tracking-[0.6em] text-2xl"
      />
    </>
  );
}

function PasoEscanear({ paquete, destino, ir, onVolver }: { paquete: Paquete; destino: 'checklist' | 'reporte'; ir: (p: Paso) => void; onVolver: () => void }) {
  const [error, setError] = useState<string | null>(null);
  const alLeer = useCallback(
    (qr: CodigoQR) => {
      const e = validarQR(paquete, qr);
      if (e) return setError(e);
      ir({ p: 'rol', qr, destino });
    },
    [paquete, destino, ir],
  );
  return (
    <Pantalla titulo={destino === 'reporte' ? 'Escanea el QR del lugar' : 'Escanear QR'} volver={onVolver}>
      <Escaner onCodigo={alLeer} />
      {error && <Aviso tipo="error">{error}</Aviso>}
    </Pantalla>
  );
}

function PasoRol({ paquete, paso, ir, onVolver }: { paquete: Paquete; paso: Extract<Paso, { p: 'rol' }>; ir: (p: Paso) => void; onVolver: () => void }) {
  const area = paquete.areas.find((a) => a.codigo === paso.qr.area)!;
  const zona = paso.qr.zona ? paquete.zonas.find((z) => z.area_id === area.id && z.codigo === paso.qr.zona) : null;
  const elegir = (rol: RolApp) => ir({ p: 'pin', qr: paso.qr, rol, destino: paso.destino });
  return (
    <Pantalla titulo={area.nombre} volver={onVolver}>
      {zona && <p className="mb-3 text-xl font-bold">Sub-zona: {zona.nombre}</p>}
      <p className="mb-3 text-lg font-semibold">¿Cuál es tu rol?</p>
      <div className="grid gap-3">
        <Boton className="min-h-20 text-xl" onClick={() => elegir('supervisor')}>
          Supervisor / Líder de área
        </Boton>
        <Boton className="min-h-20 text-xl" onClick={() => elegir('colaborador')}>
          Colaborador
        </Boton>
        {paso.destino === 'checklist' && (
          <Boton variante="secundario" onClick={() => elegir('auditor')}>
            Auditor de Seguridad
          </Boton>
        )}
      </div>
    </Pantalla>
  );
}

function PasoPin({ paquete, paso, ir, onVolver }: { paquete: Paquete; paso: Extract<Paso, { p: 'pin' }>; ir: (p: Paso) => void; onVolver: () => void }) {
  const [dni, setDni] = useState('');
  const [pin, setPin] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);
  useEffect(() => {
    leerKV<string>('ultimo_dni').then((d) => d && setDni(d));
  }, []);

  const continuar = async () => {
    setOcupado(true);
    setError(null);
    try {
      const ses: Sesion = await identificar(dni, pin);
      if (paso.rol === 'auditor' && !ses.es_auditor) throw new ErrorIdentidad('No estás habilitado como Auditor de Seguridad.');
      if (paso.rol !== 'auditor' && paso.destino === 'checklist' && ses.rol !== paso.rol)
        throw new ErrorIdentidad(`En el padrón figuras como ${ses.rol === 'supervisor' ? 'Supervisor' : 'Colaborador'}. Elige ese rol.`);
      const p = (await leerPaquete()) ?? paquete;
      const area = p.areas.find((a) => a.codigo === paso.qr.area)!;
      const zona = paso.qr.zona ? (p.zonas.find((z) => z.area_id === area.id && z.codigo === paso.qr.zona) ?? null) : null;
      const base = { paquete: p, sesion: ses, area, zona, rol: paso.rol };
      if (paso.destino === 'reporte') return ir({ p: 'reporte', ctx: { ...base, actividades: [] } });
      if (paso.rol === 'auditor') throw new ErrorIdentidad('El modo auditoría se habilita en la Fase 2.');
      ir({ p: 'actividades', base });
    } catch (e) {
      setError(e instanceof ErrorIdentidad ? e.message : (e as Error).message);
    } finally {
      setOcupado(false);
    }
  };

  return (
    <Pantalla titulo="Identifícate" volver={onVolver}>
      <CamposIdentidad dni={dni} pin={pin} setDni={setDni} setPin={setPin} />
      {error && <Aviso tipo="error">{error}</Aviso>}
      <Boton className="mt-4" onClick={continuar} disabled={ocupado || pin.length !== 4 || !dni}>
        {ocupado ? 'Validando…' : 'Continuar'}
      </Boton>
    </Pantalla>
  );
}

function PasoActividades({ base, ir, onVolver }: { base: Omit<ContextoLlenado, 'actividades'>; ir: (p: Paso) => void; onVolver: () => void }) {
  const [sel, setSel] = useState<Actividad[]>([]);
  const seguir = async () => {
    const ctx = { ...base, actividades: sel };
    ir({ p: 'checklist', ctx, grupos: await prepararChecklist(ctx) });
  };
  return (
    <Pantalla titulo="¿Qué harás hoy?" volver={onVolver}>
      <p className="mb-3 font-semibold">Marca todo lo que aplique. Si solo trabajas en oficina, continúa sin marcar.</p>
      {[false, true].map((altoRiesgo) => (
        <div key={String(altoRiesgo)} className="mb-4">
          {altoRiesgo && (
            <div className="mb-2 rounded-xl bg-mal px-3 py-2 text-white">
              <p className="font-extrabold">⚠ Trabajos de alto riesgo</p>
              <p className="text-sm font-semibold">Requieren PETAR firmado y supervisión permanente (Art. 129, 130 y 38.13).</p>
            </div>
          )}
          <div className="grid gap-2">
            {ACTIVIDADES.filter((a) => a.alto_riesgo === altoRiesgo).map((a) => {
              const activo = sel.includes(a.id);
              return (
                <button
                  key={a.id}
                  onClick={() => setSel(activo ? sel.filter((x) => x !== a.id) : [...sel, a.id])}
                  className={`min-h-16 rounded-xl border-2 px-4 py-2 text-left ${
                    activo ? (altoRiesgo ? 'border-mal bg-mal text-white' : 'border-tinta bg-tinta text-white') : 'border-linea bg-papel'
                  }`}
                >
                  <span className="block text-xl font-bold">
                    {activo ? '☑' : '☐'} {a.etiqueta}
                  </span>
                  <span className={`block text-sm font-semibold ${activo ? 'text-white/80' : 'text-mut'}`}>{a.ayuda}</span>
                </button>
              );
            })}
          </div>
        </div>
      ))}
      <Boton className="mt-5" onClick={seguir}>
        Continuar al checklist
      </Boton>
    </Pantalla>
  );
}

function Historial({ onVolver, onSync, version }: { onVolver: () => void; onSync: () => void; version: number }) {
  const [regs, setRegs] = useState<RegistroLocal[]>([]);
  const [msg, setMsg] = useState<string | null>(null);
  useEffect(() => {
    db.registros.orderBy('creado_en').reverse().limit(50).toArray().then(setRegs);
  }, [version]);
  const etiqueta = { pendiente: 'Pendiente de envío', enviando: 'Enviando…', enviado: 'Enviado', error: 'Reintentando' };
  return (
    <Pantalla titulo="Mis registros" volver={onVolver}>
      <Boton
        variante="secundario"
        onClick={async () => {
          if (!navigator.onLine) return setMsg('Sin conexión: se enviarán solos cuando vuelva la señal.');
          const r = await sincronizar();
          setMsg(r.error ? `Enviados ${r.enviados}. Error: ${r.error}` : `Enviados ${r.enviados}. Pendientes ${r.pendientes}.`);
          onSync();
        }}
      >
        Enviar ahora
      </Boton>
      {msg && <Aviso>{msg}</Aviso>}
      <ul className="mt-3 grid gap-2">
        {regs.map((r) => (
          <li key={r.uuid} className="rounded-2xl border border-linea bg-papel p-3 shadow-sm">
            <p className="font-bold">{r.resumen}</p>
            <p className="text-sm font-semibold">
              {new Date(r.creado_en).toLocaleString('es-PE')} ·{' '}
              <span className={r.estado === 'enviado' ? 'text-ok' : 'text-oro3'}>{etiqueta[r.estado]}</span>
            </p>
            {r.error && r.estado !== 'enviado' && <p className="text-sm text-mal">{r.error}</p>}
          </li>
        ))}
        {regs.length === 0 && <p>No hay registros en este celular.</p>}
      </ul>
    </Pantalla>
  );
}
