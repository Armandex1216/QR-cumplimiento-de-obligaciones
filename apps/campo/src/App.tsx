// App de campo v3: escaneas el QR del área → (si la sesión está abierta en el celular) eliges qué módulo hacer
// hoy → checklist con Cumple / No cumple / N/A, desviaciones con foto y plazo → se guarda sin señal y se envía.
import { useCallback, useEffect, useState } from 'react';
import { leerQR, type Modulo } from '@ds024/core';
import { Barra } from './componentes/Barra';
import { SYNC_TAG } from './config';
import { db, type DesviacionLocal } from './db';
import { ModuloChecklist } from './v3/ModuloChecklist';
import { ModuloIP } from './v3/ModuloIP';
import { ModuloIPERC } from './v3/ModuloIPERC';
import {
  activarSesion,
  cerrarSesion,
  hechosSemana,
  leerPaqueteV3,
  refrescarPaquete,
  sesionActiva,
  sincronizarV3,
  type AreaV3,
  type PaqueteV3,
  type SesionV3,
} from './v3/datos';
import { Areas, Bienvenida, Escanear, Guardado, Historial, Ingreso, Inicio, Levantar, MenuArea, MisDesviaciones, NavInferior, Registro } from './v3/Pantallas';

type Paso =
  | { p: 'bienvenida' }
  | { p: 'ingreso' }
  | { p: 'registro' }
  | { p: 'inicio' }
  | { p: 'escanear' }
  | { p: 'menu'; area: AreaV3 }
  | { p: 'modulo'; area: AreaV3; m: Modulo }
  | { p: 'guardado'; area: AreaV3; resumen: string; enviado: boolean | null }
  | { p: 'desviaciones' }
  | { p: 'levantar'; d: DesviacionLocal }
  | { p: 'historial' }
  | { p: 'areas' };

/** QR escaneado con la cámara normal: llega como ?qr=DS024|AREA:…; se toma una vez y se limpia la dirección */
function accionDeLaDireccion(): string | null {
  const u = new URL(location.href);
  const a = u.searchParams.get('accion');
  if (!a) return null;
  u.searchParams.delete('accion');
  history.replaceState(null, '', u.pathname + u.search + u.hash);
  return a;
}

function areaDeLaDireccion(): string | null {
  const qr = new URLSearchParams(location.search).get('qr');
  if (!qr) return null;
  const u = new URL(location.href);
  u.searchParams.delete('qr');
  history.replaceState(null, '', u.pathname + u.search + u.hash);
  return leerQR(qr)?.area ?? null;
}

async function pedirSync() {
  try {
    const reg = await navigator.serviceWorker?.ready;
    await (reg as ServiceWorkerRegistration & { sync?: { register(tag: string): Promise<void> } })?.sync?.register(SYNC_TAG);
  } catch {
    /* sin Background Sync: se reintenta con el evento online y el temporizador */
  }
  if (navigator.onLine) return sincronizarV3();
}

