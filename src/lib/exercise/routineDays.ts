import type { Routine } from '@/types/exercises';

/** Days (0 = Monday) a routine is planned on; falls back to the legacy single `weekday`. */
export const routineDays = (r: Pick<Routine, 'weekday' | 'weekdays'>): number[] =>
  r.weekdays?.length ? [...r.weekdays].sort((a, b) => a - b) : r.weekday != null ? [r.weekday] : [];

/** Columns to write: `weekday` keeps the earliest day for readers that only know one. */
export const daysPatch = (days: number[]) => {
  const sorted = [...new Set(days)].sort((a, b) => a - b);
  return { weekday: sorted[0] ?? null, weekdays: sorted };
};
