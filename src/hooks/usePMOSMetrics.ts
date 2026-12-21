'use client';
import { useCallback, useEffect, useState, useSyncExternalStore } from 'react';
import { supabase } from '@/lib/supabase';
import type { GlucoseContext, PMOSMetricEntry } from '@/lib/pmos/metrics';
import { insertMetric, mealColumnsAvailable } from '@/services/mealGlucoseService';
import { useRecordsRevision } from '@/hooks/useRecordsRevision';
import { RECORDS_REFRESH_EVENT } from '@/lib/sync/recordEvents';
import type { BodyValues } from '@/lib/body/progress';
import type { DailyHealthMeasurement } from '@/lib/health/dailyMeasurements';
import { useAppStore } from '@/stores/appStore';

export type NewMetricEntry = Partial<Omit<PMOSMetricEntry, 'id' | 'user_id'>> & { date: string };
export type MetricPatch = Partial<Omit<PMOSMetricEntry, 'id' | 'user_id'>>;

/**
 * One copy of the readings for the whole app: weight, measurements, glucose and
 * blood pressure. Every screen reads it through this hook, so a weight saved in
 * Nutrition shows up at once in My progress, the PMOS kit and the planner.
 */
interface Shared {
  userId: string | null;
  entries: PMOSMetricEntry[];
  healthWeights: DailyHealthMeasurement[];
  loading: boolean;
  /** Load failure, shown until the next successful load. */
  loadError: string | null;
}

let shared: Shared = { userId: null, entries: [], healthWeights: [], loading: true, loadError: null };
const listeners = new Set<() => void>();
const set = (patch: Partial<Shared>) => {
  shared = { ...shared, ...patch };
  listeners.forEach((l) => l());
};
const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => { listeners.delete(l); };
};
const snapshot = () => shared;

const byDate = (a: PMOSMetricEntry, b: PMOSMetricEntry) => a.date.localeCompare(b.date);

let inflight: { userId: string; promise: Promise<void> } | null = null;

/** Fetches the readings of `userId`; concurrent callers share one request. */
function load(userId: string): Promise<void> {
  if (inflight?.userId === userId) return inflight.promise;
  const promise = (async () => {
    const { data: { session } } = await supabase.auth.getSession();
    if (session?.user?.id !== userId) return;
    const [{ data, error }, health] = await Promise.all([
      supabase.from('pmos_metrics').select('*').eq('user_id', userId)
        .order('date', { ascending: false }).order('created_at', { ascending: false }).order('id', { ascending: false }),
      supabase.from('health_data').select('date,weight_kg').eq('user_id', userId)
        .not('weight_kg', 'is', null).order('date', { ascending: false }),
    ]);
    if (shared.userId !== userId) return;
    if (error) set({ loading: false, loadError: error.message });
    else set({ entries: ((data as PMOSMetricEntry[]) ?? []).reverse(),
      healthWeights: health.error ? shared.healthWeights : health.data ?? [], loading: false, loadError: null });
  })().finally(() => { if (inflight?.promise === promise) inflight = null; });
  inflight = { userId, promise };
  return promise;
}

/** Body and metabolic readings for the signed-in user. Online only. */
export function usePMOSMetrics() {
  const recordsRevision = useRecordsRevision();
  const userId = useAppStore((s) => s.user?.id ?? null);
  const authReady = useAppStore((s) => s.authReady);
  const state = useSyncExternalStore(subscribe, snapshot, snapshot);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [mealColumns, setMealColumns] = useState(true);

  useEffect(() => {
    if (!authReady) return;
    // Another account's readings never show while this one loads.
    if (shared.userId !== userId) set({ userId, entries: [], healthWeights: [], loading: !!userId, loadError: null });
    if (!userId) { set({ loading: false }); return; }
    // Cached readings show at once; this refresh picks up changes made on other devices.
    void load(userId).catch(() => {});
  }, [authReady, userId, recordsRevision]);
  useEffect(() => {
    if (!authReady || !userId) return;
    mealColumnsAvailable().then((ok) => { if (!ok) setMealColumns(false); });
  }, [authReady, userId]);

  const mine = state.userId === userId;
  const entries = mine ? state.entries : [];
  const loading = !authReady || (mine ? state.loading : !!userId);

  const run = useCallback(async (action: () => Promise<string | null>) => {
    setSaving(true);
    setError(null);
    try {
      const message = await action();
      if (message) { setError(message); return false; }
      return true;
    } finally {
      setSaving(false);
    }
  }, []);

  const add = useCallback((entry: NewMetricEntry & { glucose_context?: GlucoseContext | null }) => run(async () => {
    if (!userId) return 'No session';
    const res = await insertMetric(entry);
    if (res.ok === false) return res.message;
    if (res.mealColumnsMissing) setMealColumns(false);
    if (inflight?.userId === userId) await inflight.promise;
    await load(userId);
    window.dispatchEvent(new Event(RECORDS_REFRESH_EVENT));
    return null;
  }), [run, userId]);

  const saveBody = useCallback(async (date: string, patch: BodyValues, entryId?: string) => {
    let updated = false;
    let message: string | null = null;
    const ok = await run(async () => {
      if (!userId) return 'No session';
      const { data, error } = await supabase.rpc('save_body_measures_safe', {
        p_user_id: userId, p_date: date, p_patch: patch, p_entry_id: entryId ?? null,
      });
      if (error) {
        if (error.code === '23505') message = 'date-taken';
        return error.message;
      }
      updated = data === true;
      if (inflight?.userId === userId) await inflight.promise;
      await load(userId);
      window.dispatchEvent(new Event(RECORDS_REFRESH_EVENT));
      return null;
    });
    return ok ? { ok: true as const, updated } : { ok: false as const, message };
  }, [run, userId]);

  /** Changes some columns of one reading; the others (e.g. glucose on the same row) stay as they are. */
  const update = useCallback((id: string, patch: MetricPatch) => run(async () => {
    if (!userId) return 'No session';
    const { data, error: err } = await supabase.from('pmos_metrics').update(patch).eq('user_id', userId).eq('id', id).select('*').single();
    if (err) return err.message;
    if (shared.userId === userId) {
      set({ entries: shared.entries.map((e) => (e.id === id ? (data as PMOSMetricEntry) : e)).sort(byDate) });
    }
    window.dispatchEvent(new Event(RECORDS_REFRESH_EVENT));
    return null;
  }), [run, userId]);

  const remove = useCallback(async (id: string) => {
    if (!userId) return;
    const { error: err } = await supabase.from('pmos_metrics').delete().eq('user_id', userId).eq('id', id);
    if (err) setError(err.message);
    else if (shared.userId === userId) {
      set({ entries: shared.entries.filter((e) => e.id !== id) });
      window.dispatchEvent(new Event(RECORDS_REFRESH_EVENT));
    }
  }, [userId]);

  const removeBody = useCallback(async (id: string) => {
    if (!userId) return;
    const { error: err } = await supabase.rpc('remove_body_measures', { p_user_id: userId, p_entry_id: id });
    if (err) { setError(err.message); return; }
    await load(userId);
    window.dispatchEvent(new Event(RECORDS_REFRESH_EVENT));
  }, [userId]);

  return { entries, healthWeights: mine ? state.healthWeights : [], loading, saving, error: error ?? (mine ? state.loadError : null), mealColumns, add, update, remove, removeBody, saveBody };
}
