import { scoresFromEntry, SYMPTOM_KEYS, type SymptomKey } from './symptomCatalog';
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
