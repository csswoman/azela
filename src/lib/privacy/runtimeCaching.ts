import { CacheFirst, ExpirationPlugin, NetworkOnly, StaleWhileRevalidate } from 'serwist';
import type { RuntimeCaching } from 'serwist';

type Ctx = { request: Request; url: URL; sameOrigin: boolean };

const DAY = 24 * 60 * 60;
/** Versioned so a worker never reads a container an older worker could still be writing to. */
export const PUBLIC_CACHE = 'public-static-v1';
export const FONT_CACHE = 'public-fonts-v1';
const STATIC_EXT = /\.(?:woff2?|ttf|otf|css|js|png|jpe?g|gif|svg|ico|webp)$/i;
const GOOGLE_FONT_HOSTS = ['fonts.gstatic.com', 'fonts.googleapis.com'];

/** Anything that can carry user data: API, auth, Supabase, RSC payloads, documents, _next/image (proxies private photos). */
function isPrivate({ request, url, sameOrigin }: Ctx): boolean {
  if (!sameOrigin) return !GOOGLE_FONT_HOSTS.includes(url.hostname);
  const p = url.pathname;
  return p.startsWith('/api/') || p.startsWith('/auth/') || p.startsWith('/_next/image') || p.startsWith('/_next/data/')
    || request.headers.get('RSC') === '1' || request.destination === 'document' || request.mode === 'navigate';
}

const isPublicStatic = (c: Ctx) =>
  !isPrivate(c) && c.sameOrigin && (c.url.pathname.startsWith('/_next/static/') || STATIC_EXT.test(c.url.pathname));

export const runtimeCaching: RuntimeCaching[] = [
  { matcher: isPrivate, method: 'GET', handler: new NetworkOnly() },
  {
    matcher: ({ url, sameOrigin }) => !sameOrigin && url.hostname === 'fonts.gstatic.com',
    handler: new CacheFirst({ cacheName: FONT_CACHE, plugins: [new ExpirationPlugin({ maxEntries: 16, maxAgeSeconds: 365 * DAY })] }),
  },
  {
    matcher: ({ url, sameOrigin }) => !sameOrigin && url.hostname === 'fonts.googleapis.com',
    handler: new StaleWhileRevalidate({ cacheName: FONT_CACHE, plugins: [new ExpirationPlugin({ maxEntries: 16, maxAgeSeconds: 7 * DAY })] }),
  },
  {
    matcher: isPublicStatic,
    handler: new StaleWhileRevalidate({ cacheName: PUBLIC_CACHE, plugins: [new ExpirationPlugin({ maxEntries: 64, maxAgeSeconds: 7 * DAY })] }),
  },
  { matcher: /.*/i, method: 'GET', handler: new NetworkOnly() },
];
