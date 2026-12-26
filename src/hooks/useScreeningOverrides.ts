'use client';
import { useCallback, useEffect, useMemo, useSyncExternalStore } from 'react';
import type { ScreeningKey } from '@/lib/pmos/screening';
import {
  readScreeningOverrides, sanitizeScreeningOverrides, saveScreeningOverride, SCREENING_OVERRIDES_NAME,
  subscribeScreeningOverrides, writeScreeningOverrides, type ScreeningOverrides,
} from '@/lib/pmos/screeningOverrides';
import { createConfigSync, listenForRetry } from '@/lib/sync/configSync';
import { clearSyncStatus, publishSyncStatus } from '@/lib/sync/syncStatus';
import { fetchConfigRow, saveConfigRow } from '@/services/cycleConfigService';
import { useAppStore } from '@/stores/appStore';

const NONE: ScreeningOverrides = {};

/** Every check in a fixed order, null when unset: the sync compares and merges values check by check. */
type SyncValue = Record<ScreeningKey, ScreeningOverrides[ScreeningKey] | null>;
const toSync = (o: ScreeningOverrides): SyncValue => ({
  glucose: o.glucose ?? null, lipids: o.lipids ?? null, blood_pressure: o.blood_pressure ?? null, vitamin_b12: o.vitamin_b12 ?? null,
});

// useSyncExternalStore needs a stable snapshot between changes (per account).
let cacheOwner: string | null | undefined;
let cacheRaw = '';
let cacheValue: ScreeningOverrides = NONE;
function snapshotFor(userId: string | null): ScreeningOverrides {
  const fresh = readScreeningOverrides(userId);
  const raw = JSON.stringify(fresh);
  if (cacheOwner !== userId || raw !== cacheRaw) { cacheOwner = userId; cacheRaw = raw; cacheValue = fresh; }
  return cacheValue;
}

// Several cards call this hook; one sync engine per account serves them all.
type Engine = ReturnType<typeof createConfigSync<SyncValue>>;
let shared: { userId: string; s: Engine; refs: number; stopRetry: () => void } | null = null;
function acquire(userId: string) {
  if (shared?.userId === userId) { shared.refs++; return shared; }
  shared?.stopRetry();
  shared?.s.dispose();
  const s: Engine = createConfigSync<SyncValue>({
    userId,
    name: SCREENING_OVERRIDES_NAME,
    empty: toSync(NONE),
    getLocal: () => toSync(readScreeningOverrides(userId)),
    setLocal: (v) => writeScreeningOverrides(userId, sanitizeScreeningOverrides(v)),
    fetch: async () => {
      const r = await fetchConfigRow(userId, SCREENING_OVERRIDES_NAME);
      return r && { value: toSync(sanitizeScreeningOverrides(r.row[SCREENING_OVERRIDES_NAME])), updatedAt: r.updatedAt };
    },
    push: (value, baseAt) => saveConfigRow(userId, { [SCREENING_OVERRIDES_NAME]: value }, baseAt),
    isLive: () => useAppStore.getState().user?.id === userId,
    onState: (st) => publishSyncStatus(SCREENING_OVERRIDES_NAME, { ...st, resolve: (c) => s.resolve(c) }),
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
  if (shared === h) { shared = null; clearSyncStatus(SCREENING_OVERRIDES_NAME); }
}

/**
 * Check-up dates agreed with a clinician, external exams and review flags. The device's copy is
 * returned right away and merged with `cycle_config.screening_overrides`. Without connection, or
 * while the column does not exist, the local copy is used and stays unsynced.
 */
export function useScreeningOverrides() {
  const userId = useAppStore((s) => s.user?.id ?? null);
  const authReady = useAppStore((s) => s.authReady);
  const owner = authReady ? userId : null;
  const getSnapshot = useMemo(() => () => (authReady ? snapshotFor(owner) : NONE), [authReady, owner]);
  const overrides = useSyncExternalStore(subscribeScreeningOverrides, getSnapshot, () => NONE);
  useEffect(() => {
    if (!authReady || !userId) return;
    const h = acquire(userId);
    return () => release(h);
  }, [authReady, userId]);
  const save = useCallback((key: ScreeningKey, patch: Parameters<typeof saveScreeningOverride>[2], event: Parameters<typeof saveScreeningOverride>[3]) => {
    if (!authReady) return;
    saveScreeningOverride(owner, key, patch, event);
    if (owner && shared?.userId === owner) shared.s.edited();
  }, [authReady, owner]);
  return { overrides, save };
}
