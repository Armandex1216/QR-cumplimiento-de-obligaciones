// Instalación de la app (PWA). Chrome/Android avisa con "beforeinstallprompt", que puede llegar
// antes de que se dibuje la pantalla: se guarda aquí desde el arranque.
interface EventoInstalar extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

let evento: EventoInstalar | null = null;
let recienInstalada = false;
const oyentes = new Set<() => void>();
const avisar = () => oyentes.forEach((f) => f());

window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  evento = e as EventoInstalar;
  avisar();
});
window.addEventListener('appinstalled', () => {
  evento = null;
  recienInstalada = true;
  avisar();
});

export const yaInstalada = () =>
  window.matchMedia?.('(display-mode: standalone)').matches ||
  window.matchMedia?.('(display-mode: fullscreen)').matches ||
  (navigator as Navigator & { standalone?: boolean }).standalone === true;

export const fueInstaladaAhora = () => recienInstalada;

const ua = () => navigator.userAgent;
export const esIOS = () => /iphone|ipad|ipod/i.test(ua()) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
export const esAndroid = () => /android/i.test(ua());
export const esMovil = () => esIOS() || esAndroid();

/**
 * Situación del celular para instalar:
 * - 'boton': Chrome/Edge/Samsung ofrece instalar con un toque
 * - 'ios-safari': iPhone en Safari → Compartir → Agregar a inicio
 * - 'ios-otro': iPhone en Chrome/Firefox/otra app → hay que abrir en Safari
 * - 'embebido': navegador dentro de WhatsApp, Facebook, Instagram, Google Lens… → abrir en Chrome
 * - 'android-menu': Android sin aviso todavía → menú ⋮ → Instalar aplicación
 * - 'pc': computadora
 */
export type ModoInstalar = 'instalada' | 'boton' | 'ios-safari' | 'ios-otro' | 'embebido' | 'android-menu' | 'pc';

export function modoInstalar(): ModoInstalar {
  if (yaInstalada()) return 'instalada';
  if (evento) return 'boton';
  const u = ua();
  const embebido = /FBAN|FBAV|Instagram|Line\/|WhatsApp|GSA\/|; wv\)|MicroMessenger|TikTok|Snapchat/i.test(u);
  if (esIOS()) {
    if (embebido || /CriOS|FxiOS|EdgiOS|OPiOS/i.test(u)) return 'ios-otro';
    return 'ios-safari';
  }
  if (esAndroid()) return embebido ? 'embebido' : 'android-menu';
  return 'pc';
}

/** Enlace que en Android abre esta misma dirección en Chrome (sale de WhatsApp, Lens, etc.) */
export function enlaceChrome(): string {
  const u = new URL(location.href);
  return `intent://${u.host}${u.pathname}${u.search}#Intent;scheme=https;package=com.android.chrome;S.browser_fallback_url=${encodeURIComponent(u.href)};end`;
}

export const puedeInstalar = () => evento !== null;

export function alCambiar(f: () => void): () => void {
  oyentes.add(f);
  return () => oyentes.delete(f);
}

export async function instalar(): Promise<boolean> {
  if (!evento) return false;
  await evento.prompt();
  const { outcome } = await evento.userChoice;
  evento = null;
  avisar();
  return outcome === 'accepted';
}

// "Ahora no": se vuelve a ofrecer a los 3 días
const CLAVE = 'instalar_pospuesto';
export const pospuesta = () => {
  try {
    return Date.now() - Number(localStorage.getItem(CLAVE) ?? 0) < 3 * 86_400_000;
  } catch {
    return false;
  }
};
export const posponer = () => {
  try {
    localStorage.setItem(CLAVE, String(Date.now()));
  } catch {
    /* sin almacenamiento: solo se oculta en esta visita */
  }
};
