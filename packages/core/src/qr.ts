import type { CodigoQR } from './tipos';

/**
 * Formato del código: DS024|AREA:<código>|ZONA:<código o vacío>
 * El QR impreso lleva un enlace a la app con ese código en ?qr=…, para que la cámara normal del celular
 * abra la app directo en el área. Solo códigos: nunca datos personales.
 */
export function leerQR(texto: string): CodigoQR | null {
  const limpio = texto.trim();
  if (/^https?:\/\//i.test(limpio)) {
    try {
      const qr = new URL(limpio).searchParams.get('qr');
      return qr && !/^https?:/i.test(qr) ? leerQR(qr) : null;
    } catch {
      return null;
    }
  }
  const partes = limpio.split('|');
  if (partes[0] !== 'DS024') return null;
  let area: string | null = null;
  let zona: string | null = null;
  for (const p of partes.slice(1)) {
    const i = p.indexOf(':');
    if (i < 0) continue;
    const clave = p.slice(0, i).trim().toUpperCase();
    const valor = p.slice(i + 1).trim().toUpperCase();
    if (clave === 'AREA') area = valor || null;
    if (clave === 'ZONA') zona = valor || null;
  }
  if (!area || !/^[A-Z0-9-]+$/.test(area)) return null;
  if (zona && !/^[A-Z0-9-]+$/.test(zona)) return null;
  return { area, zona };
}

export function escribirQR(area: string, zona?: string | null): string {
  return `DS024|AREA:${area.toUpperCase()}|ZONA:${(zona ?? '').toUpperCase()}`;
}

/** Enlace que va impreso en el QR: abre la app (base) directo en el área o sub-zona. */
export function escribirEnlaceQR(base: string, area: string, zona?: string | null): string {
  const u = new URL(base);
  u.hash = '';
  u.search = '';
  u.searchParams.set('qr', escribirQR(area, zona));
  return u.toString();
}
