import { addDays, MEAL_SLOTS, weekStartOf, parseISODate, type MealSlot } from '@/lib/planner/week';
import { resolveGoalForDate } from '@/lib/habits/habits';
import { groupHistory, type JournalLog } from '@/lib/exercise/trainingStats';
import { effectiveDate, isCountedAsIntake, type MealIntakeRecord } from '@/lib/nutrition/mealIntake';
import { resolveRoutineHabit } from '@/lib/skincare/skincare';
import type { Habit, HabitLog } from '@/types';
import {
  enumerateDates,
  routineStatusOn,
  type CareProgressRange,
  type HabitProgressItem,
  type HabitsProgressSummary,
  type PlannedMealRow,
  type RoutineDayStatus,
} from './careProgress';

/**
 * The same care records as `careProgress`, but day by day, so they can be drawn: the ring, the
 * accumulated minutes, the plates and the morning/evening calendar of "Mi progreso".
 */

export type CareArea = 'skin' | 'movement' | 'nutrition' | 'habits';

export interface CareTimelineDay {
  date: string;
  sessions: number;
  minutes: number;
  planned: number;
  plannedDone: number;
  freeIntakes: number;
  morning: RoutineDayStatus | null;
  evening: RoutineDayStatus | null;
  habitsDue: number;
  habitsDone: number;
}

export interface CareTimeline {
  /** One entry per elapsed day of the period. */
  days: CareTimelineDay[];
  /** Minutes accumulated day by day, in this period and in the one it is compared with. */
  minutes: number[];
  prevMinutes: number[];
  /** Planned meals per slot over the period. */
  slots: Record<MealSlot, { done: number; planned: number }>;
}

export interface CareBucket {
  start: string;
  end: string;
  /** Empty when the bucket has not started yet. */
  days: CareTimelineDay[];
}

export interface CareTimelineInput {
  range: CareProgressRange;
  today: string;
  workouts: JournalLog[];
  intakes: MealIntakeRecord[];
  planned: PlannedMealRow[];
  habits: Habit[];
  habitLogs: HabitLog[];
  habitsProgress: HabitsProgressSummary | null;
}

function minutesByDate(workouts: JournalLog[]) {
  return new Map(groupHistory(workouts).map((d) => [d.date, { minutes: Math.round(d.minutes), sessions: d.items.length }]));
}

function accumulate(dates: string[], byDate: ReturnType<typeof minutesByDate>): number[] {
  let total = 0;
  return dates.map((d) => (total += byDate.get(d)?.minutes ?? 0));
}

export function buildCareTimeline(input: CareTimelineInput): CareTimeline {
  const { range, today, workouts, intakes, planned, habits, habitLogs, habitsProgress } = input;
  const dates = enumerateDates(range.start, range.end);
  const days = new Map<string, CareTimelineDay>(dates.map((date) => [date, {
    date, sessions: 0, minutes: 0, planned: 0, plannedDone: 0, freeIntakes: 0, morning: null, evening: null, habitsDue: 0, habitsDone: 0,
  }]));

  const byDate = minutesByDate(workouts);
  for (const [date, w] of byDate) {
    const day = days.get(date);
    if (day) Object.assign(day, w);
  }

  // A planned meal counts as done when it was ticked in the plan or logged from it.
  const slots = Object.fromEntries(MEAL_SLOTS.map((s) => [s, { done: 0, planned: 0 }])) as CareTimeline['slots'];
  const plan = planned.filter((p) => days.has(p.plan_date.slice(0, 10)));
  const planIds = new Set(plan.map((p) => p.id));
  const loggedPlanIds = new Set<string>();
  for (const intake of intakes) {
    const day = days.get(effectiveDate(intake));
    if (!day || !isCountedAsIntake(intake)) continue;
    if (intake.plan_entry_id && planIds.has(intake.plan_entry_id)) loggedPlanIds.add(intake.plan_entry_id);
    else day.freeIntakes += 1;
  }
  for (const p of plan) {
    const day = days.get(p.plan_date.slice(0, 10))!;
    const done = Boolean(p.done) || loggedPlanIds.has(p.id);
    const slot = slots[p.slot as MealSlot] as { done: number; planned: number } | undefined;
    day.planned += 1;
    if (slot) slot.planned += 1;
    if (done) {
      day.plannedDone += 1;
      if (slot) slot.done += 1;
    }
  }

  const morning = resolveRoutineHabit(habits, 'morning').habit;
  const evening = resolveRoutineHabit(habits, 'evening').habit;
  for (const day of days.values()) {
    if (morning) day.morning = routineStatusOn(morning, day.date, habitLogs, today);
    if (evening) day.evening = routineStatusOn(evening, day.date, habitLogs, today);
  }

  for (const item of habitsProgress?.items ?? []) {
    for (const cell of item.calendar) {
      const day = days.get(cell.date);
      if (!day || cell.status === 'rest' || cell.status === 'future' || cell.status === 'not_created') continue;
      // A flexible weekly habit is never owed on a given day: it only adds when it was done.
      if (item.mode === 'weekly' && cell.status !== 'done') continue;
      day.habitsDue += 1;
      if (cell.status === 'done') day.habitsDone += 1;
    }
  }

  return {
    days: [...days.values()],
    minutes: accumulate(dates, byDate),
    prevMinutes: accumulate(enumerateDates(range.prevStart, range.prevEnd), byDate),
    slots,
  };
}

