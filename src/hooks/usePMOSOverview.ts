'use client';
import { useRecordsRevision } from '@/hooks/useRecordsRevision';
import { readDailyLogs, readPMOSSymptoms, readWorkoutDates } from '@/lib/sync/readRecords';
import { weightSeries } from '@/lib/health/dailyMeasurements';
import { scoresFromEntry } from '@/lib/pmos/symptomCatalog';
import { useEffect, useMemo, useState } from 'react';
import { supabase } from '@/lib/supabase';
import { toLocalISO } from '@/lib/medications/schedule';
import type { Medication, MedicationLog } from '@/hooks/useMedications';
import type { CycleSign } from '@/lib/cycle/fertilitySigns';
import { expectsLongGaps, usesHormonalContraception } from '@/features/setup/onboarding';
import { useOnboardingAnswers } from '@/hooks/useOnboardingAnswers';
import type { Pregnancy } from '@/lib/cycle/pregnancy';
import type { MealGlucoseReading } from '@/lib/pmos/mealGlucose';

const SYMPTOM_KEYS = ['acne', 'fatigue', 'hirsutism', 'hair_loss', 'mood_swings', 'bloating'] as const;

export interface PMOSOverviewData {
  unavailable?: { medications: boolean; labs: boolean; hirsutism: boolean };
  today: string;
  periodStarts: string[];
  configuredLastPeriod?: string | null;
  configuredCycleLength?: number | null;
  /** Periods with their end date, for bleeding-intensity checks. */
  periodRuns: { start_date: string; end_date: string | null }[];
  medications: Medication[];
  medLogs: MedicationLog[];
  symptomTotals: { date: string; total: number }[];
  fastingGlucose: { date: string; value: number }[];
  bloodPressureDates: string[];
  /** Most recent blood pressure reading, or null. */
  latestBloodPressure: { date: string; systolic: number; diastolic: number } | null;
  /** From the body profile; null when not set or the column does not exist yet. */
  heightCm: number | null;
  latestWeightKg: number | null;
  /** ref_low / ref_high are the lab's own range when it was logged. */
  labs: { date: string; marker: string; value: number; ref_low?: number | null; ref_high?: number | null }[];
  dailyLogs: { date: string; sleep_hours: number | null; energy_level: number | null; symptoms: string[] | null; health_sleep_only?: boolean }[];
  signs: CycleSign[];
  /** Post-meal readings with their meal; [] when the meal columns do not exist yet. */
  mealReadings: MealGlucoseReading[];
  /** Dates with a logged workout (last 120 days). */
  workoutDates: string[];
  healthData: { date: string; steps: number | null; sleep_duration_seconds: number | null }[];
  acne: { date: string; value: number }[];
  hirsutism: { date: string; total: number }[];
  waist: { date: string; value: number }[];
  doseChanges: { medication_id: string; date: string; dose: string; weeks: number }[];
  sideEffects: { medication_id: string; date: string; effect: string; severity: number }[];
  hormonal: boolean;
  /** Hormonal contraception, breastfeeding or perimenopause: long gaps without a period are expected. */
  gapsExpected: boolean;
  /** Pregnancy intervals ([] when the table does not exist yet). */
  pregnancies: Pregnancy[];
  /** Questionnaire goal; 'fertility' is the "trying to conceive" mode. */
  goal: string | null;
}
type LoadedData = Omit<PMOSOverviewData, 'hormonal' | 'gapsExpected' | 'goal'>;

const daysAgo = (n: number) => { const d = new Date(); d.setDate(d.getDate() - n); return toLocalISO(d); };

/**
 * Everything the PMOS overview cards need, loaded once. Each query fails soft so a missing
 * table (migration not applied yet) only hides the card that depends on it.
 */
