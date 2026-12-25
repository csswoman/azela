import { scoresFromEntry, type SymptomKey } from './symptomCatalog';
import { shiftDate } from './treatmentComparison';
import type { PMOSSymptomEntry } from '@/types';

export interface SymptomDays {
  key: SymptomKey;
  /** One cell per day, oldest first: null without a record, 0 none, 1 to 3 intensity. */
  cells: { date: string; score: number | null }[];
  /** Days with mild, moderate and strong intensity. */
  severity: [number, number, number];
  days: number;
  /** Against the window before; null when nothing was logged in it. */
  delta: number | null;
}

/** Days with each symptom in the last `window` days, against the same number of days before. */
export function symptomDays(entries: Partial<PMOSSymptomEntry>[], keys: SymptomKey[], today: string, window = 30): SymptomDays[] {
  const start = shiftDate(today, -(window - 1));
  const previous = shiftDate(today, -(2 * window - 1));
  const byDate = new Map<string, ReturnType<typeof scoresFromEntry>>();
  for (const entry of entries) if (entry.date) byDate.set(entry.date.slice(0, 10), scoresFromEntry(entry));
  const loggedBefore = [...byDate.keys()].some((d) => d >= previous && d < start);

  return keys.map((key) => {
    const cells = Array.from({ length: window }, (_, i) => {
      const date = shiftDate(start, i);
      return { date, score: byDate.get(date)?.[key] ?? null };
    });
    const severity: SymptomDays['severity'] = [0, 0, 0];
    for (const { score } of cells) if (score != null && score >= 1) severity[Math.min(3, score) - 1] += 1;
    const days = severity[0] + severity[1] + severity[2];
    let before = 0;
    for (const [date, scores] of byDate) if (date >= previous && date < start && (scores[key] ?? 0) >= 1) before += 1;
    return { key, cells, severity, days, delta: loggedBefore ? days - before : null };
  });
}
