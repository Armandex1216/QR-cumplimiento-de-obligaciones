#!/usr/bin/env node
// Genera hash PBKDF2 de un PIN de 4 dígitos para cargar en ds024_trabajadores.
// Uso: node scripts/hash-pin.mjs 1234
import { webcrypto as crypto } from 'node:crypto';

const pin = process.argv[2];
if (!/^\d{4}$/.test(pin ?? '')) {
  console.error('Uso: node scripts/hash-pin.mjs <PIN de 4 dígitos>');
  process.exit(1);
}
const iter = 100_000;
const sal = crypto.getRandomValues(new Uint8Array(16));
const clave = await crypto.subtle.importKey('raw', new TextEncoder().encode(pin), 'PBKDF2', false, ['deriveBits']);
const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: sal, iterations: iter }, clave, 256);
console.log(JSON.stringify({ pin_hash: Buffer.from(bits).toString('base64'), pin_salt: Buffer.from(sal).toString('base64'), pin_iter: iter }));
