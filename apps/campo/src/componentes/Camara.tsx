// Cámara dentro de la app. No hay selector de archivos: no se puede adjuntar desde la galería.
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { capturarDeVideo, type FotoTomada } from '../foto';
import { Boton } from '../ui';

export function Camara({ conGps, onFoto, onCerrar }: { conGps: boolean; onFoto: (f: FotoTomada) => void; onCerrar: () => void }) {
  const video = useRef<HTMLVideoElement>(null);
  const [error, setError] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const [lista, setLista] = useState(false);

  useEffect(() => {
    let stream: MediaStream | null = null;
    navigator.mediaDevices
      ?.getUserMedia({ video: { facingMode: { ideal: 'environment' }, width: { ideal: 1920 } }, audio: false })
      .then((s) => {
        stream = s;
        if (video.current) {
          video.current.srcObject = s;
          void video.current.play();
        }
      })
      .catch(() => setError('No se pudo abrir la cámara. Revisa el permiso de cámara del navegador.'));
    return () => stream?.getTracks().forEach((t) => t.stop());
  }, []);

  const disparar = async () => {
    if (!video.current || !video.current.videoWidth) return;
    setOcupado(true);
    try {
      onFoto(await capturarDeVideo(video.current, conGps));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setOcupado(false);
    }
  };

  // En un portal: así queda encima de todo (barra de guardar, navegación) aunque se abra dentro de una tarjeta
  return createPortal(
    <div className="fixed inset-0 z-[60] flex flex-col bg-black">
      {error ? (
        <p className="m-4 rounded-xl bg-papel p-4 font-bold text-mal">{error}</p>
      ) : (
        <video ref={video} playsInline muted onLoadedData={() => setLista(true)} className="min-h-0 flex-1 object-contain" />
      )}
      <div className="grid grid-cols-2 gap-3 bg-black p-4 pb-[max(16px,env(safe-area-inset-bottom))]">
        <Boton variante="neutro" onClick={onCerrar}>
          Cancelar
        </Boton>
        <Boton variante="exito" onClick={disparar} disabled={!!error || ocupado || !lista}>
          {ocupado ? 'Guardando…' : lista ? '📷 Tomar foto' : 'Abriendo cámara…'}
        </Boton>
      </div>
    </div>,
    document.body,
  );
}