/** Start and end of each piece of the period: a day, a run of 7 days (3 months) or a month (year). */
export function bucketRanges(range: CareProgressRange): { start: string; end: string }[] {
  if (range.period === 'week' || range.period === 'month') {
    return enumerateDates(range.start, range.fullEnd).map((d) => ({ start: d, end: d }));
  }
  const out: { start: string; end: string }[] = [];
  let start = range.start;
  while (start <= range.fullEnd) {
    let end: string;
    if (range.period === '3m') end = addDays(start, 6);
    else {
      const [y, m] = start.split('-').map(Number);
      end = `${start.slice(0, 8)}${String(new Date(y, m, 0).getDate()).padStart(2, '0')}`;
    }
    if (end > range.fullEnd) end = range.fullEnd;
    out.push({ start, end });
    start = addDays(end, 1);
  }
  return out;
}

export function careBuckets(range: CareProgressRange, days: CareTimelineDay[]): CareBucket[] {
  return bucketRanges(range).map((b) => ({ ...b, days: days.filter((d) => d.date >= b.start && d.date <= b.end) }));
}

const sum = (days: CareTimelineDay[], pick: (d: CareTimelineDay) => number) => days.reduce((s, d) => s + pick(d), 0);
const ratio = (a: number, b: number) => (b > 0 ? Math.min(1, a / b) : 0);

export interface CareTotals {
  days: number;
  activeDays: number;
  minutes: number;
  planned: number;
  plannedDone: number;
  freeIntakes: number;
  routines: number;
  routinesDone: number;
  habitsDue: number;
  habitsDone: number;
}

export function careTotals(days: CareTimelineDay[]): CareTotals {
  return {
    days: days.length,
    activeDays: days.filter((d) => d.sessions > 0).length,
    minutes: sum(days, (d) => d.minutes),
    planned: sum(days, (d) => d.planned),
    plannedDone: sum(days, (d) => d.plannedDone),
    freeIntakes: sum(days, (d) => d.freeIntakes),
    routines: sum(days, (d) => (d.morning ? 1 : 0) + (d.evening ? 1 : 0)),
    routinesDone: sum(days, (d) => (d.morning === 'done' ? 1 : 0) + (d.evening === 'done' ? 1 : 0)),
    habitsDue: sum(days, (d) => d.habitsDue),
    habitsDone: sum(days, (d) => d.habitsDone),
  };
}

/** How much of each care was done in some days, 0 to 1. Without a meal plan, a day with a logged meal counts. */
export function careShares(days: CareTimelineDay[]): Record<CareArea, number> {
  const t = careTotals(days);
  return {
    skin: ratio(t.routinesDone, t.routines),
    movement: ratio(t.activeDays, t.days),
    nutrition: t.planned > 0 ? ratio(t.plannedDone, t.planned) : ratio(days.filter((d) => d.freeIntakes > 0).length, t.days),
    habits: ratio(t.habitsDone, t.habitsDue),
  };
}

/** Longest run of days done in a row. Rest days and days before the habit existed do not break it. */
export function bestStreak(calendar: HabitProgressItem['calendar']): number {
  let best = 0;
  let run = 0;
  for (const { status } of calendar) {
    if (status === 'done') best = Math.max(best, ++run);
    else if (status !== 'rest' && status !== 'pending' && status !== 'future' && status !== 'not_created') run = 0;
  }
  return best;
}

/** Share done (0 to 1) of a habit in a stretch of days; null when it was not planned there. */
export function habitShare(item: HabitProgressItem, start: string, end: string): number | null {
  const cells = item.calendar.filter((c) => c.date >= start && c.date <= end && c.status !== 'future' && c.status !== 'not_created');
  const done = cells.filter((c) => c.status === 'done').length;
  if (item.mode === 'weekly') {
    if (cells.length === 0) return null;
    return ratio(done, (weeklyTargetOf(item, end) * cells.length) / 7);
  }
  const due = cells.filter((c) => c.status !== 'rest').length;
  return due > 0 ? ratio(done, due) : null;
}

/** Days per week asked by a flexible weekly habit. */
export function weeklyTargetOf(item: HabitProgressItem, date: string): number {
  return Math.max(1, resolveGoalForDate(item.habit, date).weeklyTarget ?? item.habit.days_of_week?.length ?? 3);
}

/** Average level per bucket of a scale habit; null without values. */
export function scaleByBucket(item: HabitProgressItem, buckets: { start: string; end: string }[]): (number | null)[] {
  return buckets.map((b) => {
    const values = item.calendar.filter((c) => c.date >= b.start && c.date <= b.end && c.status === 'done' && c.value > 0).map((c) => c.value);
    return values.length ? values.reduce((s, v) => s + v, 0) / values.length : null;
  });
}

/** Blank cells before a date in a Monday-first week grid. */
export function mondayOffset(date: string): number {
  return enumerateDates(weekStartOf(parseISODate(date)), date).length - 1;
}
