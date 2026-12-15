// Utilidades compartidas de las Edge Functions de campo.
import { createClient, type SupabaseClient } from 'npm:@supabase/supabase-js@2';

export const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

export function json(cuerpo: unknown, status = 200): Response {
  return new Response(JSON.stringify(cuerpo), { status, headers: { ...CORS, 'Content-Type': 'application/json' } });
}

/** Cliente con service_role: solo existe en el servidor (variable de entorno de Supabase). */
export function admin(): SupabaseClient {
  return createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
    auth: { persistSession: false },
  });
}

const enc = new TextEncoder();

export async function sha256Hex(s: string): Promise<string> {
  const buf = await crypto.subtle.digest('SHA-256', enc.encode(s));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

function deBase64(b64: string): Uint8Array {
  const s = atob(b64);
  const out = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i);
  return out;
}

function aBase64(bytes: Uint8Array): string {
  let s = '';
  bytes.forEach((b) => (s += String.fromCharCode(b)));
  return btoa(s);
}

/** Igual que hashPin de packages/core: PBKDF2-SHA256, 32 bytes en base64 */
export async function hashPin(pin: string, saltB64: string, iter: number): Promise<string> {
  const clave = await crypto.subtle.importKey('raw', enc.encode(pin), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', hash: 'SHA-256', salt: deBase64(saltB64), iterations: iter },
    clave,
    256,
  );
  return aBase64(new Uint8Array(bits));
}

export function nuevoToken(): string {
  return aBase64(crypto.getRandomValues(new Uint8Array(32))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

/** Devuelve el trabajador dueño de un token de sesión de campo, o null */
export async function trabajadorDeToken(sb: SupabaseClient, token: unknown): Promise<string | null> {
  if (typeof token !== 'string' || token.length < 20) return null;
  const hash = await sha256Hex(token);
  const { data } = await sb
    .from('ds024_sesiones_campo')
    .select('id, trabajador_id, ds024_trabajadores!inner(activo)')
    .eq('token_hash', hash)
    .eq('revocada', false)
    .maybeSingle();
  // deno-lint-ignore no-explicit-any
  if (!data || !(data as any).ds024_trabajadores?.activo) return null;
  await sb.from('ds024_sesiones_campo').update({ ultima_vez: new Date().toISOString() }).eq('id', data.id);
  return data.trabajador_id as string;
}
