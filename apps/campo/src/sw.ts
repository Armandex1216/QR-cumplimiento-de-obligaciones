/// <reference lib="webworker" />
// Service worker: caché completo de la app (Workbox) + Background Sync de la cola de registros.
import { cleanupOutdatedCaches, createHandlerBoundToURL, precacheAndRoute } from 'workbox-precaching';
import { NavigationRoute, registerRoute } from 'workbox-routing';
import { SYNC_TAG } from './config';
import { sincronizar } from './sync';
import { sincronizarV3 } from './v3/datos';

declare let self: ServiceWorkerGlobalScope;

precacheAndRoute(self.__WB_MANIFEST);
cleanupOutdatedCaches();
registerRoute(new NavigationRoute(createHandlerBoundToURL('index.html'), { denylist: [/monitoreo/] }));

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));

interface SyncEvent extends ExtendableEvent {
  tag: string;
}

self.addEventListener('sync', (evento) => {
  const e = evento as SyncEvent;
  if (e.tag === SYNC_TAG) {
    e.waitUntil(
      Promise.all([sincronizar(), sincronizarV3()]).then(([a, b]) => {
        if (a.pendientes + b.pendientes > 0) throw new Error('quedan pendientes'); // el navegador reintentará
      }),
    );
  }
});
