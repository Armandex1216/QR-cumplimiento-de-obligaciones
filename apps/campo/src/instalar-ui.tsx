// Franja para instalar la app en el celular (Chrome/Android con un toque; en iPhone, instrucción).
import { useEffect, useState } from 'react';
import { alCambiar, esIOS, instalar, puedeInstalar, yaInstalada } from './instalar';

export function InstalarApp() {
  const [, setN] = useState(0);
  const [cerrado, setCerrado] = useState(false);
  useEffect(() => alCambiar(() => setN((n) => n + 1)), []);
  if (cerrado || yaInstalada() || (!puedeInstalar() && !esIOS())) return null;
  return (
    <div className="flex items-center gap-3 bg-tinta px-3 py-2 text-sm font-bold text-white">
      {puedeInstalar() ? (
        <button onClick={() => void instalar()} className="flex-1 text-left">
          📲 Instalar la app en este celular
        </button>
      ) : (
        <span className="flex-1">📲 Instalar: Compartir ⬆️ → “Agregar a inicio”</span>
      )}
      <button onClick={() => setCerrado(true)} aria-label="Cerrar">
        ✕
      </button>
    </div>
  );
}
