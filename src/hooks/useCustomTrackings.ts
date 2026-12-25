'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { readUserJson, writeUserJson } from '@/lib/privacy/userStorage';
import { supabase } from '@/lib/supabase';
import { sanitizeTrackingList, type CustomTracking } from '@/lib/tracking/types';
import { useAppStore } from '@/stores/appStore';

const STORAGE_NAME = 'custom_trackings';
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function generateId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  // Fallback UUID v4-shaped string for older environments
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    return (c === 'x' ? r : (r & 0x3) | 0x8).toString(16);
  });
}

function isMissingTable(err: unknown): boolean {
  const e = err as { code?: string; status?: number } | null;
  return e?.status === 404 || e?.code === 'PGRST205' || e?.code === '42P01';
}

interface CustomTrackingRow {
  id: string;
  user_id: string;
  template_id: string;
  title: string;
  symptom_keys: string[];
  data_sources: string[];
  duration_value: number;
  duration_unit: string;
  start_date: string;
  status: string;
  completed_at: string | null;
  created_at: string;
}

function fromRow(row: CustomTrackingRow): CustomTracking | null {
  const cleaned = sanitizeTrackingList([
    {
      id: row.id,
      templateId: row.template_id,
      title: row.title,
      symptomKeys: row.symptom_keys,
      dataSources: row.data_sources,
      durationValue: row.duration_value,
      durationUnit: row.duration_unit,
      startDate: row.start_date,
      status: row.status,
      completedAt: row.completed_at ?? undefined,
      createdAt: row.created_at,
    },
  ]);
  return cleaned[0] ?? null;
}

function toRow(userId: string, item: CustomTracking): CustomTrackingRow {
  return {
    id: UUID_RE.test(item.id) ? item.id : generateId(),
    user_id: userId,
    template_id: item.templateId,
    title: item.title,
    symptom_keys: item.symptomKeys,
    data_sources: item.dataSources,
    duration_value: item.durationValue,
    duration_unit: item.durationUnit,
    start_date: item.startDate,
    status: item.status,
    completed_at: item.completedAt ?? null,
    created_at: item.createdAt,
  };
}

/**
 * Account-scoped temporary tracking windows.
 * Hydrates instantly from local storage (offline-first) and persists to Supabase
 * `public.custom_trackings` when signed in and the migration is applied.
 */
