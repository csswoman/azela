import { describe, it, expect } from 'vitest';
import { NetworkOnly } from 'serwist';
import { runtimeCaching, PUBLIC_CACHE } from './runtimeCaching';

const ORIGIN = 'https://app.test';
/** Effective strategy: first rule whose matcher/method accepts the request. */
function strategy(url: string, init: { headers?: Record<string, string>; mode?: RequestMode; dest?: string } = {}) {
  const u = new URL(url);
  const request = { method: 'GET', headers: new Headers(init.headers), mode: init.mode ?? 'cors', destination: init.dest ?? '' } as unknown as Request;
  const rule = runtimeCaching.find((r) => {
    if (r.method && r.method !== 'GET') return false;
    const m = r.matcher as (c: unknown) => boolean | object;
    return typeof m === 'function' ? !!m({ request, url: u, sameOrigin: u.origin === ORIGIN }) : (m as RegExp).test(u.href);
  })!;
  const h = rule.handler as { constructor: unknown; cacheName?: string };
  return h instanceof NetworkOnly ? 'network-only' : (h.cacheName ?? 'cached');
}

describe('runtimeCaching', () => {
  it.each([
    [`${ORIGIN}/api/health/summary`],
    [`${ORIGIN}/api/health/token`],
    [`${ORIGIN}/api/photo.jpg`],
    [`${ORIGIN}/auth/callback?code=1`],
    [`https://x.supabase.co/rest/v1/period_logs?select=*`],
    [`https://x.supabase.co/storage/v1/object/sign/photos/a.jpg?token=t`],
    [`https://x.supabase.co/storage/v1/object/public/photos/a.jpg`],
    [`https://cdn.example.com/a.png`],
    [`${ORIGIN}/_next/image?url=https%3A%2F%2Fx.supabase.co%2Fa.jpg&w=64&q=75`],
  ])('never caches %s', (url) => expect(strategy(url)).toBe('network-only'));

  it('never caches RSC payloads or navigations', () => {
    expect(strategy(`${ORIGIN}/log`, { headers: { RSC: '1' } })).toBe('network-only');
    expect(strategy(`${ORIGIN}/log`, { mode: 'navigate', dest: 'document' })).toBe('network-only');
  });
  it('caches public static assets in the versioned container', () => {
    expect(strategy(`${ORIGIN}/_next/static/chunks/a.js`)).toBe(PUBLIC_CACHE);
    expect(strategy(`${ORIGIN}/icons/icon-192.png`)).toBe(PUBLIC_CACHE);
    expect(strategy('https://fonts.gstatic.com/s/a.woff2')).toBe('public-fonts-v1');
  });
  it('falls through to network for everything else', () => {
    expect(strategy(`${ORIGIN}/something.bin`)).toBe('network-only');
  });
});
