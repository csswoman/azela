'use client';
import { useCallback, useEffect, useMemo, useSyncExternalStore } from 'react';
import { clearSyncStatus, publishSyncStatus } from '@/lib/sync/syncStatus';
import { createConfigSync, listenForRetry } from '@/lib/sync/configSync';
import { fetchConfigRow, saveConfigRow } from '@/services/cycleConfigService';
import {
  DEFAULT_DISPLAY_PREFS, loadDisplayPrefs, parseDisplayPrefs, saveDisplayPrefs, subscribeDisplayPrefs,
  type DisplayPrefs,
} from '@/lib/displayPrefs';
import { removeLegacyGlobalKeys } from '@/lib/privacy/userStorage';
import { useAppStore } from '@/stores/appStore';

// useSyncExternalStore needs a stable snapshot between changes (per account).
let cacheOwner: string | null | undefined;
let cacheRaw = '';
let cacheValue: DisplayPrefs = DEFAULT_DISPLAY_PREFS;
function snapshotFor(userId: string | null): DisplayPrefs {
  const fresh = loadDisplayPrefs(userId);
  const raw = JSON.stringify(fresh);
  if (cacheOwner !== userId || raw !== cacheRaw) { cacheOwner = userId; cacheRaw = raw; cacheValue = fresh; }
  return cacheValue;
}

// Many components call this hook; one sync engine per account serves them all.
type Engine = ReturnType<typeof createConfigSync<DisplayPrefs>>;
let shared: { userId: string; s: Engine; refs: number; stopRetry: () => void } | null = null;
function acquire(userId: string) {
  if (shared?.userId === userId) { shared.refs++; return shared; }
  shared?.stopRetry();
  shared?.s.dispose();
  const s: Engine = createConfigSync<DisplayPrefs>({
    userId,
    name: 'display_prefs',
    empty: DEFAULT_DISPLAY_PREFS,
    getLocal: () => loadDisplayPrefs(userId),
    setLocal: (v) => saveDisplayPrefs(userId, v),
    fetch: async () => {
      const r = await fetchConfigRow(userId, 'display_prefs');
      return r && { value: parseDisplayPrefs(r.row.display_prefs), updatedAt: r.updatedAt };
    },
    push: (value, baseAt) => saveConfigRow(userId, { display_prefs: value }, baseAt),
    isLive: () => useAppStore.getState().user?.id === userId,
    onState: (st) => publishSyncStatus('display_prefs', { ...st, resolve: (c) => s.resolve(c) }),
  });
  shared = { userId, s, refs: 1, stopRetry: listenForRetry(() => void s.sync()) };
  void s.sync();
  return shared;
}
function release(h: NonNullable<typeof shared>) {
  if (--h.refs > 0) return;
  h.stopRetry();
  h.s.flush();
  h.s.dispose();
  if (shared === h) { shared = null; clearSyncStatus('display_prefs'); }
}
/**
 * Display preferences. The local copy of the current account is returned right away. An edit made
 * offline stays "unsynced" and is retried; on load it is merged with `cycle_config.display_prefs`
 * (plan 005). If the column does not exist yet the local copy is used.
 */
export function useDisplayPrefs() {
  const userId = useAppStore((s) => s.user?.id ?? null);
  const authReady = useAppStore((s) => s.authReady);
  // Until auth resolves nothing personal is read.
  const owner = authReady ? userId : null;
  const getSnapshot = useMemo(() => () => (authReady ? snapshotFor(owner) : DEFAULT_DISPLAY_PREFS), [authReady, owner]);
  const prefs = useSyncExternalStore(subscribeDisplayPrefs, getSnapshot, () => DEFAULT_DISPLAY_PREFS);
  useEffect(() => {
    if (!authReady) return;
    removeLegacyGlobalKeys();
    if (!userId) return;
    const h = acquire(userId);
    return () => release(h);
  }, [authReady, userId]);
  const update = useCallback(async (patch: Partial<DisplayPrefs>) => {
    if (!authReady) return;
    saveDisplayPrefs(owner, { ...loadDisplayPrefs(owner), ...patch });
    if (owner && shared?.userId === owner) shared.s.edited();
  }, [authReady, owner]);
  return { prefs, hideNumbers: prefs.hideNumbers, hidePredictions: prefs.hidePredictions, update };
}
