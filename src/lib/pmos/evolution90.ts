import type { PMOSOverviewData } from '@/hooks/usePMOSOverview';
import { cyclePairs } from '@/lib/cycle/pregnancy';
import { medicationStart } from '@/lib/medications/schedule';
import { shiftDate } from './treatmentComparison';

export const EVOLUTION_WINDOW_DAYS = 90;
export const SPARSE_WINDOW_DAYS = 14;

export interface WindowMetric {
  daysObserved: number;
  average: number | null;
}

export interface CycleSpread {
  count: number;
  minDays: number | null;
  maxDays: number | null;
  spreadDays: number | null;
}

export interface TreatmentChangeMarker {
  id: string;
  date: string;
  kind: 'start' | 'dose';
  label: string;
}

export interface EvolutionWindowSummary {
  start: string;
  end: string;
  loggedDays: number;
  symptomDaysObserved: number;
  symptomDaysPresent: number;
  energy: WindowMetric;
  sleep: WindowMetric;
  cycleSpread: CycleSpread;
  medsTaken: number;
  medsTotal: number;
  labCount: number;
}

export interface Evolution90Report {
  current: EvolutionWindowSummary;
  previous: EvolutionWindowSummary;
  treatmentChanges: TreatmentChangeMarker[];
  markersSummary: { marker: string; currentCount: number; previousCount: number; latestValue: number | null; latestDate: string | null }[];
  coverageWarning: 'none' | 'sparse_current' | 'sparse_previous' | 'coverage_gap';
}

const DAY_MS = 86_400_000;
const parseIso = (iso: string) => {
  const [y, m, d] = iso.slice(0, 10).split('-').map(Number);
  return new Date(y, m - 1, d);
};
const diffDays = (a: string, b: string) => Math.round((parseIso(b).getTime() - parseIso(a).getTime()) / DAY_MS);
const mean = (vals: number[]) => (vals.length ? Math.round((vals.reduce((s, v) => s + v, 0) / vals.length) * 10) / 10 : null);

function summarizeWindow(data: PMOSOverviewData, start: string, end: string): EvolutionWindowSummary {
  const inRange = (d: string) => {
    const iso = d.slice(0, 10);
    return iso >= start && iso <= end;
  };

  const dlInRange = data.dailyLogs.filter((d) => inRange(d.date));
  const loggedDays = new Set(dlInRange.map((d) => d.date.slice(0, 10))).size;

  const symInRange = data.symptomTotals.filter((s) => inRange(s.date));
  const symByDate = new Map<string, number>();
  for (const s of symInRange) symByDate.set(s.date.slice(0, 10), s.total);
  const symptomDaysObserved = symByDate.size;
  const symptomDaysPresent = [...symByDate.values()].filter((total) => total > 0).length;

  const energyVals = dlInRange.flatMap((d) => (d.energy_level != null && Number.isFinite(d.energy_level) ? [d.energy_level] : []));
  const sleepVals = dlInRange.flatMap((d) => (d.sleep_hours != null && Number.isFinite(d.sleep_hours) ? [d.sleep_hours] : []));

  const lengths = cyclePairs(data.periodStarts, data.pregnancies)
    .filter(([a]) => inRange(a))
    .map(([a, b]) => diffDays(a, b))
    .filter((len) => len >= 10 && len <= 180);

  const cycleSpread: CycleSpread = lengths.length
    ? {
        count: lengths.length,
        minDays: Math.min(...lengths),
        maxDays: Math.max(...lengths),
        spreadDays: Math.max(...lengths) - Math.min(...lengths),
      }
    : { count: 0, minDays: null, maxDays: null, spreadDays: null };

  const medLogsInRange = data.medLogs.filter((m) => inRange(m.date));
  const medsTaken = medLogsInRange.filter((m) => m.taken).length;
  const medsTotal = medLogsInRange.length;

  const labCount = data.labs.filter((l) => inRange(l.date)).length;

  return {
    start,
    end,
    loggedDays,
    symptomDaysObserved,
    symptomDaysPresent,
    energy: { daysObserved: energyVals.length, average: mean(energyVals) },
    sleep: { daysObserved: sleepVals.length, average: mean(sleepVals) },
    cycleSpread,
    medsTaken,
    medsTotal,
    labCount,
  };
}

/**
 * Compares the last 90 days against the preceding 90-day period.
 * Deliberately avoids any global severity score and lists treatment changes
 * purely as coinciding events without implying causality.
 */
export function buildEvolution90(data: PMOSOverviewData): Evolution90Report {
  const currentEnd = data.today.slice(0, 10);
  const currentStart = shiftDate(currentEnd, -(EVOLUTION_WINDOW_DAYS - 1));
  const previousEnd = shiftDate(currentStart, -1);
  const previousStart = shiftDate(previousEnd, -(EVOLUTION_WINDOW_DAYS - 1));

  const current = summarizeWindow(data, currentStart, currentEnd);
  const previous = summarizeWindow(data, previousStart, previousEnd);

  const treatmentChanges: TreatmentChangeMarker[] = [];
  for (const med of data.medications) {
    const start = medicationStart(med);
    if (start && start >= currentStart && start <= currentEnd) {
      treatmentChanges.push({
        id: `med-${med.id}-${start}`,
        date: start.slice(0, 10),
        kind: 'start',
        label: med.name,
      });
    }
  }
  for (const dc of data.doseChanges ?? []) {
    const d = dc.date.slice(0, 10);
    if (d >= currentStart && d <= currentEnd) {
      const medName = data.medications.find((m) => m.id === dc.medication_id)?.name;
      treatmentChanges.push({
        id: `dose-${dc.medication_id}-${d}-${dc.dose}`,
        date: d,
        kind: 'dose',
        label: medName ? `${medName} · ${dc.dose}` : dc.dose,
      });
    }
  }
  treatmentChanges.sort((a, b) => b.date.localeCompare(a.date));

  const markerMap = new Map<string, { currentCount: number; previousCount: number; latestValue: number | null; latestDate: string | null }>();
  for (const lab of data.labs) {
    const d = lab.date.slice(0, 10);
    const inCur = d >= currentStart && d <= currentEnd;
    const inPrev = d >= previousStart && d <= previousEnd;
    if (!inCur && !inPrev) continue;
    const cur = markerMap.get(lab.marker) ?? { currentCount: 0, previousCount: 0, latestValue: null, latestDate: null };
    if (inCur) cur.currentCount += 1;
    if (inPrev) cur.previousCount += 1;
    if (!cur.latestDate || d > cur.latestDate) {
      cur.latestDate = d;
      cur.latestValue = typeof lab.value === 'number' ? lab.value : null;
    }
    markerMap.set(lab.marker, cur);
  }
  const markersSummary = [...markerMap.entries()]
    .map(([marker, info]) => ({ marker, ...info }))
    .sort((a, b) => b.currentCount - a.currentCount || b.previousCount - a.previousCount)
    .slice(0, 5);

  let coverageWarning: Evolution90Report['coverageWarning'] = 'none';
  if (current.loggedDays < SPARSE_WINDOW_DAYS) coverageWarning = 'sparse_current';
  else if (previous.loggedDays < SPARSE_WINDOW_DAYS) coverageWarning = 'sparse_previous';
  else if (Math.abs(current.loggedDays - previous.loggedDays) >= 25) coverageWarning = 'coverage_gap';

  return { current, previous, treatmentChanges, markersSummary, coverageWarning };
}
