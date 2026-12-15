// Lector de QR 100 % offline (html5-qrcode va dentro del paquete de la app).
import { useEffect, useRef, useState } from 'react';
import { Html5Qrcode } from 'html5-qrcode';
import { leerQR, type CodigoQR } from '@ds024/core';

export function Escaner({ onCodigo }: { onCodigo: (c: CodigoQR) => void }) {
  const [error, setError] = useState<string | null>(null);
  const listo = useRef(false);

  useEffect(() => {
    const lector = new Html5Qrcode('lector-qr', { verbose: false });
    let activo = false;
    lector
      .start(
        { facingMode: 'environment' },
        { fps: 10, qrbox: { width: 240, height: 240 } },
        (texto) => {
          if (listo.current) return;
          const c = leerQR(texto);
          if (!c) {
            setError('Este QR no es del sistema DS 024');
            return;
          }
          listo.current = true;
          onCodigo(c);
        },
        () => undefined,
      )
      .then(() => (activo = true))
      .catch(() => setError('No se pudo abrir la cámara. Revisa el permiso de cámara.'));
    return () => {
      if (activo) void lector.stop().catch(() => undefined);
    };
  }, [onCodigo]);

  return (
    <div>
      <div id="lector-qr" className="overflow-hidden rounded-xl border-[3px] border-neutral-900 bg-black" />
      {error && <p className="mt-3 rounded-xl border-[3px] border-[#b00020] bg-red-50 p-3 font-bold text-[#7a0016]">{error}</p>}
    </div>
  );
}
