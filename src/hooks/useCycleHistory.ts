'use client';
import { useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase';
import { useRecordsRevision } from '@/hooks/useRecordsRevision';
import { useAppStore } from '@/stores/appStore';
import type { CycleConfig, Period } from '@/types';

const NO_PERIODS: Period[] = [];
const requests = new Map<string, ReturnType<typeof fetchCycleHistory>>();

function fetchCycleHistory(userId: string) {
  return Promise.all([
    supabase.from('cycle_config').select('*').eq('user_id', userId).maybeSingle(),
    supabase.from('periods').select('*').eq('user_id', userId).order('start_date', { ascending: false }).limit(12),
  ]);
}

export function readCycleHistory(userId: string) {
  const existing = requests.get(userId);
  if (existing) return existing;
  const request = fetchCycleHistory(userId).finally(() => requests.delete(userId));
  requests.set(userId, request);
  return request;
}

export function useCycleHistory() {
  const recordsRevision = useRecordsRevision();
  const uid = useAppStore((state) => state.user?.id ?? null);
  const authReady = useAppStore((state) => state.authReady);
  const [snapshot, setSnapshot] = useState<{ uid: string; config: CycleConfig | null; periods: Period[] } | null>(null);
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    if (!uid) return;
    let request = 0;
    const load = async () => {
      const current = ++request;
      try {
        const [config, periods] = await readCycleHistory(uid);
        if (current === request && !config.error && !periods.error) {
          setSnapshot({ uid, config: config.data as CycleConfig | null, periods: periods.data as Period[] ?? [] });
        }
      } finally {
        if (current === request) setLoading(false);
      }
    };
    const refresh = () => { void load().catch(() => {}); };
    refresh();
    return () => { ++request; };
  }, [uid, recordsRevision]);
  const data = snapshot?.uid === uid ? snapshot : null;
  return { config: data?.config ?? null, periods: data?.periods ?? NO_PERIODS, loading: !authReady || (!!uid && loading) };
}
