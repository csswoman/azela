'use client';
import { useMemo } from 'react';
import { useCycleHistory } from '@/hooks/useCycleHistory';
import { computeCycleInfo } from '@/hooks/useCycleInfo';
import {
  estimateCycle, projectCycles, resolveLastPeriodStart, parseLocalDate, daysBetween, addDays, toISODate,
  type CycleEstimate, type CycleProjection,
} from '@/lib/cycle/cycleEngine';
import { cycleHealthFlags, type CycleFlag } from '@/lib/cycle/cycleAnalysis';
import { predictionsPaused, type Pregnancy } from '@/lib/cycle/pregnancy';
import { usePregnancies } from '@/hooks/usePregnancies';
import { useDisplayPrefs } from '@/hooks/useDisplayPrefs';
import { expectsLongGaps, type OnboardingAnswers } from '@/features/setup/onboarding';
import { useOnboardingAnswers } from '@/hooks/useOnboardingAnswers';
import type { CycleConfig, CycleInfo } from '@/types';

export interface CycleOverview {
  info: CycleInfo | null;
  estimate: CycleEstimate | null;
  /** Next cycle: expected period, ovulation and fertile window. */
  next: CycleProjection | null;
  /** Whole days until the most likely period date (negative once that date has passed). */
  daysToPeriod: number | null;
  /** Days past the end of the expected range without a new period; 0 while inside it. */
  daysLate: number;
  /** Patterns in the period log worth raising with a clinician. */
  flags: CycleFlag[];
  /** Whole days until ovulation (negative once passed in this cycle), null without data. */
  daysToOvulation: number | null;
  hasHistory: boolean;
  /** Active pregnancy, if any. */
  pregnancy: Pregnancy | null;
  /** True during a pregnancy and until a period is logged after it: no predictions or phase advice. */
  paused: boolean;
  /** True when the user manually disabled cycle predictions while keeping all tracking. */
  predictionsDisabled: boolean;
  /** Date of the last period start (YYYY-MM-DD), used as the default start of a pregnancy. */
  lastPeriodStart: string | null;
  /** Height in cm from cycle_config when set, used for BMI-based screening intervals. */
  heightCm: number | null;
  /** Leaves pregnancy mode (sets the end date) and refreshes the overview. */
  endPregnancy: (endDate: string) => Promise<boolean>;
  answers: OnboardingAnswers;
  loading: boolean;
}

/** Single source for the dashboard: cycle phase, countdowns and the user's questionnaire answers. */
export function useCycleOverview(): CycleOverview {
  const { config, periods, loading } = useCycleHistory();
  const answers = useOnboardingAnswers();
  const { pregnancies, active: pregnancy, loading: pregLoading, end: endPregnancy } = usePregnancies();
  const { hidePredictions } = useDisplayPrefs();

  return useMemo(() => {
    const heightCm = config?.height_cm != null && Number(config.height_cm) > 0 ? Number(config.height_cm) : null;
    const lastStart = resolveLastPeriodStart(periods.map((period) => period.start_date), config?.last_period_start);
    const hasHistory = lastStart !== null;
    if (!lastStart) {
      return { info: null, estimate: null, next: null, daysToPeriod: null, daysLate: 0, flags: [], daysToOvulation: null, hasHistory, pregnancy, paused: !!pregnancy, predictionsDisabled: hidePredictions, lastPeriodStart: null, heightCm, endPregnancy, answers, loading: loading || pregLoading };
    }
    const cfg: CycleConfig = config ?? {
      id: '', user_id: '', cycle_length: 28, last_period_start: null,
      workout_prefs: [], dietary_prefs: [], archetype: null, created_at: '', updated_at: '',
    };
    const info = computeCycleInfo(cfg, periods, new Date(), pregnancies);
    const estimate = estimateCycle(periods, cfg.cycle_length, pregnancies);
    const next = projectCycles(lastStart, estimate, 1)[0] ?? null;
    const now = new Date();
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const daysToPeriod = next ? daysBetween(today, next.periodStart) : null;
    const ovulationThisCycle = addDays(parseLocalDate(lastStart), estimate.ovulationDay - 1);
    const daysToOvulation = daysBetween(today, ovulationThisCycle);
    // Gap alerts are noise when the user already told us why (breastfeeding, contraception, menopause).
    const flags = cycleHealthFlags(periods.length ? periods : [{ start_date: lastStart }], now, [], pregnancies)
      .filter((f) => !expectsLongGaps(answers) || !['noPeriod90', 'fewPeriodsYear', 'longCycles'].includes(f));
    const paused = predictionsPaused(lastStart, pregnancies, toISODate(today));
    const noPred = paused || hidePredictions;
    return {
      info, estimate, next: noPred ? null : next, daysToPeriod: noPred ? null : daysToPeriod, daysLate: noPred ? 0 : (info.daysLate ?? 0), flags,
      daysToOvulation: noPred ? null : daysToOvulation, hasHistory, pregnancy, paused, predictionsDisabled: hidePredictions, lastPeriodStart: lastStart, heightCm, endPregnancy, answers, loading: loading || pregLoading,
    };
  }, [config, periods, answers, loading, pregnancies, pregnancy, pregLoading, endPregnancy, hidePredictions]);
}
