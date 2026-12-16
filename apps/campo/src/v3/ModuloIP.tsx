// IP (supervisión): cuadro de peligros identificados en el área y los controles aplicados.
// Si un peligro queda sin controlar, se marca como desviación (descripción, foto y plazo).
import { useRef, useState } from 'react';
import type { FotoTomada } from '../foto';
import { Aviso, Boton, Etiqueta, Pantalla, Tarjeta } from '../ui';
import { FotoCampo, guardarModulo, PlazoLevantamiento, type DesviacionNueva } from './comunes';
import type { AreaV3, PaqueteV3, SesionV3 } from './datos';

interface FilaIP {
  id: string;
  peligro: string;
  riesgo: string;
  controles: string;
  foto: FotoTomada | null;
  desviacion: boolean;
  plazo: string | null;
}
const nueva = (): FilaIP => ({ id: crypto.randomUUID(), peligro: '', riesgo: '', controles: '', foto: null, desviacion: false, plazo: null });

export function ModuloIP({
  sesion,
  paquete,
  area,
  onGuardado,
  onVolver,
}: {
  sesion: SesionV3;
  paquete: PaqueteV3;
  area: AreaV3;
  onGuardado: (uuid: string, resumen: string) => void;
  onVolver: () => void;
}) {
  const iniciado = useRef(new Date().toISOString());
  const [tarea, setTarea] = useState('');
  const [filas, setFilas] = useState<FilaIP[]>([nueva()]);
  const [marcar, setMarcar] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [guardando, setGuardando] = useState(false);

  const cambiar = (id: string, c: Partial<FilaIP>) => setFilas((fs) => fs.map((f) => (f.id === id ? { ...f, ...c } : f)));
  const usadas = filas.filter((f) => f.peligro.trim() || f.controles.trim());
  const malFila = (f: FilaIP) =>
    (f.peligro.trim() || f.controles.trim()) &&
    (!f.peligro.trim() || !f.controles.trim() || (f.desviacion && (!f.foto || !f.plazo)));

  const guardar = async () => {
    setMarcar(true);
    setError(null);
    if (!usadas.length) return setError('Registra al menos un peligro con su control');
    if (usadas.some(malFila)) return setError('Completa peligro y controles; las desviaciones necesitan foto y plazo');
    setGuardando(true);
    try {
      const desviaciones: DesviacionNueva[] = usadas
        .filter((f) => f.desviacion)
        .map((f) => ({
          id: crypto.randomUUID(),
          item_codigo: null,
          item_texto: `Peligro sin controlar: ${f.peligro.trim()}`,
          descripcion: `${f.riesgo.trim() ? `Riesgo: ${f.riesgo.trim()}. ` : ''}Control requerido: ${f.controles.trim()}`,
          criticidad: 'alta',
          plazo: f.plazo!,
          foto: f.foto!,
        }));
      const fotos = usadas.filter((f) => f.foto && !f.desviacion).map((f) => f.foto!);
      const resumen = `${usadas.length} peligro(s) identificados${desviaciones.length ? ` · ${desviaciones.length} desviación(es)` : ''}`;
      const uuid = await guardarModulo({
        sesion,
        area,
        modulo: 'IP',
        iniciado: iniciado.current,
        datos: {
          tarea: tarea.trim() || null,
          filas: usadas.map((f) => ({ peligro: f.peligro.trim(), riesgo: f.riesgo.trim(), controles: f.controles.trim(), foto_id: f.foto?.id ?? null, desviacion: f.desviacion })),
        },
        fotos,
        desviaciones,
        conteo: { total: usadas.length, C: usadas.length - desviaciones.length, NC: desviaciones.length, NA: 0 },
        resumen,
      });
      onGuardado(uuid, resumen);
    } catch (e) {
      setError(`No se pudo guardar: ${(e as Error).message}`);
      setGuardando(false);
    }
  };

  return (
    <Pantalla titulo="Identificación de peligros" sub={area.nombre} volver={onVolver}>
      <datalist id="peligros-cat">
        {paquete.peligros.map((p) => (
          <option key={p} value={p} />
        ))}
      </datalist>
      <Etiqueta>Actividad o zona recorrida (opcional)</Etiqueta>
      <input value={tarea} onChange={(e) => setTarea(e.target.value)} placeholder="Ej.: recorrido por la zona de recepción" />
      {filas.map((f, i) => (
        <Tarjeta key={f.id} className={`mt-4 ${marcar && malFila(f) ? 'border-2 border-mal' : ''}`}>
          <div className="flex items-center justify-between">
            <p className="titulo-osw text-lg">Peligro {i + 1}</p>
            {filas.length > 1 && (
              <button onClick={() => setFilas((fs) => fs.filter((x) => x.id !== f.id))} className="text-sm font-bold text-mal underline">
                Quitar
              </button>
            )}
          </div>
          <div className="grid grid-cols-1 gap-x-3 sm:grid-cols-2">
            <div>
              <Etiqueta>Peligro</Etiqueta>
              <input list="peligros-cat" value={f.peligro} onChange={(e) => cambiar(f.id, { peligro: e.target.value })} placeholder="Ej.: piso con derrame de aceite" />
            </div>
            <div>
              <Etiqueta>Riesgo (opcional)</Etiqueta>
              <input value={f.riesgo} onChange={(e) => cambiar(f.id, { riesgo: e.target.value })} placeholder="Ej.: caída al mismo nivel" />
            </div>
          </div>
          <Etiqueta>Controles que aplicas o se deben aplicar</Etiqueta>
          <textarea rows={2} value={f.controles} onChange={(e) => cambiar(f.id, { controles: e.target.value })} placeholder="Ej.: limpiar con kit antiderrame y señalizar" />
          <label className="mt-3 flex items-center gap-2 font-bold">
            <input type="checkbox" className="!w-auto" checked={f.desviacion} onChange={(e) => cambiar(f.id, { desviacion: e.target.checked })} />
            Queda pendiente: registrar como desviación
          </label>
          <FotoCampo foto={f.foto} onFoto={(x) => cambiar(f.id, { foto: x })} texto={f.desviacion ? 'Foto de la desviación (obligatoria)' : 'Foto (opcional)'} falta={marcar && f.desviacion && !f.foto} />
          {f.desviacion && <PlazoLevantamiento criticidad="alta" valor={f.plazo} onCambio={(p) => cambiar(f.id, { plazo: p })} falta={marcar && !f.plazo} />}
        </Tarjeta>
      ))}
      <Boton variante="secundario" className="mt-4" onClick={() => setFilas((fs) => [...fs, nueva()])}>
        ＋ Agregar otro peligro
      </Boton>
      {error && <Aviso tipo="error">{error}</Aviso>}
      <Boton className="mt-4" onClick={guardar} disabled={guardando}>
        {guardando ? 'Guardando…' : 'Guardar y enviar'}
      </Boton>
    </Pantalla>
  );
}
