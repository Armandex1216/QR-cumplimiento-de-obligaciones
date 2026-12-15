import type { ButtonHTMLAttributes, ReactNode } from 'react';

type Variante = 'primario' | 'secundario' | 'peligro' | 'exito' | 'neutro';

const ESTILOS: Record<Variante, string> = {
  primario: 'bg-[#0b3d91] text-white border-[#0b3d91]',
  secundario: 'bg-white text-[#0b3d91] border-[#0b3d91]',
  peligro: 'bg-[#b00020] text-white border-[#b00020]',
  exito: 'bg-[#0a7a2f] text-white border-[#0a7a2f]',
  neutro: 'bg-neutral-100 text-neutral-900 border-neutral-900',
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
      className={`min-h-14 w-full rounded-xl border-[3px] px-4 py-3 text-lg font-bold active:scale-[0.98] disabled:opacity-40 ${ESTILOS[variante]} ${className}`}
    >
      {children}
    </button>
  );
}

export function Pantalla({ titulo, children, volver }: { titulo: string; children: ReactNode; volver?: () => void }) {
  return (
    <main className="mx-auto max-w-xl px-4 pb-28 pt-3">
      <div className="mb-4 flex items-center gap-3">
        {volver && (
          <button onClick={volver} className="min-h-12 min-w-12 rounded-xl border-[3px] border-neutral-900 text-2xl font-bold" aria-label="Volver">
            ←
          </button>
        )}
        <h1 className="text-2xl font-extrabold leading-tight">{titulo}</h1>
      </div>
      {children}
    </main>
  );
}

export function Aviso({ tipo = 'info', children }: { tipo?: 'info' | 'error' | 'ok' | 'alerta'; children: ReactNode }) {
  const c = {
    info: 'border-[#0b3d91] bg-blue-50',
    error: 'border-[#b00020] bg-red-50 text-[#7a0016]',
    ok: 'border-[#0a7a2f] bg-green-50 text-[#064d1e]',
    alerta: 'border-[#b36b00] bg-amber-50 text-[#5c3700]',
  }[tipo];
  return <div className={`my-3 rounded-xl border-[3px] p-3 font-semibold ${c}`}>{children}</div>;
}

export function Etiqueta({ children }: { children: ReactNode }) {
  return <label className="mb-1 mt-3 block text-base font-bold">{children}</label>;
}
