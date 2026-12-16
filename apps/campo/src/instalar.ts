// Instalación de la app (PWA). Chrome/Android avisa con "beforeinstallprompt", que puede llegar
// antes de que se dibuje la pantalla de inicio: se guarda aquí desde el arranque.
interface EventoInstalar extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

let evento: EventoInstalar | null = null;
const oyentes = new Set<() => void>();
const avisar = () => oyentes.forEach((f) => f());

window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  evento = e as EventoInstalar;
  avisar();
});
window.addEventListener('appinstalled', () => {
  evento = null;
  avisar();
});

export const yaInstalada = () =>
  window.matchMedia?.('(display-mode: standalone)').matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;

export const esIOS = () => /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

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
