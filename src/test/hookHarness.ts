/**
 * Minimal stand-in for React so hooks can run in Vitest's Node environment (no DOM, no jsdom).
 * It supports the hooks this app's account-scoped hooks use and re-renders synchronously after a state change.
 * It does not model StrictMode or concurrent rendering; browser runs cover those.
 */
import { createStore } from 'zustand/vanilla';

interface Instance {
  slots: any[];
  idx: number;
  effects: { deps?: unknown[]; cleanup?: void | (() => void) }[];
  pendingEffects: (() => void)[];
  rendering: boolean;
  dirty: boolean;
  unmounted: boolean;
  render: () => void;
}
let cur: Instance | null = null;
const depsChanged = (a?: unknown[], b?: unknown[]) => !a || !b || a.length !== b.length || a.some((v, i) => !Object.is(v, b[i]));
const slot = <T,>(init: () => T): [T, number] => {
  const inst = cur!;
  const i = inst.idx++;
  if (!(i in inst.slots)) inst.slots[i] = init();
  return [inst.slots[i] as T, i];
};

function useState<T>(init: T | (() => T)) {
  const inst = cur!;
  const [box] = slot(() => ({ v: typeof init === 'function' ? (init as () => T)() : init }));
  const set = (next: T | ((p: T) => T)) => {
    const v = typeof next === 'function' ? (next as (p: T) => T)(box.v) : next;
    if (Object.is(v, box.v)) return;
    box.v = v;
    inst.render();
  };
  return [box.v, set] as const;
}
function useRef<T>(init: T) { return slot(() => ({ current: init }))[0]; }
function useMemo<T>(fn: () => T, deps: unknown[]) {
  const [box] = slot<{ deps?: unknown[]; v?: T }>(() => ({}));
  if (depsChanged(box.deps, deps)) { box.v = fn(); box.deps = deps; }
  return box.v as T;
}
const useCallback = <T extends (...a: any[]) => any>(fn: T, deps: unknown[]) => useMemo(() => fn, deps);
function useEffect(fn: () => void | (() => void), deps?: unknown[]) {
  const inst = cur!;
  const [, i] = slot(() => 0);
  const e = (inst.effects[i] ??= {});
  if (depsChanged(e.deps, deps)) {
    inst.pendingEffects.push(() => {
      if (typeof e.cleanup === 'function') e.cleanup();
      e.cleanup = fn();
    });
    e.deps = deps;
  }
}
function useSyncExternalStore<T>(subscribe: (cb: () => void) => () => void, getSnapshot: () => T) {
  const inst = cur!;
  const [box] = slot<{ unsub?: () => void }>(() => ({}));
  if (!box.unsub) {
    box.unsub = subscribe(() => { if (!inst.unmounted) inst.render(); });
    (inst as any).unsubs = [...((inst as any).unsubs ?? []), box.unsub];
  }
  return getSnapshot();
}
const useDebugValue = () => undefined;

export const reactShim = { useState, useRef, useMemo, useCallback, useEffect, useSyncExternalStore, useDebugValue };
export const reactModule = { ...reactShim, default: reactShim };

const mounted = new Set<() => void>();
/** Unmounts every hook still mounted; call in afterEach so subscriptions do not leak between tests. */
export const cleanupHooks = () => { mounted.forEach((u) => u()); mounted.clear(); };

export function renderHook<T>(hook: () => T) {
  const result = { current: undefined as T };
  const inst: Instance = {
    slots: [], idx: 0, effects: [], pendingEffects: [], rendering: false, dirty: false, unmounted: false,
    render() {
      if (inst.unmounted) return;
      if (inst.rendering) { inst.dirty = true; return; }
      inst.rendering = true;
      try {
        do {
          inst.dirty = false;
          inst.idx = 0;
          cur = inst;
          try { result.current = hook(); } finally { cur = null; }
          const run = inst.pendingEffects.splice(0);
          run.forEach((f) => f());
        } while (inst.dirty);
      } finally {
        inst.rendering = false;
      }
    },
  };
  inst.render();
  const unmount = () => {
    if (inst.unmounted) return;
    inst.unmounted = true;
    mounted.delete(unmount);
    {
      inst.effects.forEach((e) => typeof e.cleanup === 'function' && e.cleanup());
      ((inst as any).unsubs ?? []).forEach((u: () => void) => u?.());
    }
  };
  mounted.add(unmount);
  return { result, rerender: () => inst.render(), unmount };
}

/** Same shape as the app store's `user` / `authReady` slice, hookable through the shim. */
export function createAppStoreMock() {
  const api = createStore<{ user: { id: string } | null; authReady: boolean }>(() => ({ user: null, authReady: false }));
  const useAppStore = Object.assign(
    <S,>(sel: (s: ReturnType<typeof api.getState>) => S) => useSyncExternalStore(api.subscribe, () => sel(api.getState())),
    { getState: api.getState, setState: api.setState },
  );
  return useAppStore;
}

/** A Storage-like map plus a window that can dispatch events (e.g. 'storage'). */
export function installBrowser() {
  const m = new Map<string, string>();
  const storage = {
    get length() { return m.size; },
    key: (i: number) => Array.from(m.keys())[i] ?? null,
    getItem: (k: string) => m.get(k) ?? null,
    setItem: (k: string, v: string) => void m.set(k, v),
    removeItem: (k: string) => void m.delete(k),
    keys: () => Array.from(m.keys()),
    dump: () => Object.fromEntries(m),
  };
  Object.assign(globalThis, { localStorage: storage, window: Object.assign(new EventTarget(), { localStorage: storage }) });
  return storage;
}
export const flush = async (n = 5) => { for (let i = 0; i < n; i++) await Promise.resolve(); };
