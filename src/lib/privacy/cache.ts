/**
 * Cache containers the old default Serwist rules (defaultCache) filled with API,
 * HTML/RSC and arbitrary cross-origin responses. Names come from
 * @serwist/turbopack 9.5.13 (src/index.worker.ts). The precache is NOT listed on purpose.
 */
export const LEGACY_CACHE_NAMES = [
  'apis', 'cross-origin', 'others', 'pages', 'pages-rsc', 'pages-rsc-prefetch', 'next-data',
  'static-data-assets', 'static-image-assets', 'next-image',
  'google-fonts-webfonts', 'google-fonts-stylesheets', 'static-font-assets', 'next-static-js-assets',
  'static-js-assets', 'static-style-assets', 'static-audio-assets', 'static-video-assets',
] as const;

/** Deletes legacy/private caches. Idempotent; a failed delete rejects so callers never report a clean device. */
export async function purgePrivateCaches(storage: CacheStorage | undefined = globalThis.caches): Promise<void> {
  if (!storage) return;
  const existing = new Set(await storage.keys());
  await Promise.all(LEGACY_CACHE_NAMES.filter((n) => existing.has(n)).map((n) => storage.delete(n)));
}
