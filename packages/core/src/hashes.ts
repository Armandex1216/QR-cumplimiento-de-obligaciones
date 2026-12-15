// Hashes de evidencias y PIN. Usa WebCrypto: funciona en navegador, Deno y Node 20+.

const enc = new TextEncoder();

function aHex(buf: ArrayBuffer): string {
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

export function aBase64(bytes: Uint8Array): string {
  let s = '';
  bytes.forEach((b) => (s += String.fromCharCode(b)));
  return btoa(s);
}

export function deBase64(b64: string): Uint8Array {
  const s = atob(b64);
  const out = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i);
  return out;
}

export async function sha256Hex(datos: ArrayBuffer | Uint8Array | string): Promise<string> {
  const buf = typeof datos === 'string' ? enc.encode(datos) : datos;
  return aHex(await crypto.subtle.digest('SHA-256', buf as BufferSource));
}

export const PIN_ITERACIONES = 100_000;

/** PBKDF2-SHA256 del PIN. Devuelve base64 de 32 bytes. */
export async function hashPin(pin: string, saltB64: string, iteraciones = PIN_ITERACIONES): Promise<string> {
  const clave = await crypto.subtle.importKey('raw', enc.encode(pin), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', hash: 'SHA-256', salt: deBase64(saltB64) as BufferSource, iterations: iteraciones },
    clave,
    256,
  );
  return aBase64(new Uint8Array(bits));
}

export async function verificarPin(pin: string, hash: string, saltB64: string, iteraciones: number): Promise<boolean> {
  if (!/^\d{4}$/.test(pin)) return false;
  const calc = await hashPin(pin, saltB64, iteraciones);
  // comparación de longitud constante
  if (calc.length !== hash.length) return false;
  let dif = 0;
  for (let i = 0; i < calc.length; i++) dif |= calc.charCodeAt(i) ^ hash.charCodeAt(i);
  return dif === 0;
}

export function nuevaSal(): string {
  return aBase64(crypto.getRandomValues(new Uint8Array(16)));
}

/**
 * dHash de 64 bits a partir de una imagen en escala de grises de 9×8 píxeles
 * (72 valores, fila por fila). Devuelve 16 caracteres hex.
 * Dos fotos "muy similares" tienen distancia de Hamming baja (≤ 6).
 */
export function dHash(gris9x8: ArrayLike<number>): string {
  if (gris9x8.length !== 72) throw new Error('dHash espera 9×8 = 72 valores');
  let bits = '';
  for (let y = 0; y < 8; y++) {
    for (let x = 0; x < 8; x++) bits += gris9x8[y * 9 + x] > gris9x8[y * 9 + x + 1] ? '1' : '0';
  }
  let hex = '';
  for (let i = 0; i < 64; i += 4) hex += parseInt(bits.slice(i, i + 4), 2).toString(16);
  return hex;
}

export function distanciaHamming(a: string, b: string): number {
  if (a.length !== b.length) return Infinity;
  let d = 0;
  for (let i = 0; i < a.length; i++) {
    let x = parseInt(a[i], 16) ^ parseInt(b[i], 16);
    while (x) {
      d += x & 1;
      x >>= 1;
    }
  }
  return d;
}
