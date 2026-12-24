// Dates and short labels shared by the "Cuidado personal" cards.
import { parseISODate } from '@/lib/planner/week';
import type { CareProgressPeriod, CareProgressRange } from '@/lib/summary/careProgress';
import type { CareArea } from '@/lib/summary/careTimeline';
import type { Tone } from '@/features/skincare/ui';

export const PERIODS: { id: CareProgressPeriod; es: string; en: string }[] = [
  { id: 'week', es: 'Semana', en: 'Week' },
  { id: 'month', es: 'Mes', en: 'Month' },
  { id: '3m', es: '3 meses', en: '3 months' },
  { id: 'year', es: 'Año', en: 'Year' },
];

/** From the outer ring inwards. Green and pink are kept apart: next to each other they blur for some color vision. */
export const AREAS: { id: CareArea; icon: string; tone: Tone; es: string; en: string }[] = [
  { id: 'skin', icon: 'spa', tone: 'verde', es: 'Piel', en: 'Skin care' },
  { id: 'movement', icon: 'fitness_center', tone: 'lila', es: 'Movimiento', en: 'Movement' },
  { id: 'nutrition', icon: 'restaurant', tone: 'rosa', es: 'Alimentación', en: 'Nutrition' },
  { id: 'habits', icon: 'check_circle', tone: 'agua', es: 'Hábitos', en: 'Habits' },
];

const intl = (isEn: boolean, options: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat(isEn ? 'en' : 'es', options);
export const cap = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);
export const shortDay = (iso: string, isEn: boolean) => intl(isEn, { day: 'numeric', month: 'short' }).format(parseISODate(iso)).replace('.', '');
export const weekday = (iso: string, isEn: boolean) => intl(isEn, { weekday: 'long' }).format(parseISODate(iso));
export const monthName = (iso: string, isEn: boolean) => intl(isEn, { month: 'long' }).format(parseISODate(iso));
export const monthShort = (iso: string, isEn: boolean) => intl(isEn, { month: 'short' }).format(parseISODate(iso)).replace('.', '');
export const WEEKDAY_INITIALS = { es: ['L', 'M', 'X', 'J', 'V', 'S', 'D'], en: ['M', 'T', 'W', 'T', 'F', 'S', 'S'] };

export function rangeText(start: string, end: string, isEn: boolean, withYear = false): string {
  const year = withYear ? (isEn ? `, ${start.slice(0, 4)}` : ` de ${start.slice(0, 4)}`) : '';
  if (start === end) return `${shortDay(start, isEn)}${year}`;
  return `${shortDay(start, isEn)} ${isEn ? 'to' : 'al'} ${shortDay(end, isEn)}${year}`;
}

/** Name of one piece of the ring: a day, a run of days or a month. */
export function bucketName(b: { start: string; end: string }, period: CareProgressPeriod, isEn: boolean): string {
  if (period === 'year') return cap(monthName(b.start, isEn));
  if (period === '3m') return cap(rangeText(b.start, b.end, isEn));
  return `${cap(weekday(b.start, isEn))} ${Number(b.start.slice(8))}`;
}

/** "Este mes" / "el mes anterior", or neutral words for a past period. */
export function periodWords(range: CareProgressRange, isEn: boolean): { now: string; before: string } {
  if (range.offset > 0) return isEn ? { now: 'This period', before: 'The one before' } : { now: 'Este periodo', before: 'El anterior' };
  const words = {
    week: isEn ? ['This week', 'Last week'] : ['Esta semana', 'La semana anterior'],
    month: isEn ? ['This month', 'Last month'] : ['Este mes', 'El mes anterior'],
    '3m': isEn ? ['These three months', 'The previous three'] : ['Estos tres meses', 'Los tres anteriores'],
    year: isEn ? ['This year', 'Last year'] : ['Este año', 'El año anterior'],
  }[range.period];
  return { now: words[0], before: words[1] };
}

export const num = (n: number, isEn: boolean, decimals = 1) =>
  n.toLocaleString(isEn ? 'en-US' : 'es-ES', { maximumFractionDigits: decimals, useGrouping: 'always' as unknown as boolean });
export const count = (n: number, one: string, many: string, isEn: boolean) => `${num(n, isEn)} ${n === 1 ? one : many}`;