export function useCustomTrackings() {
  const userId = useAppStore((s) => s.user?.id ?? null);
  const authReady = useAppStore((s) => s.authReady);
  const [items, setItems] = useState<CustomTracking[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [syncError, setSyncError] = useState(false);
  const [remoteAvailable, setRemoteAvailable] = useState(true);
  const live = useRef<string | null | undefined>(undefined);
  const removal = useRef<Promise<void>>(Promise.resolve());
  const latest = useRef(items);
  latest.current = items;

  useEffect(() => {
    if (!authReady) return;
    live.current = userId;
    const localItems = sanitizeTrackingList(readUserJson(userId, STORAGE_NAME));
    setItems(localItems);
    setLoaded(true);
    setSyncError(false);

    if (!userId) return;

    const loadRemote = async () => {
      try {
        const { data, error } = await supabase
          .from('custom_trackings')
          .select('id,user_id,template_id,title,symptom_keys,data_sources,duration_value,duration_unit,start_date,status,completed_at,created_at')
          .eq('user_id', userId)
          .order('created_at', { ascending: false });

        if (live.current !== userId) return;
        if (error) {
          if (isMissingTable(error)) {
            setRemoteAvailable(false);
          } else {
            setSyncError(true);
          }
          return;
        }
        setRemoteAvailable(true);
        // The table has no columns for these two, so they only live on this device.
        const localById = new Map(localItems.map((l) => [l.id, l]));
        const remoteItems = ((data as CustomTrackingRow[] | null) ?? [])
          .map(fromRow)
          .filter((x): x is CustomTracking => x !== null)
          .map((x) => {
            const local = localById.get(x.id);
            return local ? { ...x, reducedLog: local.reducedLog, changeKind: local.changeKind } : x;
          });

        const remoteIds = new Set(remoteItems.map((r) => r.id));
        const localOnly = localItems.filter((l) => !remoteIds.has(l.id));

        if (localOnly.length > 0) {
          const rows = localOnly.map((l) => toRow(userId, l));
          const { error: upErr } = await supabase.from('custom_trackings').upsert(rows, { onConflict: 'id' });
          if (upErr && !isMissingTable(upErr)) setSyncError(true);
        }

        const merged = [...localOnly, ...remoteItems].sort((a, b) =>
          b.createdAt.localeCompare(a.createdAt),
        );
        if (live.current !== userId) return;
        setItems(merged);
        writeUserJson(userId, STORAGE_NAME, merged);
      } catch {
        if (live.current === userId) setSyncError(true);
      }
    };

    void loadRemote();
    return () => {
      live.current = undefined;
    };
  }, [authReady, userId]);

  const persistLocal = useCallback(
    (updater: (prev: CustomTracking[]) => CustomTracking[]) => {
      if (!authReady || live.current !== userId) return;
      setItems((prev) => {
        const next = updater(prev);
        writeUserJson(userId, STORAGE_NAME, next);
        return next;
      });
    },
    [authReady, userId],
  );

  const upsertRemote = useCallback(
    async (item: CustomTracking) => {
      if (!userId || !remoteAvailable) return;
      try {
        const { error } = await supabase
          .from('custom_trackings')
          .upsert(toRow(userId, item), { onConflict: 'id' });
        if (live.current !== userId) return;
        if (error) {
          if (isMissingTable(error)) setRemoteAvailable(false);
          else setSyncError(true);
        } else {
          setSyncError(false);
        }
      } catch {
        if (live.current === userId) setSyncError(true);
      }
    },
    [userId, remoteAvailable],
  );

  const addTracking = useCallback(
    (input: Omit<CustomTracking, 'id' | 'status' | 'createdAt'>): CustomTracking | null => {
      if (!authReady || live.current !== userId) return null;
      const created: CustomTracking = {
        ...input,
        id: generateId(),
        status: 'active',
        createdAt: new Date().toISOString(),
      };
      persistLocal((prev) => [created, ...prev]);
      void upsertRemote(created);
      return created;
    },
    [authReady, userId, persistLocal, upsertRemote],
  );

  const changeTracking = useCallback(
    (id: string, change: (item: CustomTracking) => CustomTracking) => {
      const item = latest.current.find((x) => x.id === id);
      if (!item || !authReady || live.current !== userId) return;
      const updated = change(item);
      persistLocal((prev) => prev.map((x) => (x.id === id ? updated : x)));
      void upsertRemote(updated);
    },
    [authReady, userId, persistLocal, upsertRemote],
  );

  const completeTracking = useCallback(
    (id: string, todayIso: string) =>
      changeTracking(id, (item) => ({ ...item, status: 'completed', completedAt: item.completedAt ?? todayIso })),
    [changeTracking],
  );

  const reopenTracking = useCallback(
    (id: string) => changeTracking(id, (item) => ({ ...item, status: 'active', completedAt: undefined })),
    [changeTracking],
  );

  const removeTracking = useCallback(
    (id: string) => {
      persistLocal((prev) => prev.filter((item) => item.id !== id));
      if (!userId || !remoteAvailable) return;
      removal.current = (async () => {
        try {
          const { error } = await supabase
            .from('custom_trackings')
            .delete()
            .eq('user_id', userId)
            .eq('id', id);
          if (live.current !== userId) return;
          if (error) {
            if (isMissingTable(error)) setRemoteAvailable(false);
            else setSyncError(true);
          }
        } catch {
          if (live.current === userId) setSyncError(true);
        }
      })();
    },
    [userId, remoteAvailable, persistLocal],
  );

  /** Puts back a tracking that was just removed. */
  const restoreTracking = useCallback(
    (item: CustomTracking) => {
      persistLocal((prev) =>
        prev.some((x) => x.id === item.id)
          ? prev
          : [...prev, item].sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
      );
      // The deletion has to land first, or it would take the restored row with it.
      void removal.current.then(() => upsertRemote(item));
    },
    [persistLocal, upsertRemote],
  );

  return {
    items,
    loaded,
    syncError,
    remoteAvailable,
    addTracking,
    completeTracking,
    reopenTracking,
    removeTracking,
    restoreTracking,
  };
}
