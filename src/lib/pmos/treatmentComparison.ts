import { scoresFromEntry, SYMPTOM_KEYS, type SymptomKey } from './symptomCatalog';
import { PHASE_KEYS, type PhaseKey } from '@/lib/cycle/patterns';
import type { PMOSSymptomEntry } from '@/types';

export const TREATMENTS_CHANGED_EVENT = 'cs:treatments-changed';
export const COMPARISON_WINDOWS = [14, 28, 56] as const;
export type ComparisonWindow = (typeof COMPARISON_WINDOWS)[number];

/** Validates a stored window preference, falling back to 28 days. */
export function parseComparisonWindow(value: unknown): ComparisonWindow {
  return value === 14 || value === 28 || value === 56 ? value : 28;
}
export interface TreatmentAnchor {
  id: string; sourceId: string; kind: 'medication' | 'dose' | 'care'; label: string;
  date: string; endDate?: string | null;
}
export function validDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const d = new Date(`${value}T12:00:00Z`);
  return Number.isFinite(d.getTime()) && d.toISOString().slice(0, 10) === value;
}
export function shiftDate(value: string, days: number): string {
  const d = new Date(`${value}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}
export interface SymptomComparison {
  key: SymptomKey; before: { n: number; average: number | null }; after: { n: number; average: number | null };
  delta: number | null;
}
export function compareTreatment(
  entries: Partial<PMOSSymptomEntry>[], anchor: TreatmentAnchor, anchors: TreatmentAnchor[], today: string, days: 14 | 28 | 56 = 28,
) {
  if (!validDate(anchor.date) || !validDate(today) || anchor.date > today) return null;
  const beforeStart = shiftDate(anchor.date, -days), beforeEnd = shiftDate(anchor.date, -1);
  const nextChange = anchors.filter((a) => a.sourceId === anchor.sourceId && a.date > anchor.date && validDate(a.date)).sort((a, b) => a.date.localeCompare(b.date))[0];
  const ends = [today, shiftDate(anchor.date, days - 1)];
  if (anchor.endDate && validDate(anchor.endDate)) ends.push(anchor.endDate);
  if (nextChange) ends.push(shiftDate(nextChange.date, -1));
  const afterEnd = ends.sort()[0];
  // Last observation for each date wins; missing symptoms never become zero.
  const byDate = new Map<string, ReturnType<typeof scoresFromEntry>>();
  for (const entry of entries) if (entry.date && validDate(entry.date) && entry.date <= today) byDate.set(entry.date, scoresFromEntry(entry));
  const group = (key: SymptomKey, start: string, end: string) => {
    const values = [...byDate].filter(([date]) => date >= start && date <= end)
      .flatMap(([, scores]) => scores[key] == null ? [] : [scores[key]!]);
    return { n: values.length, average: values.length ? values.reduce<number>((a, b) => a + b, 0) / values.length : null };
  };
  const rows: SymptomComparison[] = SYMPTOM_KEYS.map((key) => {
    const before = group(key, beforeStart, beforeEnd), after = group(key, anchor.date, afterEnd);
    return { key, before, after, delta: before.n >= 3 && after.n >= 3 ? after.average! - before.average! : null };
  }).filter((row) => row.before.n || row.after.n);
  const concurrent = anchors.filter((a) => a.id !== anchor.id && a.date >= beforeStart && a.date <= afterEnd && validDate(a.date));
  return { beforeStart, beforeEnd, afterStart: anchor.date, afterEnd, nextChange, rows, concurrent };
}

export interface SideEffectEntry {
  medication_id: string;
  date: string;
  effect: string;
  severity: number;
}

export interface PhaseBucket {
  n: number;
  average: number | null;
}

export interface PhaseSymptomComparison {
  key: SymptomKey;
  phases: Record<PhaseKey, { before: PhaseBucket; after: PhaseBucket; delta: number | null }>;
}

export interface PhaseSideEffectComparison {
  effect: string;
  mappedSymptom: SymptomKey | null;
  phases: Record<PhaseKey, { baseline: PhaseBucket; reported: PhaseBucket; delta: number | null }>;
}

const EFFECT_TO_SYMPTOM: Partial<Record<string, SymptomKey>> = {
  bloating: 'bloating',
  diarrhea: 'diarrhea',
  headache: 'headache',
  fatigue: 'fatigue',
  breast_tenderness: 'breast_tenderness',
  mood_changes: 'mood_swings',
};

function bucket(values: number[]): PhaseBucket {
  return {
    n: values.length,
    average: values.length ? values.reduce((a, b) => a + b, 0) / values.length : null,
  };
}

/**
 * Groups daily symptom ratings and reported medication side effects by cycle phase,
 * comparing the pre-treatment baseline against the full active treatment period.
 */
export function compareTreatmentByPhase(
  entries: Partial<PMOSSymptomEntry>[],
  sideEffects: SideEffectEntry[],
  anchor: TreatmentAnchor,
  anchors: TreatmentAnchor[],
  today: string,
  getPhase: (date: string) => PhaseKey | null,
) {
  if (!validDate(anchor.date) || !validDate(today) || anchor.date > today) return null;
  const nextChange = anchors
    .filter((a) => a.sourceId === anchor.sourceId && a.date > anchor.date && validDate(a.date))
    .sort((a, b) => a.date.localeCompare(b.date))[0];
  const ends = [today];
  if (anchor.endDate && validDate(anchor.endDate)) ends.push(anchor.endDate);
  if (nextChange) ends.push(shiftDate(nextChange.date, -1));
  const afterEnd = ends.sort()[0];

  const byDate = new Map<string, ReturnType<typeof scoresFromEntry>>();
  for (const entry of entries) {
    const date = entry.date?.slice(0, 10);
    if (date && validDate(date) && date <= afterEnd) byDate.set(date, scoresFromEntry(entry));
  }

  const phaseOf = new Map<string, PhaseKey>();
  for (const date of byDate.keys()) {
    const phase = getPhase(date);
    if (phase) phaseOf.set(date, phase);
  }

  const beforeByKeyPhase = new Map<SymptomKey, Record<PhaseKey, number[]>>();
  const afterByKeyPhase = new Map<SymptomKey, Record<PhaseKey, number[]>>();
  const emptyPhaseMap = (): Record<PhaseKey, number[]> => ({
    menstrual: [], follicular: [], ovulation: [], luteal: [],
  });

  for (const key of SYMPTOM_KEYS) {
    beforeByKeyPhase.set(key, emptyPhaseMap());
    afterByKeyPhase.set(key, emptyPhaseMap());
  }

  for (const [date, scores] of byDate) {
    const phase = phaseOf.get(date);
    if (!phase) continue;
    const target = date < anchor.date ? beforeByKeyPhase : afterByKeyPhase;
    for (const key of SYMPTOM_KEYS) {
      const score = scores[key];
      if (score != null) target.get(key)![phase].push(score);
    }
  }

  const symptomRows: PhaseSymptomComparison[] = SYMPTOM_KEYS.flatMap((key) => {
    const bMap = beforeByKeyPhase.get(key)!;
    const aMap = afterByKeyPhase.get(key)!;
    let hasAny = false;
    const phases = Object.fromEntries(PHASE_KEYS.map((p) => {
      const before = bucket(bMap[p]);
      const after = bucket(aMap[p]);
      if (before.n > 0 || after.n > 0) hasAny = true;
      const delta = before.n >= 1 && after.n >= 1 ? after.average! - before.average! : null;
      return [p, { before, after, delta }];
    })) as PhaseSymptomComparison['phases'];
    return hasAny ? [{ key, phases }] : [];
  });

  symptomRows.sort((a, b) => {
    const aBoth = PHASE_KEYS.some((p) => a.phases[p].before.n > 0 && a.phases[p].after.n > 0) ? 1 : 0;
    const bBoth = PHASE_KEYS.some((p) => b.phases[p].before.n > 0 && b.phases[p].after.n > 0) ? 1 : 0;
    return bBoth - aBoth;
  });

  const medId = anchor.sourceId.startsWith('med:') ? anchor.sourceId.slice(4) : null;
  const effectMap = new Map<string, Record<PhaseKey, number[]>>();
  if (medId) {
    for (const se of sideEffects) {
      const date = se.date?.slice(0, 10);
      if (
        se.medication_id !== medId
        || !date || !validDate(date) || date < anchor.date || date > afterEnd
        || !Number.isFinite(se.severity) || se.severity < 1 || se.severity > 3
      ) continue;
      const phase = getPhase(date);
      if (!phase) continue;
      let bucketMap = effectMap.get(se.effect);
      if (!bucketMap) {
        bucketMap = emptyPhaseMap();
        effectMap.set(se.effect, bucketMap);
      }
      bucketMap[phase].push(se.severity);
    }
  }

  const sideEffectRows: PhaseSideEffectComparison[] = [...effectMap.entries()].map(([effect, eMap]) => {
    const mappedSymptom = EFFECT_TO_SYMPTOM[effect] ?? null;
    const bMap = mappedSymptom ? beforeByKeyPhase.get(mappedSymptom)! : null;
    const phases = Object.fromEntries(PHASE_KEYS.map((p) => {
      const reported = bucket(eMap[p]);
      const baseline = bMap ? bucket(bMap[p]) : { n: 0, average: null };
      const delta = baseline.n >= 1 && reported.n >= 1 ? reported.average! - baseline.average! : null;
      return [p, { baseline, reported, delta }];
    })) as PhaseSideEffectComparison['phases'];
    return { effect, mappedSymptom, phases };
  }).sort((a, b) => {
    const total = (r: PhaseSideEffectComparison) => PHASE_KEYS.reduce((sum, p) => sum + r.phases[p].reported.n, 0);
    return total(b) - total(a);
  });

  return { afterStart: anchor.date, afterEnd, symptomRows, sideEffectRows };
}
