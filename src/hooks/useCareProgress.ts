'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { supabase } from '@/lib/supabase';
import { db } from '@/lib/offlineDb';
import { getUnsyncedWorkoutLogs } from '@/lib/offlineHelpers';
import { readDailyLogs, readHabitLogs } from '@/lib/sync/readRecords';
import { readMealIntakeRange } from '@/hooks/useMealAnalyses';
import { useRecordsRevision } from '@/hooks/useRecordsRevision';
import { useLocalToday } from '@/hooks/useLocalToday';
import { logSource, type JournalLog, type SetEntry } from '@/lib/exercise/trainingStats';
import { MEAL_INTAKE_CHANGED_EVENT } from '@/lib/sync/recordEvents';
import {
  computeHabitsProgress,
  computeMovementProgress,
  computeNutritionProgress,
  computeSkincareProgress,
  resolveCareProgressRange,
  type CareProgressPeriod,
  type CareProgressRange,
  type CookMovementRow,
  type HabitsProgressSummary,
  type MovementProgressSummary,
  type NutritionProgressSummary,
  type PlannedMealRow,
  type SkincareProgressSummary,
} from '@/lib/summary/careProgress';
import { buildCareTimeline, type CareTimeline } from '@/lib/summary/careTimeline';
import type { MealIntakeRecord } from '@/lib/nutrition/mealIntake';
import type { DailyLog, Habit, HabitLog } from '@/types';

const parseSets = (v: unknown): SetEntry[] | null => {
  if (!Array.isArray(v)) return null;
  const sets = v
    .filter((s) => s && typeof s === 'object')
    .map((s: Record<string, unknown>) => ({
      reps: Number.isFinite(Number(s.reps)) && s.reps != null ? Number(s.reps) : null,
      weight: Number.isFinite(Number(s.weight)) && s.weight != null ? Number(s.weight) : null,
    }));
  return sets.length ? sets : null;
};

async function readWorkoutLogsRange(
  userId: string,
  from: string,
  to: string,
): Promise<{ data: JournalLog[]; pendingCount: number; error: unknown }> {
  const remoteRes = await supabase
    .from('workout_logs')
    .select('id, date, exercise, sets, weight_kg, duration_minutes, feeling, notes, source, ref_id, ref_name, session_id, set_details, created_at')
    .eq('user_id', userId)
    .gte('date', from)
    .lte('date', to)
    .order('date', { ascending: false })
    .order('created_at', { ascending: false })
    .limit(4000);

  const remote: JournalLog[] = remoteRes.error
    ? []
    : (remoteRes.data ?? []).map((r: Record<string, unknown>) => ({
        id: String(r.id),
        date: String(r.date).slice(0, 10),
        exercise: String(r.exercise ?? ''),
        sets: r.sets != null ? Number(r.sets) : null,
        weightKg: r.weight_kg != null ? Number(r.weight_kg) : null,
        durationMinutes: r.duration_minutes != null ? Number(r.duration_minutes) : null,
        feeling: Number(r.feeling ?? 0),
        notes: typeof r.notes === 'string' ? r.notes : null,
        source: logSource({ source: r.source as JournalLog['source'], notes: typeof r.notes === 'string' ? r.notes : null }),
        refId: typeof r.ref_id === 'string' ? r.ref_id : null,
        refName: typeof r.ref_name === 'string' ? r.ref_name : null,
        sessionId: typeof r.session_id === 'string' ? r.session_id : null,
        setDetails: parseSets(r.set_details),
        createdAt: typeof r.created_at === 'string' ? r.created_at : null,
      }));

  const pending = (await getUnsyncedWorkoutLogs(userId)).filter((p) => p.date >= from && p.date <= to);
  const local: JournalLog[] = pending.map((p) => ({
    id: p.remoteId,
    date: p.date,
    exercise: p.exercise,
    sets: p.sets,
    weightKg: p.weightKg,
    durationMinutes: p.durationMinutes,
    feeling: p.feeling,
    notes: p.notes,
    source: logSource({ source: p.source, notes: p.notes }),
    refId: p.refId ?? null,
    refName: p.refName ?? null,
    sessionId: p.sessionId ?? null,
    setDetails: p.setDetails ?? null,
    createdAt: p.updatedAt,
  }));

  const localIds = new Set(local.map((l) => l.id));
  const merged = [...local, ...remote.filter((r) => !localIds.has(r.id))];
  merged.sort((a, b) => b.date.localeCompare(a.date) || (b.createdAt ?? '').localeCompare(a.createdAt ?? ''));
  return { data: merged, pendingCount: local.length, error: remoteRes.error };
}

