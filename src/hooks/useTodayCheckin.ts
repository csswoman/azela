'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { supabase } from '@/lib/supabase';
import { useRecordsRevision } from '@/hooks/useRecordsRevision';
import { readDailyLogs, readWorkoutDates } from '@/lib/sync/readRecords';
import { saveDailyLogOffline, saveWorkoutLogOffline } from '@/lib/offlineHelpers';
import { syncAll } from '@/hooks/useOfflineSync';
import { localDateString } from '@/hooks/useMedications';
import { addDays } from '@/lib/planner/week';
import type { CravingKind, TodayCheckin } from '@/lib/today/dailyPlan';

/** Fired after any change to today's log or movement, so other dashboard cards can refresh. */
export const TODAY_CHANGED_EVENT = 'cyclesync:today-changed';

/** Full row kept so a check-in save never wipes fields edited on the full log page. */
interface StoredLog {
  mood: string | null;
  energyLevel: number | null;
  sleepHours: number | null;
  sleepQuality: string | null;
  symptoms: string[];
  notes: string | null;
  cravings: CravingKind[];
  cravingIntensity: number | null;
  motivation: number | null;
  stress?: number | null;
}

const EMPTY: StoredLog = {
  mood: null, energyLevel: null, sleepHours: null, sleepQuality: null, symptoms: [], notes: null,
  cravings: [], cravingIntensity: null, motivation: null, stress: null,
};

export const SUGAR_SYMPTOM = 'Sugar Cravings';

const fromRemote = (r: any): StoredLog => ({
  mood: r.mood ?? null,
  energyLevel: r.energy_level ?? null,
  sleepHours: r.sleep_hours != null ? Number(r.sleep_hours) : null,
  sleepQuality: r.sleep_quality ?? null,
  symptoms: r.symptoms ?? [],
  notes: r.notes ?? null,
  cravings: (r.cravings ?? []) as CravingKind[],
  cravingIntensity: r.craving_intensity ?? null,
  motivation: r.motivation ?? null,
  stress: r.stress ?? null,
});

export type { StoredLog };

export interface TodayCheckinState {
  loading: boolean;
  userId: string | null;
  /** True once today has a log (from this card or the full log page). */
  logged: boolean;
  log: StoredLog;
  /** Yesterday's log, for "same as yesterday". */
  yesterday: StoredLog | null;
  /** Dates in the last 14 days with a logged workout or a completed planned one. */
  moveDates: string[];
  checkin: TodayCheckin | null;
  save: (patch: Partial<StoredLog>) => Promise<void>;
  /** Logs a movement session (e.g. the 10-minute minimum) as a workout. */
  logMovement: (label: string, minutes: number, phase: string | null) => Promise<void>;
}

export function useTodayCheckin(): TodayCheckinState {
  const recordsRevision = useRecordsRevision();
  const [userId, setUserId] = useState<string | null>(null);
  const [log, setLog] = useState<StoredLog>(EMPTY);
  const [logged, setLogged] = useState(false);
  const [healthSleep, setHealthSleep] = useState<number | null>(null);
  const [yesterday, setYesterday] = useState<StoredLog | null>(null);
  const [moveDates, setMoveDates] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);

  const request = useRef(0);
  const load = useCallback(async () => {
    const currentRequest = ++request.current;
    const { data: { session } } = await supabase.auth.getSession();
    const uid = session?.user?.id ?? null;
    if (currentRequest !== request.current) return;
    setUserId(uid);
    if (!uid) { setLog(EMPTY); setYesterday(null); setMoveDates([]); setLogged(false); setHealthSleep(null); setLoading(false); return; }
    const today = localDateString();
    const since = addDays(today, -13);
    try {
      const previousDay = addDays(today, -1);
      const [daily, workouts, planned] = await Promise.all([
        readDailyLogs(uid, previousDay, today),
        readWorkoutDates(uid, since, today),
        supabase.from('workout_plan_entries').select('plan_date, kind, done').eq('user_id', uid).gte('plan_date', since).eq('done', true),
      ]);
      if (currentRequest !== request.current) return;
      const current = daily.manualData.find((row) => row.date === today);
      const previous = daily.manualData.find((row) => row.date === previousDay);
      setLog(current ? fromRemote(current) : EMPTY);
      setLogged(!!current);
      setHealthSleep(daily.data.find((row) => row.date === today)?.sleep_hours ?? null);
      setYesterday(previous ? fromRemote(previous) : null);
      const dates = new Set(workouts);
      for (const w of planned.data ?? []) if (w.kind !== 'rest') dates.add(String(w.plan_date).slice(0, 10));
      setMoveDates(Array.from(dates).sort());
    } catch (err) {
      console.error('Today check-in load error:', err);
    } finally {
      if (currentRequest === request.current) setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
    return () => { ++request.current; };
  }, [load, recordsRevision]);

  const save = useCallback(async (patch: Partial<StoredLog>) => {
    if (!userId) return;
    const next = { ...log, ...patch };
    // Keep the older "Sugar Cravings" symptom in step with the sweet craving so existing insights still see it.
    if (patch.cravings) {
      const hasSweet = next.cravings.includes('sweet');
      const withoutSugar = next.symptoms.filter((s) => s !== SUGAR_SYMPTOM);
      next.symptoms = hasSweet ? [...withoutSugar, SUGAR_SYMPTOM] : withoutSugar;
    }
    const changedFields = Object.keys(patch) as (keyof StoredLog)[];
    await saveDailyLogOffline({ userId, date: localDateString(), ...next }, changedFields);
    ++request.current;
    setLog(next);
    setLogged(true);
    if (navigator.onLine) await syncAll();
    window.dispatchEvent(new Event(TODAY_CHANGED_EVENT));
  }, [log, userId]);

  const logMovement = useCallback(async (label: string, minutes: number, phase: string | null) => {
    if (!userId) return;
    const today = localDateString();
    // feeling is 1-5; derived from the check-in so the workout log stays a one-tap action.
    const feeling = log.energyLevel == null ? 3 : Math.min(5, Math.max(1, Math.round(log.energyLevel / 2)));
    await saveWorkoutLogOffline({
      userId, date: today, exercise: label, sets: null, weightKg: null,
      durationMinutes: minutes, feeling, notes: null, phase,
    });
    setMoveDates((d) => (d.includes(today) ? d : [...d, today].sort()));
    if (navigator.onLine) await syncAll();
    window.dispatchEvent(new Event(TODAY_CHANGED_EVENT));
  }, [log.energyLevel, userId]);

  const checkin: TodayCheckin | null = logged || healthSleep != null
    ? {
        energy: log.energyLevel,
        motivation: log.motivation,
        sleepHours: log.sleepHours ?? healthSleep,
        cravings: log.cravings,
        cravingIntensity: log.cravingIntensity,
        symptoms: log.symptoms,
      }
    : null;

  return { loading, userId, logged, log, yesterday, moveDates, checkin, save, logMovement };
}
