export const SUPABASE_URL = (import.meta.env.VITE_SUPABASE_URL as string | undefined)?.replace(/\/$/, '') ?? '';
export const SUPABASE_ANON_KEY = (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined) ?? '';
export const EN_DESARROLLO = String(import.meta.env.VITE_MODULO_EN_DESARROLLO ?? 'true') === 'true';
export const APP_VERSION = '0.1.0';
export const SYNC_TAG = 'ds024-sync';
