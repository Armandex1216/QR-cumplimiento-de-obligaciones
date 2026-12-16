import { useEffect, useState } from 'react';
import { EN_DESARROLLO } from '../config';
import { db, leerKV } from '../db';

/** Franja "en desarrollo" + indicador de conexión y pendientes, siempre visibles arriba */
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

  const fecha = ultima
    ? new Date(ultima).toLocaleString('es-PE', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })
    : 'nunca';

  return (
    <div className="sticky top-0 z-40">
      {EN_DESARROLLO && (
        <div className="bg-oro px-3 py-1.5 text-center text-sm font-extrabold text-tinta">
          Módulo en desarrollo – los datos pueden ser de prueba
        </div>
      )}
      <div className={`flex items-center justify-between px-3 py-2 text-sm font-bold text-white ${enLinea ? 'bg-ok' : 'bg-tinta2'}`}>
        <span>
          {enLinea ? 'En línea' : 'Sin conexión'} · {pendientes} {pendientes === 1 ? 'por enviar' : 'por enviar'}
        </span>
        <span>Última sync: {fecha}</span>
      </div>
    </div>
  );
}
