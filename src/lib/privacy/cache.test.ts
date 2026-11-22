import { describe, it, expect } from 'vitest';
import { purgePrivateCaches, LEGACY_CACHE_NAMES } from './cache';

function fakeStorage(names: string[], failOn?: string) {
  const set = new Set(names);
  return {
    set,
    storage: {
      keys: async () => [...set],
      delete: async (n: string) => { if (n === failOn) throw new Error('boom'); return set.delete(n); },
    } as unknown as CacheStorage,
  };
}

describe('purgePrivateCaches', () => {
  it('removes legacy caches and keeps precache and public ones', async () => {
    const { set, storage } = fakeStorage(['apis', 'pages-rsc', 'cross-origin', 'serwist-precache-v2-x', 'public-static-v1']);
    await purgePrivateCaches(storage);
    expect([...set].sort()).toEqual(['public-static-v1', 'serwist-precache-v2-x']);
  });
  it('is repeatable', async () => {
    const { set, storage } = fakeStorage(['apis']);
    await purgePrivateCaches(storage); await purgePrivateCaches(storage);
    expect(set.size).toBe(0);
  });
  it('does nothing without CacheStorage', async () => {
    await expect(purgePrivateCaches(undefined)).resolves.toBeUndefined();
  });
  it('propagates delete failures so cleanup is not reported as done', async () => {
    const { storage } = fakeStorage(['apis', 'others'], 'others');
    await expect(purgePrivateCaches(storage)).rejects.toThrow('boom');
  });
  it('covers the containers the old default rules wrote health data to', () => {
    for (const n of ['apis', 'cross-origin', 'others', 'pages', 'pages-rsc', 'pages-rsc-prefetch']) expect(LEGACY_CACHE_NAMES).toContain(n);
  });
});