export function usePMOSOverview() {
  const recordsRevision = useRecordsRevision();
  const [loaded, setLoaded] = useState<LoadedData | null>(null);
  const answers = useOnboardingAnswers();
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    (async () => {
      const { data: { session } } = await supabase.auth.getSession();
      const user = session?.user;
      if (!user) { if (!cancelled) { setLoaded(null); setLoading(false); } return; }
      const uid = user.id;
      const unavailable = { medications: false, labs: false, hirsutism: false };
      const rows = async <T,>(q: PromiseLike<{ data: unknown; error: unknown }>, section?: keyof typeof unavailable): Promise<T[]> => {
        const { data: d, error } = await q;
        if (error && section) unavailable[section] = true;
        return error ? [] : ((d as T[]) ?? []);
      };
      const [periods, config, meds, logs, symptoms, metrics, labs, daily, signs, mealRows, workouts, health, hirsutism, sideEffects, doseChanges, pregnancies, profile, healthWeights] = await Promise.all([
        rows<{ start_date: string; end_date?: string | null }>(supabase.from('periods').select('start_date,end_date').eq('user_id', uid).order('start_date', { ascending: false }).limit(36)),
        rows<{ last_period_start: string | null; cycle_length: number | null }>(supabase.from('cycle_config').select('last_period_start,cycle_length').eq('user_id', uid).limit(1)),
        rows<Medication>(supabase.from('medications').select('*').eq('user_id', uid).order('created_at'), 'medications'),
        rows<MedicationLog>(supabase.from('medication_logs').select('*').eq('user_id', uid).gte('date', daysAgo(180)), 'medications'),
        readPMOSSymptoms(uid, daysAgo(400), daysAgo(0)).then((result) => result.data),
        rows<{ date: string; glucose_mg_dl: number | null; glucose_context: string | null; systolic?: number | null; diastolic?: number | null; waist_cm?: number | null; weight_kg?: number | null }>(
          supabase.from('pmos_metrics').select('*').eq('user_id', uid).order('date').order('created_at').order('id'), 'labs'),
        // '*' so the lab range columns come along once their migration is applied.
        rows<{ date: string; marker: string; value: number; ref_low?: number | null; ref_high?: number | null }>(supabase.from('lab_results').select('*').eq('user_id', uid), 'labs'),
        readDailyLogs(uid, daysAgo(120), daysAgo(0)).then((result) => result.data),
        rows<Record<string, unknown>>(supabase.from('cycle_signs').select('*').eq('user_id', uid).gte('date', daysAgo(220))),
        // Names the new columns on purpose: if the migration is missing this errors and rows() returns [].
        rows<{ date: string; glucose_mg_dl: number | null; meal_label: string | null; meal_slot: MealGlucoseReading['mealSlot']; minutes_after_meal: 60 | 120 | null }>(
          supabase.from('pmos_metrics').select('date,glucose_mg_dl,meal_label,meal_slot,minutes_after_meal')
            .eq('user_id', uid).eq('glucose_context', 'post_meal').not('glucose_mg_dl', 'is', null)),
        Promise.all([
          readWorkoutDates(uid, daysAgo(120), daysAgo(0)),
          rows<{ plan_date: string; kind: string }>(supabase.from('workout_plan_entries').select('plan_date,kind').eq('user_id', uid).eq('done', true).gte('plan_date', daysAgo(120)).lte('plan_date', daysAgo(0))),
        ]).then(([logged, planned]) => [...new Set([...logged, ...planned.filter((item) => item.kind !== 'rest').map((item) => item.plan_date.slice(0, 10))])]),
        rows<PMOSOverviewData['healthData'][number]>(
          supabase.from('health_data').select('date,steps,sleep_duration_seconds').eq('user_id', uid).gte('date', daysAgo(120))),
        rows<{ date: string; total: number }>(supabase.from('hirsutism_scores').select('date,total').eq('user_id', uid), 'hirsutism'),
        rows<PMOSOverviewData['sideEffects'][number]>(supabase.from('medication_side_effects').select('medication_id,date,effect,severity').eq('user_id', uid), 'medications'),
        rows<PMOSOverviewData['doseChanges'][number]>(supabase.from('medication_dose_changes').select('medication_id,date,dose,weeks').eq('user_id', uid), 'medications'),
        rows<{ id: string; start_date: string; positive_test_date: string | null; end_date: string | null }>(
          supabase.from('pregnancies').select('id,start_date,positive_test_date,end_date').eq('user_id', uid)),
        // Separate from the config query above so a missing column does not hide the last period.
        rows<{ height_cm: number | null }>(supabase.from('cycle_config').select('height_cm').eq('user_id', uid).limit(1)),
        rows<{ date: string; weight_kg: number }>(supabase.from('health_data').select('date,weight_kg').eq('user_id', uid).not('weight_kg', 'is', null).order('date', { ascending: false })),
      ]);
      const byDateDesc = <T extends { date: string }>(xs: T[]) => [...xs].sort((a, b) => String(b.date).localeCompare(String(a.date)));
      const lastBp = byDateDesc(metrics.filter((m) => m.systolic != null && m.diastolic != null))[0];
      const lastWeight = weightSeries(metrics, healthWeights).at(-1);
      const starts = periods.map((p) => p.start_date.slice(0, 10));
      const configStart = config[0]?.last_period_start?.slice(0, 10);
      if (cancelled) return;

      setLoaded({
        unavailable,
        today: toLocalISO(new Date()),
        periodStarts: starts.length ? starts.sort() : configStart ? [configStart] : [],
        configuredLastPeriod: configStart ?? null,
        configuredCycleLength: config[0]?.cycle_length ?? null,
        periodRuns: periods.map((p) => ({ start_date: p.start_date.slice(0, 10), end_date: p.end_date ? p.end_date.slice(0, 10) : null })),
        pregnancies: pregnancies.map((p) => ({
          id: p.id, start_date: String(p.start_date).slice(0, 10),
          positive_test_date: p.positive_test_date ? String(p.positive_test_date).slice(0, 10) : null,
          end_date: p.end_date ? String(p.end_date).slice(0, 10) : null,
        })),
        medications: meds,
        medLogs: logs,
        // Existing aggregate insights compare the same six symptoms, only on complete check-ins.
        symptomTotals: symptoms.flatMap((entry) => {
          const scores = scoresFromEntry(entry);
          if (!SYMPTOM_KEYS.every((key) => scores[key] != null)) return [];
          return [{ date: entry.date.slice(0, 10), total: SYMPTOM_KEYS.reduce((sum, key) => sum + scores[key]!, 0) }];
        }),
        fastingGlucose: metrics
          .filter((m) => m.glucose_context === 'fasting' && m.glucose_mg_dl != null)
          .map((m) => ({ date: m.date, value: Number(m.glucose_mg_dl) }))
          .concat(labs.filter((l) => l.marker === 'fasting_glucose').map((l) => ({ date: l.date, value: Number(l.value) }))),
        bloodPressureDates: metrics.filter((m) => m.systolic != null).map((m) => m.date),
        latestBloodPressure: lastBp ? { date: String(lastBp.date).slice(0, 10), systolic: Number(lastBp.systolic), diastolic: Number(lastBp.diastolic) } : null,
        heightCm: profile[0]?.height_cm != null ? Number(profile[0].height_cm) : null,
        latestWeightKg: lastWeight?.value ?? null,
        labs: labs.map((l) => ({
          date: String(l.date).slice(0, 10), marker: l.marker, value: Number(l.value),
          ref_low: l.ref_low != null ? Number(l.ref_low) : null, ref_high: l.ref_high != null ? Number(l.ref_high) : null,
        })),
        dailyLogs: daily,
        doseChanges: doseChanges.map((c) => ({ ...c, date: String(c.date).slice(0, 10), weeks: Number(c.weeks) })),
        sideEffects: sideEffects.map((e) => ({ ...e, date: String(e.date).slice(0, 10) })),
        workoutDates: workouts,
        healthData: health.map((h) => ({ ...h, date: String(h.date).slice(0, 10) })),
        acne: symptoms.flatMap((x) => { const score = scoresFromEntry(x).acne; return score == null ? [] : [{ date: x.date.slice(0, 10), value: score }]; }),
        hirsutism: hirsutism.map((h) => ({ date: String(h.date).slice(0, 10), total: Number(h.total) })),
        waist: metrics.filter((m) => m.waist_cm != null).map((m) => ({ date: String(m.date).slice(0, 10), value: Number(m.waist_cm) })),
        mealReadings: mealRows.map((m) => ({
          date: m.date ? String(m.date).slice(0, 10) : undefined,
          glucose: Number(m.glucose_mg_dl),
          mealLabel: m.meal_label,
          mealSlot: m.meal_slot,
          minutesAfterMeal: m.minutes_after_meal,
        })),
        signs: signs.map((r) => ({
          date: String(r.date).slice(0, 10),
          spotting: !!r.spotting,
          bbtCelsius: r.bbt_celsius != null ? Number(r.bbt_celsius) : null,
          bbtDisturbed: !!r.bbt_disturbed,
          cervicalMucus: (r.cervical_mucus as CycleSign['cervicalMucus']) ?? null,
          sexCount: 0,
          sexProtection: null,
          notes: null,
          lhTest: (r.lh_test as CycleSign['lhTest']) ?? null,
          pregnancyTest: (r.pregnancy_test as CycleSign['pregnancyTest']) ?? null,
          flow: (r.flow as CycleSign['flow']) ?? null,
          clots: !!r.clots,
          pain: r.pain != null ? Number(r.pain) : null,
        })),
      });
      setLoading(false);
    })().catch(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [recordsRevision]);

  const data = useMemo<PMOSOverviewData | null>(
    () => (loaded ? {
      ...loaded,
      hormonal: usesHormonalContraception(answers),
      gapsExpected: usesHormonalContraception(answers) || expectsLongGaps(answers),
      goal: answers.goal ?? null,
    } : null),
    [loaded, answers],
  );
  return { data, loading };
}
