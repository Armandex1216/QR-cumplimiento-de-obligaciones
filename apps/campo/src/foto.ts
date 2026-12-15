// Fotos tomadas SOLO con la cámara dentro de la app: compresión, SHA-256, dHash y GPS.
import { dHash, sha256Hex } from '@ds024/core';

export interface Gps {
  lat: number;
  lng: number;
  precision_m: number;
}

export interface FotoTomada {
  id: string;
  blob: Blob;
  sha256: string;
  phash: string;
  tomada_en: string;
  gps: Gps | null;
  url: string; // object URL para vista previa
}

const LADO_MAX = 1280;
const CALIDAD = 0.7;

export function obtenerGps(timeoutMs = 6000): Promise<Gps | null> {
  if (!('geolocation' in navigator)) return Promise.resolve(null);
  return new Promise((resolver) => {
    navigator.geolocation.getCurrentPosition(
      (p) => resolver({ lat: p.coords.latitude, lng: p.coords.longitude, precision_m: Math.round(p.coords.accuracy) }),
      () => resolver(null),
      { enableHighAccuracy: true, timeout: timeoutMs, maximumAge: 60_000 },
    );
  });
}

function hashPerceptual(fuente: HTMLCanvasElement): string {
  const c = document.createElement('canvas');
  c.width = 9;
  c.height = 8;
  const ctx = c.getContext('2d', { willReadFrequently: true })!;
  ctx.drawImage(fuente, 0, 0, 9, 8);
  const px = ctx.getImageData(0, 0, 9, 8).data;
  const gris: number[] = [];
  for (let i = 0; i < px.length; i += 4) gris.push(0.299 * px[i] + 0.587 * px[i + 1] + 0.114 * px[i + 2]);
  return dHash(gris);
}

/** Captura el cuadro actual del video, lo reduce a 1280 px y lo guarda como JPEG 0,7 */
export async function capturarDeVideo(video: HTMLVideoElement, conGps: boolean): Promise<FotoTomada> {
  const escala = Math.min(1, LADO_MAX / Math.max(video.videoWidth, video.videoHeight));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(video.videoWidth * escala);
  canvas.height = Math.round(video.videoHeight * escala);
  canvas.getContext('2d')!.drawImage(video, 0, 0, canvas.width, canvas.height);
  const tomada_en = new Date().toISOString();
  const [blob, gps] = await Promise.all([
    new Promise<Blob>((ok, mal) => canvas.toBlob((b) => (b ? ok(b) : mal(new Error('No se pudo crear la foto'))), 'image/jpeg', CALIDAD)),
    conGps ? obtenerGps() : Promise.resolve(null),
  ]);
  const sha256 = await sha256Hex(await blob.arrayBuffer());
  return {
    id: crypto.randomUUID(),
    blob,
    sha256,
    phash: hashPerceptual(canvas),
    tomada_en,
    gps,
    url: URL.createObjectURL(blob),
  };
}
