// Generador de QR: hojas A5 listas para imprimir y pegar en cada área o sub-zona.
// El QR solo lleva códigos (DS024|AREA:<código>|ZONA:<código>), nunca datos personales.
import { useEffect, useMemo, useState } from 'react';
import QRCode from 'qrcode';
import { escribirEnlaceQR } from '@ds024/core';
import { EN_DESARROLLO } from '../config';
import { recurso } from '../ui';
import { ErrorMonitoreo, puntosQR, salir, type PuntoQR, type Sesion } from './api';
import { Franja, Hero } from './Monitoreo';

interface Hoja {
  clave: string;
  texto: string;
  area: PuntoQR;
  zona: PuntoQR['zonas'][number] | null;
}

const IMPRESION = `
@media print {
  @page { size: A5 portrait; margin: 0; }
  html, body { background: #fff !important; }
  .hoja-qr { width: 148mm; height: 210mm; margin: 0 !important; box-shadow: none !important; border: 0 !important;
             border-radius: 0 !important; break-after: page; page-break-after: always; }
  .hoja-qr:last-child { break-after: auto; page-break-after: auto; }
  * { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
}`;

export function GeneradorQR({ sesion, onVolver, onSalir }: { sesion: Sesion; onVolver: () => void; onSalir: () => void }) {
  const [puntos, setPuntos] = useState<PuntoQR[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [marcados, setMarcados] = useState<Set<string>>(new Set());
  const [prueba, setPrueba] = useState(EN_DESARROLLO);
  const [verInactivas, setVerInactivas] = useState(false);

  useEffect(() => {
    puntosQR(sesion)
      .then((p) => {
        setPuntos(p);
        // Por defecto: todo lo activo (área activa y sus sub-zonas activas)
        const s = new Set<string>();
        for (const a of p.filter((x) => x.activo)) {
          s.add(a.codigo);
          for (const z of a.zonas.filter((x) => x.activo)) s.add(`${a.codigo}/${z.codigo}`);
        }
        setMarcados(s);
      })
      .catch(async (e) => {
        if (e instanceof ErrorMonitoreo && e.sesionVencida) {
          await salir(sesion);
          onSalir();
          return;
        }
        setError((e as Error).message);
      });
  }, [sesion, onSalir]);

  // La app vive en la misma carpeta que este panel (dominio propio o /cumplimiento/ del portal)
  const base = useMemo(() => new URL('./', location.href).toString(), []);
  const visibles = useMemo(() => (puntos ?? []).filter((a) => verInactivas || a.activo), [puntos, verInactivas]);

  const hojas: Hoja[] = useMemo(() => {
    const out: Hoja[] = [];
    for (const a of puntos ?? []) {
      if (marcados.has(a.codigo)) out.push({ clave: a.codigo, texto: escribirEnlaceQR(base, a.codigo), area: a, zona: null });
      for (const z of a.zonas) {
        const k = `${a.codigo}/${z.codigo}`;
        if (marcados.has(k)) out.push({ clave: k, texto: escribirEnlaceQR(base, a.codigo, z.codigo), area: a, zona: z });
      }
    }
    return out;
  }, [puntos, marcados, base]);

  const alternar = (k: string) =>
    setMarcados((prev) => {
      const s = new Set(prev);
      if (s.has(k)) s.delete(k);
      else s.add(k);
      return s;
    });

  const todas = (v: boolean) => {
    const s = new Set<string>();
    if (v) for (const a of visibles) {
      s.add(a.codigo);
      for (const z of a.zonas) s.add(`${a.codigo}/${z.codigo}`);
    }
    setMarcados(s);
  };

  return (
    <div className="min-h-screen bg-arena">
      <style>{IMPRESION}</style>
      <div className="print:hidden">
        <Franja />
        <Hero
          derecha={
            <button onClick={onVolver} className="rounded-xl bg-white/10 px-3 py-2 text-sm font-bold text-[#d8d2c4] hover:bg-white/20">
              ← Volver al monitoreo
            </button>
          }
        >
          <h1 className="titulo-osw mt-6 text-4xl leading-none">
            Generar <span className="text-oro">QR</span>
          </h1>
          <p className="mt-2 font-semibold text-[#d8d2c4]">Una hoja A5 por área o sub-zona, lista para imprimir y pegar</p>
        </Hero>
      </div>

      <main className="relative z-10 mx-auto -mt-14 max-w-6xl px-4 pb-16 print:m-0 print:max-w-none print:p-0">
        <section className="rounded-2xl border border-linea bg-papel p-4 shadow-[0_10px_30px_-12px_rgba(26,25,23,.35)] print:hidden">
          {error && <p className="rounded-xl border-2 border-mal bg-mal-suave p-3 font-bold text-mal">{error}</p>}
          {!puntos && !error && <p className="font-semibold text-mut">Cargando áreas…</p>}
          {puntos && (
            <>
              <div className="flex flex-wrap items-center gap-3">
                <button onClick={() => todas(true)} className="rounded-xl border-2 border-linea px-3 py-2 text-sm font-bold">
                  Marcar todo
                </button>
                <button onClick={() => todas(false)} className="rounded-xl border-2 border-linea px-3 py-2 text-sm font-bold">
                  Desmarcar todo
                </button>
                <label className="flex items-center gap-2 text-sm font-semibold">
                  <input type="checkbox" className="!w-auto" checked={verInactivas} onChange={(e) => setVerInactivas(e.target.checked)} />
                  Mostrar áreas inactivas
                </label>
                <label className="flex items-center gap-2 text-sm font-semibold">
                  <input type="checkbox" className="!w-auto" checked={prueba} onChange={(e) => setPrueba(e.target.checked)} />
                  Rotular “QR de prueba”
                </label>
                <button
                  disabled={!hojas.length}
                  onClick={() => window.print()}
                  className="ml-auto rounded-xl bg-gradient-to-b from-[#d9b866] to-oro px-4 py-2.5 font-extrabold text-tinta disabled:opacity-50"
                >
                  🖨 Imprimir {hojas.length} {hojas.length === 1 ? 'hoja' : 'hojas'} A5
                </button>
              </div>

              <div className="mt-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                {visibles.map((a) => (
                  <div key={a.codigo} className={`rounded-xl border border-linea p-3 ${a.activo ? 'bg-white' : 'bg-arena opacity-75'}`}>
                    <label className="flex items-center gap-2 font-bold">
                      <input type="checkbox" className="!w-auto" checked={marcados.has(a.codigo)} onChange={() => alternar(a.codigo)} />
                      {a.nombre}
                      <span className="ml-auto text-xs font-bold text-oro3">{a.codigo}</span>
                    </label>
                    {!a.activo && <p className="mt-1 text-xs font-bold text-mal">Área inactiva: la app no la reconocerá aún</p>}
                    {a.zonas.map((z) => (
                      <label key={z.codigo} className="mt-1.5 flex items-center gap-2 pl-6 text-sm font-semibold">
                        <input
                          type="checkbox"
                          className="!w-auto"
                          checked={marcados.has(`${a.codigo}/${z.codigo}`)}
                          onChange={() => alternar(`${a.codigo}/${z.codigo}`)}
                        />
                        {z.nombre}
                        <span className="ml-auto text-xs text-mut">{z.codigo}</span>
                      </label>
                    ))}
                  </div>
                ))}
              </div>
              <p className="mt-3 text-sm font-semibold text-mut">
                Cada QR abre <b>{base}</b> directo en su área: se puede escanear con la cámara normal del celular o desde la app.
                <br />
                En la ventana de impresión elige tamaño <b>A5</b>, márgenes <b>Ninguno</b> y activa <b>Gráficos de fondo</b>. También puedes guardar como
                PDF.
              </p>
            </>
          )}
        </section>

        <section className="mt-6 flex flex-wrap justify-center gap-6 print:mt-0 print:block">
          {hojas.map((h) => (
            <HojaA5 key={h.clave} hoja={h} prueba={prueba} />
          ))}
        </section>
      </main>
    </div>
  );
}

