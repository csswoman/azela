import { shiftDate, validDate } from '@/lib/pmos/treatmentComparison';
import { scoresFromEntry } from '@/lib/pmos/symptomCatalog';
import type { PMOSSymptomEntry } from '@/types';
import type { TrackingDailyLogLite, TrackingMedicationLogLite, TrackingSideEffectLite } from './summary';
import type { CustomTracking } from './types';
import { diffDaysInclusive, type TrackingWindow } from './window';

export type MapState = 'past' | 'current' | 'future';
export type TrackingMap =
  | { unit: 'days'; cells: { recorded: boolean; state: MapState }[] }
  | { unit: 'weeks'; cells: { recorded: number; state: MapState }[] }
  | { unit: 'cycles'; cells: { days: number; expected: number; periodDays: number; state: MapState }[] };

export interface TrackingRecords {
  symptomEntries: Partial<PMOSSymptomEntry>[];
  dailyLogs: TrackingDailyLogLite[];
  workoutDates: string[];
  mealDates: string[];
  photoDates: string[];
  medicationLogs: TrackingMedicationLogLite[];
  sideEffects: TrackingSideEffectLite[];
  bleedingDates: string[];
}

/** Days with at least one entry of what the tracking observes. A symptom rated "none" is an entry too. */
export function recordedDates(tracking: Pick<CustomTracking, 'symptomKeys' | 'dataSources'>, records: TrackingRecords): Set<string> {
  const has = new Set(tracking.dataSources);
  const out = new Set<string>();
  const add = (date?: string | null) => { if (date) out.add(date.slice(0, 10)); };
  if (has.has('symptoms')) {
    for (const entry of records.symptomEntries) {
      const scores = scoresFromEntry(entry);
      if (tracking.symptomKeys.some((key) => scores[key] != null)) add(entry.date);
    }
  }
  for (const log of records.dailyLogs) {
    if ((has.has('energy') && log.energy_level != null) || (has.has('sleep') && log.sleep_hours != null)) add(log.date);
  }
  if (has.has('activity')) records.workoutDates.forEach(add);
  if (has.has('meals')) records.mealDates.forEach(add);
  if (has.has('photos')) records.photoDates.forEach(add);
  if (has.has('medications')) records.medicationLogs.forEach((m) => { if (m.taken) add(m.date); });
  if (has.has('side_effects')) records.sideEffects.forEach((s) => add(s.date));
  if (has.has('bleeding')) records.bleedingDates.forEach(add);
  return out;
}

/** What the progress picture draws: a cell per day, per week or per cycle. */
export function buildTrackingMap(
  tracking: Pick<CustomTracking, 'durationValue' | 'durationUnit'>,
  win: TrackingWindow,
  recorded: Set<string>,
  periods: { start_date: string; end_date?: string | null }[],
  averageCycleLength: number,
): TrackingMap {
  if (tracking.durationUnit === 'cycles') {
    const inWindow = periods
      .filter((p) => validDate(p.start_date) && p.start_date >= win.startDate && p.start_date <= win.effectiveEndDate)
      .sort((a, b) => a.start_date.localeCompare(b.start_date));
    return {
      unit: 'cycles',
      cells: Array.from({ length: Math.max(1, tracking.durationValue) }, (_, i) => {
        const period = inWindow[i];
        if (!period) return { days: 0, expected: averageCycleLength, periodDays: 0, state: 'future' as const };
        const next = inWindow[i + 1];
        const days = diffDaysInclusive(period.start_date, next ? shiftDate(next.start_date, -1) : win.effectiveEndDate);
        return {
          days,
          expected: next || win.isComplete ? days : Math.max(averageCycleLength, days),
          periodDays: Math.max(1, diffDaysInclusive(period.start_date, period.end_date || period.start_date)),
          state: next || win.isComplete ? 'past' as const : 'current' as const,
        };
      }),
    };
  }

  const stateOf = (start: string, end: string): MapState =>
    start > win.effectiveEndDate ? 'future' : !win.isComplete && end >= win.effectiveEndDate ? 'current' : 'past';

  if (tracking.durationUnit === 'weeks') {
    return {
      unit: 'weeks',
      cells: Array.from({ length: Math.max(1, tracking.durationValue) }, (_, i) => {
        const start = shiftDate(win.startDate, i * 7);
        const days = Array.from({ length: 7 }, (_, d) => shiftDate(start, d));
        return {
          recorded: days.filter((d) => d <= win.effectiveEndDate && recorded.has(d)).length,
          state: stateOf(start, days[6]),
        };
      }),
    };
  }

  return {
    unit: 'days',
    cells: Array.from({ length: Math.max(1, tracking.durationValue) }, (_, i) => {
      const day = shiftDate(win.startDate, i);
      return { recorded: day <= win.effectiveEndDate && recorded.has(day), state: stateOf(day, day) };
    }),
  };
}