export interface CareProgressData {
  range: CareProgressRange;
  movement: MovementProgressSummary | null;
  nutrition: NutritionProgressSummary | null;
  skincare: SkincareProgressSummary | null;
  habits: HabitsProgressSummary | null;
  /** The same records day by day, for the charts. */
  timeline: CareTimeline | null;
  mealIntakes: MealIntakeRecord[];
  dailyLogs: DailyLog[];
  workoutDates: string[];
  periodStarts: string[];
  cycleLength: number | undefined;
  predictionsDisabled: boolean;
  userId: string | null;
  loading: boolean;
  hasPendingSync: boolean;
  partial: boolean;
  signedIn: boolean;
  today: string;
}

/**
 * Loads full-range care progress across movement, nutrition, skincare and habits.
 * Merges unsynced local rows without duplicating remote records and never relies
 * on the 7-day habit window or the 50-row recent meal list.
 */
export function useCareProgress(
  period: CareProgressPeriod,
  offset: number,
  language: 'en' | 'es',
): CareProgressData {
  const isEn = language === 'en';
  const today = useLocalToday();
  const recordsRevision = useRecordsRevision();
  const [mealRevision, setMealRevision] = useState(0);

  const range = useMemo(
    () => resolveCareProgressRange(period, today, offset),
    [period, today, offset],
  );

  const [state, setState] = useState<{
    movement: MovementProgressSummary | null;
    nutrition: NutritionProgressSummary | null;
    skincare: SkincareProgressSummary | null;
    habits: HabitsProgressSummary | null;
    timeline: CareTimeline | null;
    mealIntakes: MealIntakeRecord[];
    dailyLogs: DailyLog[];
    workoutDates: string[];
    periodStarts: string[];
    cycleLength: number | undefined;
    predictionsDisabled: boolean;
    userId: string | null;
    loading: boolean;
    hasPendingSync: boolean;
    partial: boolean;
    signedIn: boolean;
  }>({
    movement: null,
    nutrition: null,
    skincare: null,
    habits: null,
    timeline: null,
    mealIntakes: [],
    dailyLogs: [],
    workoutDates: [],
    periodStarts: [],
    cycleLength: undefined,
    predictionsDisabled: false,
    userId: null,
    loading: true,
    hasPendingSync: false,
    partial: false,
    signedIn: true,
  });

  useEffect(() => {
    const bump = () => setMealRevision((r) => r + 1);
    window.addEventListener(MEAL_INTAKE_CHANGED_EVENT, bump);
    return () => window.removeEventListener(MEAL_INTAKE_CHANGED_EVENT, bump);
  }, []);

  const load = useCallback(async () => {
    setState((prev) => ({ ...prev, loading: true }));
    try {
      const { data: { session } } = await supabase.auth.getSession();
      const uid = session?.user?.id;
      if (!uid) {
        setState({
          movement: null,
          nutrition: null,
          skincare: null,
          habits: null,
          timeline: null,
          mealIntakes: [],
          dailyLogs: [],
          workoutDates: [],
          periodStarts: [],
          cycleLength: undefined,
          predictionsDisabled: false,
          userId: null,
          loading: false,
          hasPendingSync: false,
          partial: false,
          signedIn: false,
        });
        return;
      }

      const fetchFrom = range.prevStart;
      const fetchTo = range.end;

      const [
        habitsDefRes,
        habitLogsRes,
        workoutsRes,
        mealIntakes,
        mealPlanRes,
        cookMovesRes,
        dailyLogsRes,
        pendingHabitLocalCount,
        periodsRes,
        cycleConfigRes,
      ] = await Promise.all([
        supabase.from('habits').select('*').eq('user_id', uid).order('created_at', { ascending: true }),
        readHabitLogs(uid, fetchFrom, fetchTo),
        readWorkoutLogsRange(uid, fetchFrom, fetchTo),
        readMealIntakeRange(uid, fetchFrom, fetchTo),
        supabase
          .from('meal_plan_entries')
          .select('id, plan_date, slot, done')
          .eq('user_id', uid)
          .gte('plan_date', fetchFrom)
          .lte('plan_date', fetchTo),
        supabase
          .from('inventory_movements')
          .select('id, occurred_at, operation_id')
          .eq('user_id', uid)
          .eq('kind', 'cook')
          .gte('occurred_at', `${fetchFrom}T00:00:00`)
          .lte('occurred_at', `${fetchTo}T23:59:59`),
        readDailyLogs(uid, fetchFrom, fetchTo),
        db.habitLogs
          .filter((row) => row.userId === uid && row.date >= fetchFrom && row.date <= fetchTo && !row.synced)
          .count(),
        supabase.from('periods').select('start_date').eq('user_id', uid).order('start_date', { ascending: true }),
        supabase.from('cycle_config').select('average_cycle_length, display_prefs').eq('user_id', uid).maybeSingle(),
      ]);

      const habitsList = (habitsDefRes.data ?? []) as Habit[];
      const habitLogs = habitLogsRes.data as HabitLog[];
      const workoutLogs = workoutsRes.data;
      const plannedMeals = (mealPlanRes.error ? [] : mealPlanRes.data ?? []) as PlannedMealRow[];
      const cookMoves = (cookMovesRes.error ? [] : cookMovesRes.data ?? []) as CookMovementRow[];
      const periodStarts = periodsRes.error
        ? []
        : (periodsRes.data ?? []).map((p: { start_date: string }) => String(p.start_date).slice(0, 10));
      const cfgData = cycleConfigRes.error ? null : (cycleConfigRes.data as { average_cycle_length?: number | null; display_prefs?: { hidePredictions?: boolean } | null } | null);
      const cycleLength = typeof cfgData?.average_cycle_length === 'number' ? cfgData.average_cycle_length : undefined;
      const predictionsDisabled = Boolean(cfgData?.display_prefs?.hidePredictions);

      const sleepHoursByDate: Record<string, number | null> = {};
      for (const row of dailyLogsRes.data) {
        const d = row.date.slice(0, 10);
        sleepHoursByDate[d] = row.sleep_hours != null ? Number(row.sleep_hours) : null;
      }

      const derivedSources = {
        workouts: workoutLogs.map((w) => ({
          date: w.date,
          durationMinutes: w.durationMinutes,
          refId: w.refId,
          source: w.source,
          exercise: w.exercise,
        })),
        sleepHoursByDate,
      };

      const movement = computeMovementProgress(workoutLogs, range, isEn);
      const nutrition = computeNutritionProgress(mealIntakes, plannedMeals, cookMoves, range, isEn);
      const skincare = computeSkincareProgress(habitsList, habitLogs, range, today, isEn);
      const habits = computeHabitsProgress(habitsList, habitLogs, derivedSources, range, today, isEn);
      const timeline = buildCareTimeline({
        range, today, workouts: workoutLogs, intakes: mealIntakes, planned: plannedMeals, habits: habitsList, habitLogs, habitsProgress: habits,
      });

      const hasPendingSync = workoutsRes.pendingCount > 0 || pendingHabitLocalCount > 0;
      const partial = Boolean(
        habitsDefRes.error ||
          habitLogsRes.error ||
          workoutsRes.error ||
          mealPlanRes.error ||
          dailyLogsRes.error,
      );

      setState({
        movement,
        nutrition,
        skincare,
        habits,
        timeline,
        mealIntakes,
        dailyLogs: dailyLogsRes.data as DailyLog[],
        workoutDates: workoutLogs.map((w) => w.date),
        periodStarts,
        cycleLength,
        predictionsDisabled,
        userId: uid,
        loading: false,
        hasPendingSync,
        partial,
        signedIn: true,
      });
    } catch (err) {
      console.error('Care progress error:', err);
      setState((prev) => ({ ...prev, loading: false, partial: true }));
    }
  }, [isEn, range, today]);

  useEffect(() => {
    void load();
  }, [load, recordsRevision, mealRevision]);

  return {
    range,
    ...state,
    today,
  };
}