function HojaA5({ hoja, prueba }: { hoja: Hoja; prueba: boolean }) {
  const [svg, setSvg] = useState('');
  useEffect(() => {
    QRCode.toString(hoja.texto, { type: 'svg', errorCorrectionLevel: 'M', margin: 1 }).then(setSvg);
  }, [hoja.texto]);

  return (
    <article className="hoja-qr flex h-[210mm] w-[148mm] flex-col overflow-hidden rounded-xl border border-linea bg-white shadow-[0_10px_30px_-12px_rgba(26,25,23,.35)]">
      <header className="flex items-center gap-3 bg-tinta px-[8mm] py-[5mm] text-white">
        <img src={recurso('img/logo-hochschild-blanco.png')} alt="Hochschild Mining" className="h-[11mm]" />
        <div className="ml-auto text-right">
          <p className="titulo-osw text-[15pt] leading-none text-oro">CUMPLIMIENTO DS 024</p>
          <p className="mt-1 text-[8pt] font-semibold text-[#d8d2c4]">Art. 38 Supervisores · Art. 44 Trabajadores</p>
        </div>
      </header>
      <div className="flex flex-1 flex-col items-center px-[10mm] pt-[7mm] text-center">
        <p className="titulo-osw text-[24pt] uppercase leading-tight">{hoja.zona ? hoja.zona.nombre : hoja.area.nombre}</p>
        {hoja.zona && <p className="text-[12pt] font-bold text-oro3">{hoja.area.nombre}</p>}
        <div className="mt-[5mm] w-[105mm]" dangerouslySetInnerHTML={{ __html: svg }} />
        <p className="mt-[5mm] text-[12pt] font-semibold">Escanea con la cámara de tu celular y llena tu checklist</p>
        <p className="mt-1 text-[10pt] font-bold text-mut">
          Código: {hoja.area.codigo}
          {hoja.zona ? ` / ${hoja.zona.codigo}` : ''}
        </p>
      </div>
      {prueba && <p className="bg-mal py-[3mm] text-center text-[10pt] font-extrabold tracking-wide text-white">QR DE PRUEBA – MÓDULO EN DESARROLLO</p>}
    </article>
  );
}
