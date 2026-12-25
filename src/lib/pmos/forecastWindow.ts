import { addDays, daysBetween, toISODate } from '@/lib/cycle/cycleEngine';

export interface WindowDay { iso: string; state: 'past' | 'today' | 'ahead' }

/**
 * Days of the estimated range, one per dot. Today is always there: inside the range at its
 * place, or at the start or the end when it falls before or after it.
 */
export function forecastWindow(earliest: Date, latest: Date, today: Date): { days: WindowDay[]; position: 'before' | 'inside' | 'after'; daysUntil: number } {
  const now = toISODate(today);
  const length = Math.max(0, daysBetween(earliest, latest));
  const days = Array.from({ length: length + 1 }, (_, i): WindowDay => {
    const iso = toISODate(addDays(earliest, i));
    return { iso, state: iso === now ? 'today' : iso < now ? 'past' : 'ahead' };
  });
  if (days.some((d) => d.state === 'today')) return { days, position: 'inside', daysUntil: 0 };
  const mark: WindowDay = { iso: now, state: 'today' };
  return now < days[0].iso
    ? { days: [mark, ...days], position: 'before', daysUntil: daysBetween(today, earliest) }
    : { days: [...days, mark], position: 'after', daysUntil: 0 };
}
