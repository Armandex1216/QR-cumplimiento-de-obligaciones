import { useEffect, useRef } from 'react';
import { Boton } from '../ui';

/** Firma en pantalla. Devuelve un PNG. */
export function Firma({ onListo, etiqueta = 'Firma aquí con el dedo' }: { onListo: (png: Blob | null) => void; etiqueta?: string }) {
  const lienzo = useRef<HTMLCanvasElement>(null);
  const dibujando = useRef(false);
  const trazos = useRef(0);

  useEffect(() => {
    const c = lienzo.current!;
    const r = c.getBoundingClientRect();
    c.width = r.width * devicePixelRatio;
    c.height = r.height * devicePixelRatio;
    const ctx = c.getContext('2d')!;
    ctx.scale(devicePixelRatio, devicePixelRatio);
    ctx.lineWidth = 3;
    ctx.lineCap = 'round';
    ctx.strokeStyle = '#000';
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, r.width, r.height);
  }, []);

  const punto = (e: React.PointerEvent) => {
    const r = lienzo.current!.getBoundingClientRect();
    return [e.clientX - r.left, e.clientY - r.top] as const;
  };

  const exportar = () =>
    lienzo.current!.toBlob((b) => onListo(trazos.current > 0 ? b : null), 'image/png');

  const limpiar = () => {
    const c = lienzo.current!;
    const ctx = c.getContext('2d')!;
    ctx.fillRect(0, 0, c.width, c.height);
    trazos.current = 0;
    onListo(null);
  };

  return (
    <div>
      <p className="mb-1 font-bold">{etiqueta}</p>
      <canvas
        ref={lienzo}
        className="h-44 w-full touch-none rounded-xl border-[3px] border-neutral-900 bg-white"
        onPointerDown={(e) => {
          dibujando.current = true;
          const [x, y] = punto(e);
          const ctx = lienzo.current!.getContext('2d')!;
          ctx.beginPath();
          ctx.moveTo(x, y);
          lienzo.current!.setPointerCapture(e.pointerId);
        }}
        onPointerMove={(e) => {
          if (!dibujando.current) return;
          const [x, y] = punto(e);
          const ctx = lienzo.current!.getContext('2d')!;
          ctx.lineTo(x, y);
          ctx.stroke();
        }}
        onPointerUp={() => {
          dibujando.current = false;
          trazos.current += 1;
          exportar();
        }}
      />
      <Boton variante="neutro" className="mt-2" onClick={limpiar}>
        Borrar firma
      </Boton>
    </div>
  );
}
