'use client';
import { useMemo } from 'react';

import { useCycleHistory } from '@/hooks/useCycleHistory';
import { estimateCycle, parseLocalDate, resolveLastPeriodStart, toISODate } from '@/lib/cycle/cycleEngine';
import { predictionsPaused, type Pregnancy } from '@/lib/cycle/pregnancy';
import { usePregnancies } from '@/hooks/usePregnancies';
import { CyclePhase, type CycleInfo, type CycleConfig, type Period } from '@/types';

export function computeCycleInfo(config: CycleConfig, periods: Period[], now: Date = new Date(), pregnancies: Pregnancy[] = []): CycleInfo {
  const estimate = estimateCycle(periods, config.cycle_length, pregnancies);
  const cycleLength = estimate.cycleLength;

  const lastStart = resolveLastPeriodStart(periods.map((period) => period.start_date), config.last_period_start);
  const lastPeriodStart = lastStart ? parseLocalDate(lastStart) : null;

  if (!lastPeriodStart) {
    return { phase: CyclePhase.FOLLICULAR, cycleDay: 1, daysUntilNextPeriod: cycleLength, cycleLength };
  }

  const today = new Date(now);
  today.setHours(0, 0, 0, 0);
  lastPeriodStart.setHours(0, 0, 0, 0);

  const diffDays = Math.round((today.getTime() - lastPeriodStart.getTime()) / (1000 * 60 * 60 * 24));
  // A cycle only restarts when a new period is logged. Past the expected length the count keeps
  // growing and the period is late: with PMOS that is common, and restarting on our own would show
  // a menstrual phase with no bleeding. Dates before the reference period are projected backwards.
  const cycleDay = diffDays >= 0 ? diffDays + 1 : (((diffDays % cycleLength) + cycleLength) % cycleLength) + 1;
  const daysUntilNextPeriod = Math.max(0, cycleLength - cycleDay + 1);
  const paused = predictionsPaused(toISODate(lastPeriodStart), pregnancies, toISODate(today));
  const daysLate = paused ? 0 : Math.max(0, cycleDay - 1 - estimate.longestExpected);

  let phase: CyclePhase;
  if (cycleDay <= estimate.periodLength) {
    phase = CyclePhase.MENSTRUAL;
  } else if (cycleDay < estimate.ovulationDay) {
    phase = CyclePhase.FOLLICULAR;
  } else if (cycleDay <= estimate.ovulationDay + 1) {
    phase = CyclePhase.OVULATION;
  } else {
    phase = CyclePhase.LUTEAL;
  }

  return {
    phase,
    cycleDay,
    daysUntilNextPeriod,
    cycleLength,
    periodLength: estimate.periodLength,
    ovulationDay: estimate.ovulationDay,
    fertileStartDay: estimate.fertileStartDay,
    fertileEndDay: estimate.fertileEndDay,
    irregular: estimate.irregular,
    confidence: estimate.confidence,
    overdue: !paused && cycleDay > cycleLength,
    daysLate,
    paused,
  };
}

export function useCycleInfo() {
  const { config, periods, loading } = useCycleHistory();
  const { pregnancies, loading: pregLoading } = usePregnancies();
  const cycleInfo = useMemo(() => {
    if (pregLoading || (!periods.length && !config?.last_period_start)) return null;
    const fallback: CycleConfig = {
      id: '', user_id: '', cycle_length: 28, last_period_start: null,
      workout_prefs: [], dietary_prefs: [], archetype: null, created_at: '', updated_at: '',
    };
    return computeCycleInfo(config ?? fallback, periods, new Date(), pregnancies);
  }, [config, periods, pregLoading, pregnancies]);
  return { cycleInfo, loading: loading || pregLoading };
}
