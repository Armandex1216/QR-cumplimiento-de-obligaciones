// Invitación a instalar la app en el celular: tarjeta visible en bienvenida e inicio, con guía paso a paso
// según el celular (Android con un toque, iPhone con Safari, o salir del navegador de WhatsApp / Lens).
import { useEffect, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { alCambiar, enlaceChrome, esMovil, fueInstaladaAhora, instalar, modoInstalar, pospuesta, posponer, type ModoInstalar } from './instalar';
import { recurso } from './ui';

function useModo(): ModoInstalar {
  const [modo, setModo] = useState(modoInstalar);
  useEffect(() => {
    const f = () => setModo(modoInstalar());
    const quitar = alCambiar(f);
    const mq = window.matchMedia?.('(display-mode: standalone)');
    mq?.addEventListener?.('change', f);
    return () => {
      quitar();
      mq?.removeEventListener?.('change', f);
    };
  }, []);
  return modo;
}

const IconoCompartir = () => (
  <svg viewBox="0 0 24 24" className="inline h-6 w-6 align-[-5px] text-[#0a84ff]" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M12 3v12M7.5 7.5 12 3l4.5 4.5" />
    <path d="M8 10H6a1 1 0 0 0-1 1v9a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-9a1 1 0 0 0-1-1h-2" />
  </svg>
);

function Paso({ n, children }: { n: number; children: ReactNode }) {
  return (
    <li className="flex items-start gap-3">
      <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-oro text-lg font-black text-tinta">{n}</span>
      <span className="pt-1 text-lg font-semibold leading-snug">{children}</span>
    </li>
  );
}

function Guia({ modo, onCerrar }: { modo: ModoInstalar; onCerrar: () => void }) {
  const [copiado, setCopiado] = useState(false);
  const copiar = async () => {
    try {
      await navigator.clipboard.writeText(location.href);
      setCopiado(true);
    } catch {
      prompt('Copia este enlace:', location.href);
    }
  };
  return createPortal(
    <div className="fixed inset-0 z-[60] flex items-end justify-center bg-black/60 sm:items-center" onClick={onCerrar}>
      <div className="anim-subir w-full max-w-md rounded-t-3xl bg-papel p-6 pb-8 shadow-2xl sm:rounded-3xl" onClick={(e) => e.stopPropagation()}>
        <div className="mx-auto mb-4 h-1.5 w-12 rounded-full bg-linea sm:hidden" />
        <div className="flex items-center gap-3">
          <img src={recurso('icono-192.png')} alt="" className="h-14 w-14 rounded-2xl shadow" />
          <div>
            <p className="titulo-osw text-2xl">Instalar la app</p>
            <p className="text-sm font-semibold text-mut">Queda en tu pantalla de inicio y funciona sin señal</p>
          </div>
        </div>
        <ol className="mt-6 grid gap-4">
          {modo === 'ios-safari' && (
            <>
              <Paso n={1}>
                Toca <b>Compartir</b> <IconoCompartir /> en la barra de Safari (abajo, o arriba en iPad).
              </Paso>
              <Paso n={2}>
                Baja y elige <b>“Agregar a inicio”</b> ➕.
              </Paso>
              <Paso n={3}>
                Toca <b>Agregar</b>. Abre la app desde el ícono dorado y entra una vez con tu DNI y PIN.
              </Paso>
            </>
          )}
          {modo === 'ios-otro' && (
            <>
              <Paso n={1}>En iPhone solo se instala desde <b>Safari</b>.</Paso>
              <Paso n={2}>Copia el enlace con el botón de abajo y pégalo en Safari.</Paso>
              <Paso n={3}>
                Luego toca <b>Compartir</b> <IconoCompartir /> → <b>“Agregar a inicio”</b>.
              </Paso>
            </>
          )}
          {modo === 'embebido' && (
            <>
              <Paso n={1}>
                Estás en el navegador de otra app (WhatsApp, Lens, Facebook…). Ábrelo en <b>Chrome</b> con el botón de abajo.
              </Paso>
              <Paso n={2}>
                En Chrome aparecerá <b>“Instalar app”</b>. Si no aparece: menú <b>⋮</b> → <b>“Instalar aplicación”</b>.
              </Paso>
            </>
          )}
          {modo === 'android-menu' && (
            <>
              <Paso n={1}>
                Toca el menú <b>⋮</b> de Chrome (arriba a la derecha).
              </Paso>
              <Paso n={2}>
                Elige <b>“Instalar aplicación”</b> o <b>“Agregar a pantalla principal”</b>.
              </Paso>
              <Paso n={3}>
                Confirma con <b>Instalar</b>. El ícono dorado queda en tu pantalla de inicio.
              </Paso>
            </>
          )}
          {modo === 'pc' && (
            <>
              <Paso n={1}>Abre esta misma dirección en tu celular (Chrome en Android o Safari en iPhone).</Paso>
              <Paso n={2}>En la computadora puedes instalarla con el ícono ⊕ de la barra de direcciones de Chrome.</Paso>
            </>
          )}
        </ol>
        <div className="mt-6 grid gap-3">
          {modo === 'embebido' && (
            <a href={enlaceChrome()} className="block rounded-xl border-2 border-oro bg-gradient-to-b from-[#d9b866] to-oro px-4 py-4 text-center text-lg font-extrabold text-tinta">
              Abrir en Chrome
            </a>
          )}
          {(modo === 'ios-otro' || modo === 'embebido' || modo === 'pc') && (
            <button onClick={copiar} className="rounded-xl border-2 border-linea bg-white px-4 py-3 text-lg font-extrabold">
              {copiado ? '✓ Enlace copiado' : '📋 Copiar enlace'}
            </button>
          )}
          <button onClick={onCerrar} className="rounded-xl bg-tinta px-4 py-3 text-lg font-extrabold text-white">
            Entendido
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}

/** Tarjeta grande para instalar. `siempre`: se muestra aunque se haya pospuesto (pantalla de bienvenida). */
export function TarjetaInstalar({ siempre = false }: { siempre?: boolean }) {
  const modo = useModo();
  const [guia, setGuia] = useState(false);
  const [oculta, setOculta] = useState(() => !siempre && pospuesta());
  if (fueInstaladaAhora())
    return (
      <div className="anim-entrar mb-4 rounded-2xl border-2 border-ok bg-ok-suave p-4 font-bold text-ok">
        ✓ App instalada. Ábrela desde el ícono dorado de tu pantalla de inicio.
      </div>
    );
  if (modo === 'instalada' || oculta || (modo === 'pc' && !siempre)) return null;
  const accion = async () => {
    if (modo === 'boton') await instalar();
    else setGuia(true);
  };
  return (
    <>
      <div className="anim-entrar mb-4 overflow-hidden rounded-2xl bg-tinta text-white shadow-[0_18px_40px_-20px_rgba(26,25,23,.9)]">
        <div className="flex items-center gap-4 p-4">
          <img src={recurso('icono-192.png')} alt="" className="h-16 w-16 shrink-0 rounded-2xl ring-2 ring-oro/40" />
          <div className="min-w-0">
            <p className="text-lg font-extrabold leading-tight">Instala la app en tu celular</p>
            <p className="mt-0.5 text-sm font-semibold text-[#d8d2c4]">Ábrela con un toque y úsala sin señal en mina</p>
          </div>
        </div>
        <div className="grid grid-cols-[1fr_auto] gap-2 px-4 pb-4">
          <button onClick={() => void accion()} className="rounded-xl bg-gradient-to-b from-[#e3c477] to-oro px-4 py-3 text-lg font-extrabold text-tinta active:scale-[0.98]">
            {modo === 'boton' ? '📲 Instalar ahora' : modo === 'embebido' ? 'Abrir en Chrome e instalar' : '📲 Cómo instalarla'}
          </button>
          {!siempre && (
            <button
              onClick={() => {
                posponer();
                setOculta(true);
              }}
              className="rounded-xl px-3 text-sm font-bold text-[#d8d2c4]"
            >
              Ahora no
            </button>
          )}
        </div>
      </div>
      {guia && <Guia modo={modo} onCerrar={() => setGuia(false)} />}
    </>
  );
}

/** Para pantallas sin tarjeta: solo indica si la app ya está instalada (no se usa en móvil instalado) */
export const mostrarInstalar = () => esMovil() && modoInstalar() !== 'instalada';
