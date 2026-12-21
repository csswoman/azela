'use client';
import { useRecordsRevision } from '@/hooks/useRecordsRevision';
import { readDailyLogs, readPMOSSymptoms, readWorkoutDates } from '@/lib/sync/readRecords';

import { useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase';
import { computeCycleInfo } from '@/hooks/useCycleInfo';
import { addDays, parseISODate, toISODate } from '@/lib/planner/week';
import {
  buildWeeklySummary,
  type Adherence,
  type MedicationSummaryWindow,
  type PostMealSummaryReading,
  type SummaryPeriodMode,
  type WeeklySummary,
} from '@/lib/summary/weekly';
import { adherence as medAdherence, type DoseLog, type SchedulableMedication } from '@/lib/medications/schedule';
import { phaseIsUnreliable } from '@/lib/today/dailyPlan';
import { usesHormonalContraception, type OnboardingAnswers } from '@/features/setup/onboarding';
import { legacySymptomKey, scoresFromEntry, symptomLabel } from '@/lib/pmos/symptomCatalog';
import { useDisplayPrefs } from '@/hooks/useDisplayPrefs';
import type { CycleConfig, Period } from '@/types';

export interface WeeklySummaryOptions {
  mode?: SummaryPeriodMode;
  /** 0 = current week/month ending today, 1 = previous period, etc. */
  offset?: number;
}

/** Summary of a 7-day or 30-day window compared against the preceding window. */
export function useWeeklySummary(language: 'en' | 'es', options?: WeeklySummaryOptions) {
  const mode: SummaryPeriodMode = options?.mode ?? 'week';
  const offset = Math.max(0, options?.offset ?? 0);
  const periodDays = mode === 'month' ? 30 : 7;

  const recordsRevision = useRecordsRevision();
  const { hideNumbers } = useDisplayPrefs();
  const [summary, setSummary] = useState<WeeklySummary | null>(null);
  const [userId, setUserId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [partial, setPartial] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    (async () => {
      try {
        const { data: { session } } = await supabase.auth.getSession();
        const uid = session?.user?.id;
        if (!uid) {
          if (!cancelled) {
            setUserId(null);
            setSummary(null);
          }
          return;
        }
        if (!cancelled) setUserId(uid);

        const today = toISODate(new Date());
        const endDate = addDays(today, -(offset * periodDays));
        const weekStart = addDays(endDate, -(periodDays - 1));
        const prevEnd = addDays(weekStart, -1);
        const from = addDays(prevEnd, -(periodDays - 1));

        const [
          cfgRes,
          periodsRes,
          logsRes,
          mealsRes,
          workoutsRes,
          moveLogsRes,
          movePlanRes,
          symptomsRes,
          postMealRes,
          medsRes,
          medLogsRes,
        ] = await Promise.all([
          supabase.from('cycle_config').select('*').eq('user_id', uid).maybeSingle(),
          supabase.from('periods').select('*').eq('user_id', uid).order('start_date', { ascending: false }).limit(30),
          // '*' so the check-in columns come along once their migration is applied.
          readDailyLogs(uid, from, endDate),
          supabase.from('meal_plan_entries').select('done').eq('user_id', uid).gte('plan_date', weekStart).lte('plan_date', endDate),
          supabase.from('workout_plan_entries').select('done, kind').eq('user_id', uid).gte('plan_date', weekStart).lte('plan_date', endDate),
          readWorkoutDates(uid, from, endDate),
          supabase.from('workout_plan_entries').select('plan_date, kind').eq('user_id', uid).eq('done', true).gte('plan_date', from).lte('plan_date', endDate),
          readPMOSSymptoms(uid, from, endDate),
          hideNumbers
            ? Promise.resolve({ data: [], error: null })
            : supabase
                .from('pmos_metrics')
                .select('date,glucose_mg_dl,minutes_after_meal')
                .eq('user_id', uid)
                .eq('glucose_context', 'post_meal')
                .not('glucose_mg_dl', 'is', null)
                .gte('date', from)
                .lte('date', endDate),
          supabase
            .from('medications')
            .select('id,times,days_of_week,start_date,created_at,pack_active_days,pack_break_days,pack_start_date')
            .eq('user_id', uid)
            .eq('active', true),
          supabase
            .from('medication_logs')
            .select('medication_id,date,scheduled_time,taken,taken_at')
            .eq('user_id', uid)
            .gte('date', from)
            .lte('date', endDate),
        ]);

        const config: CycleConfig = (cfgRes.data as CycleConfig | null) ?? {
          id: '', user_id: uid, cycle_length: 28, last_period_start: null,
          workout_prefs: [], dietary_prefs: [], archetype: null, created_at: '', updated_at: '',
        };
        const periods = (periodsRes.data ?? []) as Period[];
        const phaseOf = (date: string) => {
          const history = periods.filter((p) => p.start_date.slice(0, 10) <= date);
          const historicalConfig = { ...config, last_period_start: config.last_period_start && config.last_period_start.slice(0, 10) <= date ? config.last_period_start : null };
          return computeCycleInfo(historicalConfig, history, parseISODate(date)).phase;
        };

        // Plan tables may not exist yet (migration not applied): then adherence is simply omitted.
        const meals = mealsRes.error ? [] : (mealsRes.data ?? []);
        const workouts = (workoutsRes.error ? [] : (workoutsRes.data ?? [])).filter((w: any) => w.kind !== 'rest');
        const adherence: Adherence = {
          mealsPlanned: meals.length,
          mealsDone: meals.filter((m: any) => m.done).length,
          workoutsPlanned: workouts.length,
          workoutsDone: workouts.filter((w: any) => w.done).length,
        };

        let medicationSummary: MedicationSummaryWindow | undefined;
        if (!medsRes.error && !medLogsRes.error && medsRes.data?.length) {
          const meds = (medsRes.data as SchedulableMedication[]).map((m) => ({
            ...m,
            times: Array.isArray(m.times) ? m.times : [],
          }));
          const medLogs = (medLogsRes.data ?? []) as DoseLog[];
          const curMeds = medAdherence(meds, medLogs, weekStart, endDate, today);
          const prevMeds = medAdherence(meds, medLogs, from, prevEnd, today);
          if (curMeds.total > 0 || prevMeds.total > 0) {
            medicationSummary = {
              taken: curMeds.taken,
              total: curMeds.total,
              previousTaken: prevMeds.taken,
              previousTotal: prevMeds.total,
            };
          }
        }

        const moveDates = new Set(moveLogsRes);
        for (const w of (movePlanRes.error ? [] : movePlanRes.data ?? []) as any[]) if (w.kind !== 'rest') moveDates.add(String(w.plan_date).slice(0, 10));
        const nowInfo = computeCycleInfo(config, periods, new Date());
        const answers = ((cfgRes.data as any)?.onboarding_answers ?? {}) as OnboardingAnswers;
        const phaseReliable = !!(periods.length || config.last_period_start) && !phaseIsUnreliable({ ...nowInfo, hormonal: usesHormonalContraception(answers) });

        const postMealGlucose: PostMealSummaryReading[] = hideNumbers || postMealRes.error
          ? []
          : ((postMealRes.data ?? []) as { date: string; glucose_mg_dl: number; minutes_after_meal?: number | null }[])
              .map((row) => ({
                date: String(row.date).slice(0, 10),
                glucose: Number(row.glucose_mg_dl),
                minutesAfterMeal: row.minutes_after_meal ?? null,
              }))
              .filter((row) => Number.isFinite(row.glucose));

        const logs = new Map(logsRes.data.map((log) => [log.date.slice(0, 10), log]));
        const ratings = new Map(symptomsRes.data.map((row) => [row.date.slice(0, 10), scoresFromEntry(row)]));
        const dates = new Set([...logs.keys(), ...ratings.keys()]);
        const result = buildWeeklySummary({
          logs: [...dates].flatMap((date) => {
            const log = logs.get(date);
            const scores = ratings.get(date) ?? {};
            const rated = Object.entries(scores);
            if (!log && !rated.length) return [];
            const present = new Set((log?.symptoms ?? []).map(legacySymptomKey));
            for (const [key, score] of rated) {
              if (score > 0) present.add(key);
              else present.delete(key);
            }
            const symptomKeys = [...present];
            return [{
              date,
              energy: log?.energy_level ?? null,
              sleepHours: log?.sleep_hours != null ? Number(log.sleep_hours) : null,
              symptoms: symptomKeys.map((key) => symptomLabel(key, language)),
              symptomKeys,
              hasCravings: scores.cravings !== 0 && (present.has('cravings') || (log?.cravings?.length ?? 0) > 0),
              healthSleepOnly: log?.health_sleep_only === true && rated.length === 0,
              elevatedSymptoms: Object.entries(scores).filter(([key, v]) => v >= 2 && key !== 'cravings').map(([key]) => symptomLabel(key, language)),
            }];
          }),
          moveDates: Array.from(moveDates),
          phaseReliable,
          postMealGlucose,
          medicationSummary,
          periodDays,
          endDate,
          phaseOf,
          adherence,
          language,
        });
        if (!cancelled) {
          setSummary(result);
          setPartial(!!(logsRes.error || symptomsRes.error || medsRes.error || medLogsRes.error));
        }
      } catch (err) {
        console.error('Weekly summary error:', err);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [hideNumbers, language, offset, periodDays, recordsRevision]);

  return { summary, loading, partial, userId };
}