export function App() {
  const [cargando, setCargando] = useState(true);
  const [sesion, setSesion] = useState<SesionV3 | undefined>();
  const [paquete, setPaquete] = useState<PaqueteV3 | undefined>();
  const [paso, setPaso] = useState<Paso>({ p: 'bienvenida' });
  const [qrArea, setQrArea] = useState<string | null>(() => areaDeLaDireccion());
  const [hechos, setHechos] = useState<{ modulo: Modulo; area_id: string }[]>([]);
  const [desv, setDesv] = useState<DesviacionLocal[]>([]);
  const [pendientes, setPendientes] = useState(0);
  const [version, setVersion] = useState(0);
  const [aviso, setAviso] = useState<string | null>(null);

  const recargarLocal = useCallback(async (s?: SesionV3, p?: PaqueteV3) => {
    if (!s) return;
    setHechos(await hechosSemana(s, p));
    setDesv(await db.m_desviaciones.where('trabajador_id').equals(s.trabajador_id).toArray());
    setPendientes(
      (await db.m_registros.where('estado').anyOf('pendiente', 'error', 'enviando').count()) +
        (await db.m_levantamientos.where('estado').anyOf('pendiente', 'error', 'enviando').count()),
    );
    setVersion((v) => v + 1);
  }, []);

  /** Envía lo pendiente y trae el estado del servidor (progreso y desviaciones) */
  const sincronizarTodo = useCallback(
    async (s = sesion, completo = false) => {
      if (!s) return '';
      const r = await pedirSync();
      const p = navigator.onLine ? await refrescarPaquete(s, completo) : await leerPaqueteV3();
      if (p) setPaquete(p);
      await recargarLocal(s, p);
      if (!navigator.onLine) return 'Sin conexión: se enviará cuando haya señal.';
      return r?.error ? `Quedan ${r.pendientes} por enviar: ${r.error}` : `Todo enviado (${r?.enviados ?? 0} ahora).`;
    },
    [sesion, recargarLocal],
  );

  // Arranque: si el celular tiene la sesión abierta, entra directo
  useEffect(() => {
    (async () => {
      const s = await sesionActiva();
      const p = await leerPaqueteV3();
      setSesion(s);
      setPaquete(p?.persona?.id === s?.trabajador_id ? p : undefined);
      const accion = accionDeLaDireccion();
      setPaso(s ? (accion === 'escanear' ? { p: 'escanear' } : accion === 'desviaciones' ? { p: 'desviaciones' } : { p: 'inicio' }) : { p: 'bienvenida' });
      setCargando(false);
      if (s) {
        await recargarLocal(s, p);
        void sincronizarTodo(s, !p || p.persona?.id !== s.trabajador_id);
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Con señal: reintentar envíos y refrescar
  useEffect(() => {
    if (!sesion) return;
    const alVolver = () => void sincronizarTodo();
    window.addEventListener('online', alVolver);
    const t = setInterval(() => navigator.onLine && void sincronizarTodo(), 2 * 60_000);
    return () => {
      window.removeEventListener('online', alVolver);
      clearInterval(t);
    };
  }, [sesion, sincronizarTodo]);

  // QR escaneado desde fuera de la app: abrir el menú del área en cuanto haya sesión y datos
  useEffect(() => {
    if (!qrArea || !sesion || !paquete || paso.p !== 'inicio') return;
    const a = paquete.areas.find((x) => x.codigo === qrArea);
    setQrArea(null);
    if (a) setPaso({ p: 'menu', area: a });
    else setAviso(`El área ${qrArea} no está activa en el sistema.`);
  }, [qrArea, sesion, paquete, paso.p]);

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [paso.p]);

  const entrar = async (s: SesionV3) => {
    await activarSesion(s.trabajador_id);
    setSesion(s);
    setPaso({ p: 'inicio' });
    const p = await refrescarPaquete(s, true);
    if (p) setPaquete(p);
    await recargarLocal(s, p);
  };

  const salir = async () => {
    if (pendientes && !confirm(`Tienes ${pendientes} registro(s) por enviar. Se enviarán cuando vuelvas a ingresar. ¿Cerrar sesión?`)) return;
    await cerrarSesion();
    setSesion(undefined);
    setPaso({ p: 'bienvenida' });
  };

  const alGuardar = async (area: AreaV3, resumen: string) => {
    setPaso({ p: 'guardado', area, resumen, enviado: navigator.onLine ? null : false });
    await recargarLocal(sesion, paquete);
    if (navigator.onLine) {
      const r = await pedirSync();
      await recargarLocal(sesion, paquete);
      setPaso((x) => (x.p === 'guardado' ? { ...x, enviado: !!r && r.pendientes === 0 } : x));
    }
  };

  if (cargando) return null;
  const inicio = () => {
    setPaso({ p: 'inicio' });
    void recargarLocal(sesion, paquete);
  };

  let vista: React.ReactNode = null;
  if (!sesion) {
    const qrNombre = qrArea ? (paquete?.areas.find((a) => a.codigo === qrArea)?.nombre ?? qrArea) : null;
    if (paso.p === 'registro') vista = <Registro onListo={entrar} onVolver={() => setPaso({ p: 'bienvenida' })} onIngresar={() => setPaso({ p: 'ingreso' })} />;
    else if (paso.p === 'ingreso') vista = <Ingreso onListo={entrar} onVolver={() => setPaso({ p: 'bienvenida' })} onRegistro={() => setPaso({ p: 'registro' })} />;
    else vista = <Bienvenida qr={qrNombre} onRegistro={() => setPaso({ p: 'registro' })} onIngreso={() => setPaso({ p: 'ingreso' })} />;
  } else {
    switch (paso.p) {
      case 'escanear':
        vista = <Escanear paquete={paquete} onArea={(a) => setPaso({ p: 'menu', area: a })} onVolver={inicio} />;
        break;
      case 'menu':
        vista = paquete && (
          <MenuArea sesion={sesion} paquete={paquete} area={paso.area} hechos={hechos} onModulo={(m) => setPaso({ p: 'modulo', area: paso.area, m })} onVolver={inicio} />
        );
        break;
      case 'modulo': {
        const { area, m } = paso;
        const volver = () => setPaso({ p: 'menu', area });
        const listo = (_: string, resumen: string) => void alGuardar(area, resumen);
        if (!paquete) break;
        if (m === 'IP') vista = <ModuloIP sesion={sesion} paquete={paquete} area={area} onGuardado={listo} onVolver={volver} />;
        else if (m === 'IPERC') vista = <ModuloIPERC sesion={sesion} area={area} onGuardado={listo} onVolver={volver} />;
        else vista = <ModuloChecklist key={`${area.id}-${m}`} sesion={sesion} paquete={paquete} area={area} modulo={m} onGuardado={listo} onVolver={volver} />;
        break;
      }
      case 'guardado':
        vista = <Guardado resumen={paso.resumen} enviado={paso.enviado} onOtro={() => setPaso({ p: 'menu', area: paso.area })} onInicio={inicio} />;
        break;
      case 'desviaciones':
        vista = <MisDesviaciones sesion={sesion} paquete={paquete} lista={desv} onLevantar={(d) => setPaso({ p: 'levantar', d })} onVolver={inicio} />;
        break;
      case 'levantar':
        vista = (
          <Levantar
            d={paso.d}
            sesion={sesion}
            onVolver={() => setPaso({ p: 'desviaciones' })}
            onListo={async () => {
              await recargarLocal(sesion, paquete);
              setPaso({ p: 'desviaciones' });
              void pedirSync().then(() => recargarLocal(sesion, paquete));
            }}
          />
        );
        break;
      case 'areas':
        vista = <Areas paquete={paquete} onArea={(a) => setPaso({ p: 'menu', area: a })} onVolver={inicio} />;
        break;
      case 'historial':
        vista = <Historial sesion={sesion} paquete={paquete} version={version} onSync={() => sincronizarTodo()} onVolver={inicio} />;
        break;
      default:
        vista = (
          <>
            <Inicio
              sesion={sesion}
              paquete={paquete}
              hechos={hechos}
              desviaciones={desv}
              pendientesEnvio={pendientes}
              onEscanear={() => setPaso({ p: 'escanear' })}
              onArea={(a) => setPaso({ p: 'menu', area: a })}
              onDesviaciones={() => setPaso({ p: 'desviaciones' })}
              onAreas={() => setPaso({ p: 'areas' })}
              onSalir={salir}
            />
          </>
        );
    }
  }

  return (
    <div className="min-h-screen bg-crema">
      <Barra version={version} />
      {aviso && (
        <button onClick={() => setAviso(null)} className="block w-full bg-mal px-3 py-2 text-left font-bold text-white">
          {aviso} ✕
        </button>
      )}
      {vista}
      {sesion && ['inicio', 'escanear', 'desviaciones', 'historial', 'areas'].includes(paso.p) && (
        <NavInferior
          actual={paso.p as 'inicio'}
          desviaciones={desv.filter((d) => d.estado === 'abierta').length}
          pendientes={pendientes}
          onInicio={inicio}
          onEscanear={() => setPaso({ p: 'escanear' })}
          onDesviaciones={() => setPaso({ p: 'desviaciones' })}
          onHistorial={() => setPaso({ p: 'historial' })}
          onAreas={() => setPaso({ p: 'areas' })}
        />
      )}
    </div>
  );
}
