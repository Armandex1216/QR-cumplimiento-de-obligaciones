import type { ButtonHTMLAttributes, ReactNode } from 'react';

/** Ruta a un archivo de /public que funciona tanto en la raíz como bajo /cumplimiento/ del portal */
export const recurso = (ruta: string) => `${import.meta.env.BASE_URL}${ruta.replace(/^\//, '')}`;

type Variante = 'primario' | 'secundario' | 'peligro' | 'exito' | 'neutro' | 'oscuro';

const ESTILOS: Record<Variante, string> = {
  primario: 'bg-gradient-to-b from-[#d9b866] to-oro text-tinta border-oro shadow-[0_10px_24px_-14px_rgba(154,116,34,.9)]',
  oscuro: 'bg-tinta text-white border-tinta',
  secundario: 'bg-papel text-tinta border-linea',
  peligro: 'bg-mal text-white border-mal',
  exito: 'bg-ok text-white border-ok',
  neutro: 'bg-arena text-tinta border-linea',
};

export function Boton({
  variante = 'primario',
  className = '',
  children,
  ...resto
}: ButtonHTMLAttributes<HTMLButtonElement> & { variante?: Variante }) {
  return (
    <button
      {...resto}
      className={`min-h-14 w-full rounded-2xl border-2 px-4 py-3 text-lg font-extrabold transition active:scale-[0.98] disabled:opacity-40 ${ESTILOS[variante]} ${className}`}
    >
      {children}
    </button>
  );
}

/** Encabezado oscuro con logo, como el Portal de Seguridad. `pie`: barra fija abajo (p. ej. Guardar). */
export function Pantalla({
  titulo,
  children,
  volver,
  sub,
  extra,
  pie,
  conNav = false,
}: {
  titulo: string;
  children: ReactNode;
  volver?: () => void;
  sub?: string;
  extra?: ReactNode;
  pie?: ReactNode;
  conNav?: boolean;
}) {
  return (
    <>
      <header className="relative overflow-hidden bg-[radial-gradient(120%_140%_at_85%_-20%,#3b3427_0%,#1a1917_55%)] px-4 pb-12 pt-3 text-white">
        <div className="pointer-events-none absolute -bottom-20 -right-16 h-56 w-56 rounded-full border-[28px] border-oro/15" />
        <div className="relative mx-auto flex max-w-xl items-center gap-3">
          {volver ? (
            <button
              onClick={volver}
              className="grid h-12 w-12 place-items-center rounded-2xl bg-white/10 text-oro2 active:bg-white/20"
              aria-label="Volver"
            >
              <svg viewBox="0 0 24 24" className="h-7 w-7" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round">
                <path d="M15 5l-7 7 7 7" />
              </svg>
            </button>
          ) : (
            <img src={recurso('img/logo-hochschild-blanco.png')} alt="Hochschild Mining" className="h-9" />
          )}
          <div className="ml-auto">{extra}</div>
        </div>
        <h1 className="titulo-osw relative mx-auto mt-3 max-w-xl text-[1.9rem] leading-[1.1]">{titulo}</h1>
        {sub && <p className="relative mx-auto mt-1 max-w-xl text-base font-semibold text-[#d8d2c4]">{sub}</p>}
      </header>
      <main className={`anim-entrar relative z-10 mx-auto -mt-7 max-w-xl rounded-t-[28px] bg-crema px-4 pt-5 ${pie ? 'pb-36' : conNav ? 'pb-32' : 'pb-12'}`}>
        {children}
      </main>
      {pie && (
        <div className="fixed inset-x-0 bottom-0 z-30 border-t border-linea bg-papel/95 px-4 pb-[max(12px,env(safe-area-inset-bottom))] pt-3 backdrop-blur">
          <div className="mx-auto max-w-xl">{pie}</div>
        </div>
      )}
    </>
  );
}

export function Tarjeta({ children, className = '' }: { children: ReactNode; className?: string }) {
  return (
    <div className={`rounded-3xl border border-linea/70 bg-papel p-4 shadow-[0_12px_30px_-18px_rgba(26,25,23,.45)] ${className}`}>{children}</div>
  );
}

export function Aviso({ tipo = 'info', children }: { tipo?: 'info' | 'error' | 'ok' | 'alerta'; children: ReactNode }) {
  const c = {
    info: 'border-linea bg-papel',
    error: 'border-mal bg-mal-suave text-mal',
    ok: 'border-ok bg-ok-suave text-ok',
    alerta: 'border-oro bg-oro-suave text-tinta',
  }[tipo];
  return <div className={`my-3 rounded-2xl border-2 p-3 font-semibold ${c}`}>{children}</div>;
}

export function Etiqueta({ children }: { children: ReactNode }) {
  return <label className="mb-1 mt-3 block text-xs font-bold uppercase tracking-wider text-oro3">{children}</label>;
}

/** Barra de progreso simple (respondidos / total) */
export function Progreso({ valor, total, className = '' }: { valor: number; total: number; className?: string }) {
  const pct = total ? Math.round((valor / total) * 100) : 0;
  return (
    <div className={`h-2.5 overflow-hidden rounded-full bg-arena ring-1 ring-linea/60 ${className}`}>
      <div className={`h-full rounded-full transition-[width] duration-500 ${pct === 100 ? 'bg-ok' : 'bg-oro'}`} style={{ width: `${pct}%` }} />
    </div>
  );
}

/** Anillo de avance (cuota semanal) */
export function Anillo({ valor, meta, color = '#c39531', tam = 112 }: { valor: number; meta: number; color?: string; tam?: number }) {
  const r = 42;
  const c = 2 * Math.PI * r;
  const f = Math.min(1, meta ? valor / meta : 0);
  return (
    <svg viewBox="0 0 100 100" width={tam} height={tam} className="shrink-0 -rotate-90">
      <circle cx="50" cy="50" r={r} fill="none" stroke="#eee5d0" strokeWidth="11" />
      <circle cx="50" cy="50" r={r} fill="none" stroke={color} strokeWidth="11" strokeLinecap="round" strokeDasharray={`${c * f} ${c}`} className="transition-[stroke-dasharray] duration-700" />
    </svg>
  );
}
