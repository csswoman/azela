/** Week helpers. Dates are 'YYYY-MM-DD' strings in the user's local time (never via new Date('YYYY-MM-DD'), which is UTC). */
import { addDays as addDateDays, parseLocalDate, toISODate } from '@/lib/cycle/cycleEngine';

export { toISODate, parseLocalDate as parseISODate };

export const addDays = (value: string, days: number): string =>
  toISODate(addDateDays(parseLocalDate(value), days));

/** Monday of the week containing `date`. */
export const weekStartOf = (date: Date = new Date()): string => {
  const d = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  const offset = (d.getDay() + 6) % 7; // Monday = 0
  d.setDate(d.getDate() - offset);
  return toISODate(d);
};

export const weekDays = (weekStart: string): string[] =>
  Array.from({ length: 7 }, (_, i) => addDays(weekStart, i));

export const MEAL_SLOTS = ['breakfast', 'lunch', 'snack', 'dinner'] as const;
export type MealSlot = (typeof MEAL_SLOTS)[number];
