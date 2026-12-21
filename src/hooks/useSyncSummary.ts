'use client';

import { useCallback, useEffect, useState } from 'react';
import { db } from '@/lib/offlineDb';
import { useAppStore } from '@/stores/appStore';
import { RECORDS_REFRESH_EVENT } from '@/lib/sync/recordEvents';
import { useSyncStatus } from '@/lib/sync/syncStatus';
import { countDirtyEnvelopes } from '@/lib/privacy/userStorage';
import { syncAll } from '@/hooks/useOfflineSync';
import {
  resolveVisualSyncState,
  type SyncCategoryCount,
  type VisualSyncState,
} from '@/lib/sync/syncState';

export interface SyncSummary {
  state: VisualSyncState;
  online: boolean;
  syncing: boolean;
  totalPending: number;
  configPending: number;
  conflictCount: number;
  categories: SyncCategoryCount[];
  refresh: () => Promise<void>;
  syncNow: () => Promise<void>;
}

const EMPTY_CATEGORIES: SyncCategoryCount[] = [
  { id: 'dailyLogs', es: 'Registro diario', en: 'Daily logs', totalLocal: 0, pending: 0, state: 'device' },
  { id: 'habitLogs', es: 'Hábitos', en: 'Habits', totalLocal: 0, pending: 0, state: 'device' },
  { id: 'pcosEntries', es: 'Síntomas y piel', en: 'Symptoms & skin', totalLocal: 0, pending: 0, state: 'device' },
  { id: 'workoutLogs', es: 'Entrenamientos', en: 'Workouts', totalLocal: 0, pending: 0, state: 'device' },
  { id: 'cycleSigns', es: 'Signos del ciclo', en: 'Cycle signs', totalLocal: 0, pending: 0, state: 'device' },
];

export function useSyncSummary(): SyncSummary {
  const userId = useAppStore((s) => s.user?.id ?? null);
  const syncItems = useSyncStatus((s) => s.items);
  const [online, setOnline] = useState(() => (typeof navigator === 'undefined' ? true : navigator.onLine));
  const [syncing, setSyncing] = useState(false);
  const [categories, setCategories] = useState<SyncCategoryCount[]>(EMPTY_CATEGORIES);
  const [configPending, setConfigPending] = useState(0);

  const conflictCount = Object.values(syncItems).filter((item) => item.conflicts && item.conflicts.length > 0).length;
  const storeUnsynced = Object.values(syncItems).filter((item) => item.unsynced).length;

  const refresh = useCallback(async () => {
    const signedIn = !!userId;
    const match = (r: { userId?: string }) => !userId || r.userId === userId;
    try {
      const [dailyAll, dailyPend, habitAll, habitPend, pmosAll, pmosPend, workAll, workPend, signAll, signPend] =
        await Promise.all([
          db.dailyLogs.filter(match).count(),
          db.dailyLogs.filter((r) => match(r) && (!r.synced || !!r.dirtyFields?.length)).count(),
          db.habitLogs.filter(match).count(),
          db.habitLogs.filter((r) => match(r) && !r.synced).count(),
          db.pcosEntries.filter(match).count(),
          db.pcosEntries.filter((r) => match(r) && !r.synced).count(),
          db.workoutLogs.filter(match).count(),
          db.workoutLogs.filter((r) => match(r) && !r.synced).count(),
          db.cycleSigns.filter(match).count(),
          db.cycleSigns.filter((r) => match(r) && !r.synced).count(),
        ]);

      const build = (
        id: SyncCategoryCount['id'],
        es: string,
        en: string,
        totalLocal: number,
        pending: number,
      ): SyncCategoryCount => ({
        id,
        es,
        en,
        totalLocal,
        pending,
        state: resolveVisualSyncState({ signedIn, pendingCount: pending }),
      });

      setCategories([
        build('dailyLogs', 'Registro diario', 'Daily logs', dailyAll, dailyPend),
        build('habitLogs', 'Hábitos', 'Habits', habitAll, habitPend),
        build('pcosEntries', 'Síntomas y piel', 'Symptoms & skin', pmosAll, pmosPend),
        build('workoutLogs', 'Entrenamientos', 'Workouts', workAll, workPend),
        build('cycleSigns', 'Signos del ciclo', 'Cycle signs', signAll, signPend),
      ]);
      setConfigPending(userId ? Math.max(countDirtyEnvelopes(userId), storeUnsynced) : 0);
    } catch {
      // IndexedDB unavailable or blocked
    }
  }, [userId, storeUnsynced]);

  const syncNow = useCallback(async () => {
    if (syncing || !userId || !online) return;
    setSyncing(true);
    try {
      await syncAll();
      window.dispatchEvent(new Event(RECORDS_REFRESH_EVENT));
      await refresh();
    } finally {
      setSyncing(false);
    }
  }, [syncing, userId, online, refresh]);

  useEffect(() => {
    void refresh();
    const onRefresh = () => { void refresh(); };
    const onOnline = () => { setOnline(true); void refresh(); };
    const onOffline = () => { setOnline(false); void refresh(); };
    window.addEventListener(RECORDS_REFRESH_EVENT, onRefresh);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') void refresh();
    }, 15_000);
    return () => {
      window.removeEventListener(RECORDS_REFRESH_EVENT, onRefresh);
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
      window.clearInterval(timer);
    };
  }, [refresh]);

  const recordPending = categories.reduce((sum, c) => sum + c.pending, 0);
  const totalPending = recordPending + configPending;
  const state = resolveVisualSyncState({
    signedIn: !!userId,
    pendingCount: totalPending,
    hasConflict: conflictCount > 0,
  });

  return {
    state,
    online,
    syncing,
    totalPending,
    configPending,
    conflictCount,
    categories,
    refresh,
    syncNow,
  };
}
