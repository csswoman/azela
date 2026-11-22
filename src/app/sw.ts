/// <reference no-default-lib="true" />
/// <reference lib="esnext" />
/// <reference lib="webworker" />
import { purgePrivateCaches } from '@/lib/privacy/cache';
import { runtimeCaching } from '@/lib/privacy/runtimeCaching';
import type { PrecacheEntry, SerwistGlobalConfig } from 'serwist';
import { Serwist } from 'serwist';

declare global {
  interface WorkerGlobalScope extends SerwistGlobalConfig {
    __SW_MANIFEST: (PrecacheEntry | string)[] | undefined;
  }
}

declare const self: ServiceWorkerGlobalScope;

const serwist = new Serwist({
  precacheEntries: self.__SW_MANIFEST,
  skipWaiting: true,
  clientsClaim: true,
  navigationPreload: true,
  runtimeCaching,
  fallbacks: {
    entries: [
      {
        url: '/~offline',
        matcher({ request }) {
          return request.destination === 'document';
        },
      },
    ],
  },
});

// Drop containers the old default rules filled with health responses; wait so activation finishes only when clean.
self.addEventListener('activate', (event) => event.waitUntil(purgePrivateCaches(self.caches)));
// A previous worker's in-flight request can finish after the purge and recreate a legacy cache; sweep again (throttled).
// Both listeners go before serwist.addEventListeners(): in Chromium (tested) a fetch listener added after it never ran.
let lastSweep = 0;
self.addEventListener('fetch', (event) => {
  if (Date.now() - lastSweep < 5_000) return;
  lastSweep = Date.now();
  event.waitUntil(purgePrivateCaches(self.caches).catch(() => undefined));
});
serwist.addEventListeners();

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const url = (event.notification.data as { url?: string } | undefined)?.url ?? '/log?tab=meds';
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((list) => {
      for (const c of list) {
        if ('focus' in c) { c.navigate(url); return c.focus(); }
      }
      return self.clients.openWindow(url);
    }),
  );
});
