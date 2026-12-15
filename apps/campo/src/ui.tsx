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
      className={`min-h-14 w-full rounded-xl border-2 px-4 py-3 text-lg font-extrabold transition active:scale-[0.98] disabled:opacity-40 ${ESTILOS[variante]} ${className}`}
    >
      {children}
    </button>
  );
}

/** Encabezado oscuro con logo, como el Portal de Seguridad y Evaluaciones */
export function Pantalla({ titulo, children, volver, sub }: { titulo: string; children: ReactNode; volver?: () => void; sub?: string }) {
  return (
    <>
      <header className="relative overflow-hidden bg-[radial-gradient(120%_140%_at_85%_-20%,#3b3427_0%,#1a1917_55%)] px-4 pb-14 pt-4 text-white">
        <div className="pointer-events-none absolute -bottom-16 -right-16 h-56 w-56 rounded-full border-[28px] border-oro/15" />
        <div className="relative mx-auto flex max-w-xl items-center gap-3">
          {volver ? (
            <button
              onClick={volver}
              className="grid min-h-12 min-w-12 place-items-center rounded-xl border border-oro/40 bg-white/10 text-2xl font-bold text-oro2"
              aria-label="Volver"
            >
              ←
            </button>
          ) : (
            <img src={recurso('img/logo-hochschild-blanco.png')} alt="Hochschild Mining" className="h-10" />
          )}
          <span className="ml-auto rounded-full border border-oro/40 bg-oro/20 px-3 py-1 text-xs font-bold uppercase tracking-wider text-oro2">
            DS 024-2016-EM
          </span>
        </div>
        <h1 className="titulo-osw relative mx-auto mt-5 max-w-xl text-3xl leading-tight">{titulo}</h1>
        {sub && <p className="relative mx-auto mt-1 max-w-xl text-base font-semibold text-[#d8d2c4]">{sub}</p>}
      </header>
      <main className="relative z-10 mx-auto -mt-8 max-w-xl rounded-t-[28px] bg-crema px-4 pb-28 pt-5">{children}</main>
    </>
  );
}

export function Tarjeta({ children, className = '' }: { children: ReactNode; className?: string }) {
  return (
    <div className={`rounded-2xl border border-linea bg-papel p-4 shadow-[0_10px_30px_-12px_rgba(26,25,23,.35)] ${className}`}>{children}</div>
  );
}

export function Aviso({ tipo = 'info', children }: { tipo?: 'info' | 'error' | 'ok' | 'alerta'; children: ReactNode }) {
  const c = {
    info: 'border-linea bg-papel',
    error: 'border-mal bg-mal-suave text-mal',
    ok: 'border-ok bg-ok-suave text-ok',
    alerta: 'border-oro bg-oro-suave text-tinta',
  }[tipo];
  return <div className={`my-3 rounded-xl border-2 p-3 font-semibold ${c}`}>{children}</div>;
}

export function Etiqueta({ children }: { children: ReactNode }) {
  return <label className="mb-1 mt-3 block text-xs font-bold uppercase tracking-wider text-oro3">{children}</label>;
}
