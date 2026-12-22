import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

const h = vi.hoisted(() => ({
  pantryByUser: {} as Record<string, any[]>,
  frequentByUser: {} as Record<string, any[]>,
  pantryCalls: 0,
  frequentCalls: 0,
  failPantry: false,
  hold: false,
  held: [] as (() => void)[],
  who: { id: null as string | null },
  listeners: new Map<string, Set<() => void>>(),
}));

vi.mock('react', async () => (await import('../test/hookHarness')).reactModule);
vi.mock('@/stores/appStore', async () => ({
  useAppStore: (await import('../test/hookHarness')).createAppStoreMock(),
}));
vi.mock('@/services/plannerService', () => ({
  listPantry: () => {
    h.pantryCalls += 1;
    const who = h.who.id;
    const shouldFail = h.failPantry;
    return new Promise((resolve, reject) => {
      const done = () => {
        if (shouldFail) reject(new Error('network error'));
        else resolve(who ? (h.pantryByUser[who] ?? []) : []);
      };
      if (h.hold) h.held.push(done);
      else done();
    });
  },
  listFrequentMeals: () => {
    h.frequentCalls += 1;
    const who = h.who.id;
    return new Promise((resolve) => {
      const done = () => resolve(who ? (h.frequentByUser[who] ?? []) : []);
      if (h.hold) h.held.push(done);
      else done();
    });
  },
}));

import { renderHook, flush, cleanupHooks } from '../test/hookHarness';
import { useAppStore } from '@/stores/appStore';
import { PANTRY_CHANGED_EVENT } from '@/lib/sync/recordEvents';
import { resetPantryDataCache, usePantryData } from './usePantryData';

const switchTo = (id: string | null, authReady = true) => {
  h.who.id = id;
  (useAppStore as any).setState({ user: id ? { id } : null, authReady });
};

const emitWindowEvent = (name: string) => {
  const set = h.listeners.get(name);
  if (set) set.forEach((cb) => cb());
};

beforeEach(() => {
  resetPantryDataCache();
  h.pantryByUser = {
    a: [
      { id: 'p1', name: 'Tomate', expiresAt: null, quantity: null },
      { id: 'p2', name: 'Lechuga', expiresAt: null, quantity: null },
    ],
    b: [{ id: 'p3', name: 'Avena', expiresAt: null, quantity: null }],
  };
  h.frequentByUser = {
    a: [{ id: 'f1', slot: 'dinner', title: 'Ensalada tibia', ingredients: ['tomate', 'lechuga'], readyInMinutes: 10, recipeId: null, useCount: 3, lastUsedAt: null }],
    b: [],
  };
  h.pantryCalls = 0;
  h.frequentCalls = 0;
  h.failPantry = false;
  h.hold = false;
  h.held = [];
  h.who.id = null;
  h.listeners.clear();

  vi.stubGlobal('window', {
    addEventListener: (name: string, cb: () => void) => {
      if (!h.listeners.has(name)) h.listeners.set(name, new Set());
      h.listeners.get(name)!.add(cb);
    },
    removeEventListener: (name: string, cb: () => void) => {
      h.listeners.get(name)?.delete(cb);
    },
  });

  (useAppStore as any).setState({ user: null, authReady: false });
});

afterEach(() => {
  cleanupHooks();
  vi.unstubAllGlobals();
});

describe('usePantryData', () => {
  it('does not load before auth is ready', async () => {
    const hook = renderHook(() => usePantryData());
    await flush();
    expect(hook.result.current.pantryStatus).toBe('idle');
    expect(h.pantryCalls).toBe(0);
    expect(h.frequentCalls).toBe(0);
  });

  it('does not load when disabled', async () => {
    switchTo('a');
    const hook = renderHook(() => usePantryData({ enabled: false }));
    await flush();
    expect(hook.result.current.pantryItems).toEqual([]);
    expect(h.pantryCalls).toBe(0);
    expect(h.frequentCalls).toBe(0);
  });

  it('reports guest state without calling backend services', async () => {
    switchTo(null, true);
    const hook = renderHook(() => usePantryData({ enabled: true }));
    await flush();
    expect(hook.result.current.pantryStatus).toBe('guest');
    expect(hook.result.current.frequentStatus).toBe('guest');
    expect(h.pantryCalls).toBe(0);
    expect(h.frequentCalls).toBe(0);
  });

  it('loads pantry and frequent meals and shares the read per user', async () => {
    switchTo('a');
    const hook1 = renderHook(() => usePantryData({ enabled: true }));
    await flush();
    expect(hook1.result.current.pantryStatus).toBe('ready');
    expect(hook1.result.current.pantryItems.map((i) => i.name)).toEqual(['Tomate', 'Lechuga']);
    expect(hook1.result.current.frequentMeals.map((m) => m.title)).toEqual(['Ensalada tibia']);
    expect(h.pantryCalls).toBe(1);
    expect(h.frequentCalls).toBe(1);

    // Second consumer for the same user reuses the ready snapshot without extra calls.
    const hook2 = renderHook(() => usePantryData({ enabled: true }));
    await flush();
    expect(hook2.result.current.pantryItems.map((i) => i.name)).toEqual(['Tomate', 'Lechuga']);
    expect(h.pantryCalls).toBe(1);
    expect(h.frequentCalls).toBe(1);
  });

  it('exposes error status and recovers on retry', async () => {
    switchTo('a');
    h.failPantry = true;
    const hook = renderHook(() => usePantryData({ enabled: true }));
    await flush();
    expect(hook.result.current.pantryStatus).toBe('error');
    expect(hook.result.current.frequentStatus).toBe('ready');

    h.failPantry = false;
    await hook.result.current.refresh();
    await flush();
    expect(hook.result.current.pantryStatus).toBe('ready');
    expect(hook.result.current.pantryItems).toHaveLength(2);
  });

  it('refreshes when pantry changed event is dispatched', async () => {
    switchTo('a');
    const hook = renderHook(() => usePantryData({ enabled: true }));
    await flush();
    expect(hook.result.current.pantryItems).toHaveLength(2);

    h.pantryByUser.a = [...h.pantryByUser.a, { id: 'p9', name: 'Pepino', expiresAt: null, quantity: null }];
    emitWindowEvent(PANTRY_CHANGED_EVENT);
    await flush();
    expect(hook.result.current.pantryItems.map((i) => i.name)).toEqual(['Tomate', 'Lechuga', 'Pepino']);
  });

  it('clears data on sign-out and ignores late responses from the previous account', async () => {
    switchTo('a');
    h.hold = true;
    const hook = renderHook(() => usePantryData({ enabled: true }));
    await flush();
    const lateA = h.held.splice(0);

    h.hold = false;
    switchTo('b');
    await flush();
    expect(hook.result.current.pantryItems.map((i) => i.name)).toEqual(['Avena']);

    // Resolve stale A responses: must not overwrite B.
    lateA.forEach((fn) => fn());
    await flush();
    expect(hook.result.current.pantryItems.map((i) => i.name)).toEqual(['Avena']);
    expect(hook.result.current.frequentMeals).toEqual([]);

    // Sign out clears everything.
    switchTo(null);
    await flush();
    expect(hook.result.current.pantryStatus).toBe('guest');
    expect(hook.result.current.pantryItems).toEqual([]);
    expect(hook.result.current.frequentMeals).toEqual([]);
  });
});
