'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { useAppStore } from '@/stores/appStore';
import { PANTRY_CHANGED_EVENT, RECORDS_REFRESH_EVENT } from '@/lib/sync/recordEvents';
import {
  listFrequentMeals,
  listPantry,
  type FrequentMeal,
  type PantryItem,
} from '@/services/plannerService';

export type PantryLoadStatus = 'idle' | 'guest' | 'loading' | 'ready' | 'error';

interface PantrySnapshot {
  ownerId: string;
  pantryItems: PantryItem[];
  frequentMeals: FrequentMeal[];
  pantryStatus: PantryLoadStatus;
  frequentStatus: PantryLoadStatus;
  promise: Promise<void> | null;
}

const snapshots = new Map<string, PantrySnapshot>();

/** Test helper to clear the shared per-account cache. */
export function resetPantryDataCache() {
  snapshots.clear();
}

export function usePantryData(options: { enabled?: boolean } = {}) {
  const { enabled = true } = options;
  const userId = useAppStore((s) => s.user?.id ?? null);
  const authReady = useAppStore((s) => s.authReady);

  const [pantryItems, setPantryItemsState] = useState<PantryItem[]>([]);
  const [frequentMeals, setFrequentMealsState] = useState<FrequentMeal[]>([]);
  const [pantryStatus, setPantryStatus] = useState<PantryLoadStatus>('idle');
  const [frequentStatus, setFrequentStatus] = useState<PantryLoadStatus>('idle');

  const loadId = useRef(0);
  const owner = useRef<string | null | undefined>(undefined);

  const applySnapshot = useCallback((snap: PantrySnapshot | null, status: PantryLoadStatus) => {
    if (!snap) {
      setPantryItemsState([]);
      setFrequentMealsState([]);
      setPantryStatus(status);
      setFrequentStatus(status);
      return;
    }
    setPantryItemsState(snap.pantryItems);
    setFrequentMealsState(snap.frequentMeals);
    setPantryStatus(snap.pantryStatus);
    setFrequentStatus(snap.frequentStatus);
  }, []);

  const fetchAll = useCallback(async (force = false) => {
    if (!authReady) return;
    if (!userId) {
      applySnapshot(null, 'guest');
      return;
    }
    if (!enabled) return;

    const mine = ++loadId.current;
    let snap = snapshots.get(userId);

    if (!force && snap && snap.pantryStatus === 'ready' && snap.frequentStatus === 'ready') {
      applySnapshot(snap, 'ready');
      return;
    }

    if (!force && snap?.promise) {
      setPantryStatus('loading');
      setFrequentStatus('loading');
      await snap.promise;
      if (mine !== loadId.current || owner.current !== userId) return;
      const latest = snapshots.get(userId);
      if (latest) applySnapshot(latest, latest.pantryStatus);
      return;
    }

    const nextSnap: PantrySnapshot = snap ?? {
      ownerId: userId,
      pantryItems: [],
      frequentMeals: [],
      pantryStatus: 'loading',
      frequentStatus: 'loading',
      promise: null,
    };

    nextSnap.pantryStatus = 'loading';
    nextSnap.frequentStatus = 'loading';
    snapshots.set(userId, nextSnap);
    setPantryStatus('loading');
    setFrequentStatus('loading');

    const promise = (async () => {
      const [pantryResult, frequentResult] = await Promise.allSettled([
        listPantry(),
        listFrequentMeals(),
      ]);

      // Account may have changed while in flight; only write to this user's snapshot.
      const current = snapshots.get(userId);
      if (!current || current !== nextSnap) return;

      if (pantryResult.status === 'fulfilled') {
        current.pantryItems = pantryResult.value;
        current.pantryStatus = 'ready';
      } else {
        current.pantryStatus = 'error';
      }

      if (frequentResult.status === 'fulfilled') {
        current.frequentMeals = frequentResult.value;
        current.frequentStatus = 'ready';
      } else {
        current.frequentStatus = 'error';
      }
      current.promise = null;
    })();

    nextSnap.promise = promise;
    await promise;

    if (mine !== loadId.current || owner.current !== userId) return;
    const latest = snapshots.get(userId);
    if (latest) applySnapshot(latest, latest.pantryStatus);
  }, [authReady, userId, enabled, applySnapshot]);

  // Reset immediately when auth state or account changes so stale data never flashes.
  useEffect(() => {
    if (!authReady) return;
    owner.current = userId;
    if (!userId) {
      loadId.current++;
      snapshots.clear();
      applySnapshot(null, 'guest');
      return;
    }
    if (!enabled) return;

    const cached = snapshots.get(userId);
    if (cached && (cached.pantryStatus === 'ready' || cached.frequentStatus === 'ready')) {
      applySnapshot(cached, cached.pantryStatus);
    } else {
      setPantryItemsState([]);
      setFrequentMealsState([]);
      setPantryStatus('loading');
      setFrequentStatus('loading');
    }

    void fetchAll(false);

    return () => {
      loadId.current++;
      owner.current = undefined;
    };
  }, [authReady, userId, enabled, fetchAll, applySnapshot]);

  // Re-fetch when pantry/frequent meals change elsewhere (e.g. WeeklyPlanner).
  useEffect(() => {
    if (!authReady || !userId || !enabled) return;
    const onChanged = () => {
      void fetchAll(true);
    };
    window.addEventListener(PANTRY_CHANGED_EVENT, onChanged);
    window.addEventListener(RECORDS_REFRESH_EVENT, onChanged);
    return () => {
      window.removeEventListener(PANTRY_CHANGED_EVENT, onChanged);
      window.removeEventListener(RECORDS_REFRESH_EVENT, onChanged);
    };
  }, [authReady, userId, enabled, fetchAll]);

  const setPantryItems = useCallback((updater: React.SetStateAction<PantryItem[]>) => {
    if (!userId || owner.current !== userId) return;
    setPantryItemsState((prev) => {
      const next = typeof updater === 'function' ? updater(prev) : updater;
      const snap = snapshots.get(userId);
      if (snap) snap.pantryItems = next;
      return next;
    });
  }, [userId]);

  const setFrequentMeals = useCallback((updater: React.SetStateAction<FrequentMeal[]>) => {
    if (!userId || owner.current !== userId) return;
    setFrequentMealsState((prev) => {
      const next = typeof updater === 'function' ? updater(prev) : updater;
      const snap = snapshots.get(userId);
      if (snap) snap.frequentMeals = next;
      return next;
    });
  }, [userId]);

  const refresh = useCallback(() => fetchAll(true), [fetchAll]);

  return {
    pantryItems,
    frequentMeals,
    pantryStatus: !userId && authReady ? 'guest' : pantryStatus,
    frequentStatus: !userId && authReady ? 'guest' : frequentStatus,
    refresh,
    setPantryItems,
    setFrequentMeals,
  };
}
