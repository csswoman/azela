'use client';
import { useCallback, useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase';
import { saveCycleSignOffline } from '@/lib/offlineHelpers';
import { emptySign, isEmptySign, type CycleSign } from '@/lib/cycle/fertilitySigns';
import { db } from '@/lib/offlineDb';
import { useRecordsRevision } from '@/hooks/useRecordsRevision';
import { syncAll } from '@/hooks/useOfflineSync';
import { RECORDS_REFRESH_EVENT } from '@/lib/sync/recordEvents';

function fromRow(r: any): CycleSign {
  return {
    date: String(r.date).slice(0, 10),
    spotting: !!r.spotting,
    bbtCelsius: r.bbt_celsius != null ? Number(r.bbt_celsius) : null,
    bbtDisturbed: !!r.bbt_disturbed,
    cervicalMucus: r.cervical_mucus ?? null,
    sexCount: r.sex_count ?? 0,
    sexProtection: r.sex_protection ?? null,
    notes: r.notes ?? null,
    lhTest: r.lh_test ?? null,
    pregnancyTest: r.pregnancy_test ?? null,
    flow: r.flow ?? null,
    clots: !!r.clots,
    pain: r.pain != null ? Number(r.pain) : null,
  };
}

/**
 * Spotting, basal temperature, cervical mucus and sexual activity per day, from `fromDate` on.
 * Saves that fail because there is no connection are queued in the offline store and synced on reconnect.
 */
export function useCycleSigns(fromDate: string) {
  const recordsRevision = useRecordsRevision();
  const [signs, setSigns] = useState<CycleSign[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const { data: { session } } = await supabase.auth.getSession();
      const user = session?.user;
      if (!user) return;
      const { data, error: err } = await supabase
        .from('cycle_signs')
        .select('*')
        .eq('user_id', user.id)
        .gte('date', fromDate)
        .order('date', { ascending: true });
      const local = await db.cycleSigns.filter((row) => row.userId === user.id && row.date >= fromDate && (!row.synced || !!err)).toArray();
      const merged = new Map((data ?? []).map((row) => [String(row.date).slice(0, 10), fromRow(row)]));
      for (const row of local) {
        if (row.deleted) merged.delete(row.date);
        else merged.set(row.date, {
          date: row.date, spotting: row.spotting, bbtCelsius: row.bbtCelsius,
          bbtDisturbed: row.bbtDisturbed, cervicalMucus: row.cervicalMucus as CycleSign['cervicalMucus'],
          sexCount: row.sexCount, sexProtection: row.sexProtection as CycleSign['sexProtection'], notes: row.notes,
          lhTest: row.lhTest as CycleSign['lhTest'], pregnancyTest: (row.pregnancyTest ?? null) as CycleSign['pregnancyTest'],
          flow: row.flow as CycleSign['flow'], clots: row.clots ?? false, pain: row.pain ?? null,
        });
      }
      setSigns([...merged.values()].sort((a, b) => a.date.localeCompare(b.date)));
      setError(err?.message ?? null);
    } catch (err: any) {
      console.error('Error loading cycle signs:', err);
      // Most likely the migration has not been applied yet.
      setError(err?.message ?? 'Error');
    } finally {
      setLoading(false);
    }
  }, [fromDate]);

  useEffect(() => { load(); }, [load, recordsRevision]);

  const signFor = useCallback(
    (date: string) => signs.find((s) => s.date === date) ?? emptySign(date),
    [signs],
  );

  /** Saves the whole day. An empty day is deleted so the table only holds real entries. */
  const saveSign = useCallback(async (sign: CycleSign): Promise<boolean> => {
    const { data: { session } } = await supabase.auth.getSession();
    const user = session?.user;
    if (!user) return false;
    const previous = signs;
    // Optimistic update so calendar taps feel instant.
    setSigns((prev) => {
      const rest = prev.filter((s) => s.date !== sign.date);
      return isEmptySign(sign) ? rest : [...rest, sign].sort((a, b) => a.date.localeCompare(b.date));
    });
    try {
      await saveCycleSignOffline({
        userId: user.id, date: sign.date, spotting: sign.spotting,
        bbtCelsius: sign.bbtCelsius, bbtDisturbed: sign.bbtDisturbed,
        cervicalMucus: sign.cervicalMucus, sexCount: sign.sexCount,
        sexProtection: sign.sexProtection, notes: sign.notes,
        lhTest: sign.lhTest ?? null, pregnancyTest: sign.pregnancyTest ?? null,
        flow: sign.flow ?? null, clots: !!sign.clots, pain: sign.pain ?? null,
        deleted: isEmptySign(sign),
      });
      window.dispatchEvent(new Event(RECORDS_REFRESH_EVENT));
      if (navigator.onLine) {
        await syncAll();
        window.dispatchEvent(new Event(RECORDS_REFRESH_EVENT));
      }
      setError(null);
      return true;
    } catch (err) {
      setSigns(previous);
      setError(err instanceof Error ? err.message : 'Error');
      return false;
    }
  }, [signs]);

  return { signs, loading, error, signFor, saveSign, reload: load };
}
