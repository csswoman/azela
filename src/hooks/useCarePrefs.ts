'use client';
import { useCallback, useEffect, useMemo, useSyncExternalStore } from 'react';
import { clearSyncStatus, publishSyncStatus } from '@/lib/sync/syncStatus';
import { createConfigSync, listenForRetry } from '@/lib/sync/configSync';
import { fetchConfigRow, saveConfigRow } from '@/services/cycleConfigService';
import {
  CARE_PREFS_STORAGE_NAME,
  DEFAULT_CARE_PREFS,
  buildCarePrefsReset,
  getBrowserTimezone,
  getModulePrefs,
  isModuleScheduledOnDate,
  loadCarePrefs,
  moveModule,
  parseCarePrefs,
  parseModuleOrder,
  patchModulePrefs,
  saveCarePrefs,
  serializeModuleOrder,
  subscribeCarePrefs,
  type CareModuleId,
  type CareModulePrefs,
  type CarePrefs,
} from '@/lib/carePrefs';
import { useAppStore } from '@/stores/appStore';

// useSyncExternalStore needs a stable snapshot between changes (per account).
let cacheOwner: string | null | undefined;
let cacheRaw = '';
let cacheValue: CarePrefs = DEFAULT_CARE_PREFS;

function snapshotFor(userId: string | null): CarePrefs {
  const fresh = loadCarePrefs(userId);
  const raw = JSON.stringify(fresh);
  if (cacheOwner !== userId || raw !== cacheRaw) {
    cacheOwner = userId;
    cacheRaw = raw;
    cacheValue = fresh;
  }
  return cacheValue;
}

type Engine = ReturnType<typeof createConfigSync<CarePrefs>>;
let shared: { userId: string; s: Engine; refs: number; stopRetry: () => void } | null = null;

function acquire(userId: string) {
  if (shared?.userId === userId) {
    shared.refs++;
    return shared;
  }
  shared?.stopRetry();
  shared?.s.dispose();
  const s: Engine = createConfigSync<CarePrefs>({
    userId,
    name: CARE_PREFS_STORAGE_NAME,
    empty: DEFAULT_CARE_PREFS,
    getLocal: () => loadCarePrefs(userId),
    setLocal: (v) => saveCarePrefs(userId, v),
    fetch: async () => {
      const r = await fetchConfigRow(userId, CARE_PREFS_STORAGE_NAME);
      return r && { value: parseCarePrefs(r.row[CARE_PREFS_STORAGE_NAME]), updatedAt: r.updatedAt };
    },
    push: (value, baseAt) => saveConfigRow(userId, { [CARE_PREFS_STORAGE_NAME]: value }, baseAt),
    isLive: () => useAppStore.getState().user?.id === userId,
    onState: (st) => publishSyncStatus(CARE_PREFS_STORAGE_NAME, { ...st, resolve: (c) => s.resolve(c) }),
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
  if (shared === h) {
    shared = null;
    clearSyncStatus(CARE_PREFS_STORAGE_NAME);
  }
}

/**
 * Account-scoped personal care preferences (`cycle_config.care_prefs`).
 * Returned immediately from localStorage, merged field-by-field via `createConfigSync`,
 * and falls back gracefully to localStorage if the column is not yet installed.
 */
export function useCarePrefs() {
  const userId = useAppStore((s) => s.user?.id ?? null);
  const authReady = useAppStore((s) => s.authReady);
  const owner = authReady ? userId : null;

  const getSnapshot = useMemo(
    () => () => (authReady ? snapshotFor(owner) : DEFAULT_CARE_PREFS),
    [authReady, owner],
  );
  const prefs = useSyncExternalStore(subscribeCarePrefs, getSnapshot, () => DEFAULT_CARE_PREFS);

  useEffect(() => {
    if (!authReady || !userId) return;
    const h = acquire(userId);
    return () => release(h);
  }, [authReady, userId]);

  const update = useCallback(
    (patch: Partial<CarePrefs>) => {
      if (!authReady) return;
      const current = loadCarePrefs(owner);
      saveCarePrefs(owner, parseCarePrefs({ ...current, ...patch }));
      if (owner && shared?.userId === owner) shared.s.edited();
    },
    [authReady, owner],
  );

  const updateModule = useCallback(
    (id: CareModuleId, patch: Partial<CareModulePrefs>) => {
      update(patchModulePrefs(id, patch));
    },
    [update],
  );

  const reorderModule = useCallback(
    (id: CareModuleId, direction: 'up' | 'down') => {
      const current = loadCarePrefs(owner);
      const next = moveModule(parseModuleOrder(current.moduleOrder), id, direction);
      update({ moduleOrder: serializeModuleOrder(next) });
    },
    [owner, update],
  );

  const reset = useCallback(() => {
    if (!authReady) return;
    saveCarePrefs(owner, buildCarePrefsReset(getBrowserTimezone()));
    if (owner && shared?.userId === owner) shared.s.edited();
  }, [authReady, owner]);

  const moduleOrder = useMemo(() => parseModuleOrder(prefs.moduleOrder), [prefs.moduleOrder]);

  const getModule = useCallback((id: CareModuleId) => getModulePrefs(prefs, id), [prefs]);

  const isModuleActive = useCallback(
    (id: CareModuleId, isoDate: string) => isModuleScheduledOnDate(prefs, id, isoDate),
    [prefs],
  );

  return {
    prefs,
    moduleOrder,
    update,
    updateModule,
    reorderModule,
    reset,
    getModule,
    isModuleActive,
  };
}
