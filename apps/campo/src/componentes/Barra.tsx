import { useEffect, useState } from 'react';
import { EN_DESARROLLO } from '../config';
import { db, leerKV } from '../db';

/** Una sola franja delgada arriba: conexión y pendientes (y "prueba" mientras el módulo está en desarrollo) */
export function Barra({ version }: { version: number }) {
  const [enLinea, setEnLinea] = useState(navigator.onLine);
  const [pendientes, setPendientes] = useState(0);
  const [ultima, setUltima] = useState<number | undefined>();

  useEffect(() => {
    const on = () => setEnLinea(true);
    const off = () => setEnLinea(false);
    window.addEventListener('online', on);
    window.addEventListener('offline', off);
    return () => {
      window.removeEventListener('online', on);
      window.removeEventListener('offline', off);
    };
  }, []);

  useEffect(() => {
    let vivo = true;
    (async () => {
      const n =
        (await db.m_registros.where('estado').anyOf('pendiente', 'error', 'enviando').count()) +
        (await db.m_levantamientos.where('estado').anyOf('pendiente', 'error', 'enviando').count());
      const u = await leerKV<number>('ultima_sync');
      if (vivo) {
        setPendientes(n);
        setUltima(u);
      }
    })();
    return () => {
      vivo = false;
    };
  }, [version]);

  const hora = ultima ? new Date(ultima).toLocaleTimeString('es-PE', { hour: '2-digit', minute: '2-digit' }) : null;
  const estado = !enLinea
    ? pendientes
      ? `Sin señal · ${pendientes} guardado${pendientes === 1 ? '' : 's'} en el celular`
      : 'Sin señal · puedes seguir trabajando'
    : pendientes
      ? `Enviando ${pendientes}…`
      : hora
        ? `Todo enviado · ${hora}`
        : 'En línea';

  return (
    <div className="sticky top-0 z-40 flex items-center gap-2 bg-tinta px-3 pb-1.5 pt-[max(6px,env(safe-area-inset-top))] text-[13px] font-bold text-[#e9e3d4]">
      <span className={`h-2.5 w-2.5 shrink-0 rounded-full ${enLinea ? (pendientes ? 'bg-oro' : 'bg-[#4fd18b]') : 'bg-[#e05a4f]'}`} />
      <span className="truncate">{estado}</span>
      {EN_DESARROLLO && <span className="ml-auto shrink-0 rounded-full bg-oro px-2 py-0.5 text-[11px] font-black uppercase text-tinta">Prueba</span>}
    </div>
  );
}
