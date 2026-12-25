import { describe, expect, it } from 'vitest';
import { computeHabitsProgress, resolveCareProgressRange } from './careProgress';
import { bestStreak, buildCareTimeline, careBuckets, careShares, habitShare, mondayOffset } from './careTimeline';
import type { Habit, HabitLog } from '@/types';
import type { JournalLog } from '@/lib/exercise/trainingStats';
import type { MealIntakeRecord } from '@/lib/nutrition/mealIntake';

const today = '2026-12-24';
const habit = (over: Partial<Habit>): Habit => ({ id: 'h', user_id: 'u', name: 'Hábito', type: 'custom', goal: 1, unit: 'vez', active: true, ...over });
const log = (habit_id: string, date: string, over: Partial<HabitLog> = {}): HabitLog => ({ id: `${habit_id}-${date}`, user_id: 'u', habit_id, date, value: 1, completed: true, ...over });
const workout = (date: string, durationMinutes: number, id = date): JournalLog => ({ id, date, exercise: 'Caminata', sets: null, weightKg: null, durationMinutes, feeling: 4, notes: null });
const intake = (over: Partial<MealIntakeRecord>): MealIntakeRecord => ({ id: 'm', created_at: '2026-12-21T12:00:00Z', thumbnail: null, result: null, raw: null, status: 'confirmed', ...over });

const base = { today, workouts: [], intakes: [], planned: [], habits: [], habitLogs: [], habitsProgress: null };

describe('buildCareTimeline', () => {
  it('accumulates minutes for both periods and leaves the other days at zero', () => {
    const range = resolveCareProgressRange('week', today); // Mon 21 to Thu 24, against Mon 14 to Thu 17
    const t = buildCareTimeline({ ...base, range, workouts: [workout('2026-12-21', 30), workout('2026-12-23', 20), workout('2026-12-15', 45)] });
    expect(t.minutes).toEqual([30, 30, 50, 50]);
    expect(t.prevMinutes).toEqual([0, 45, 45, 45]);
    expect(t.days.map((d) => d.sessions)).toEqual([1, 0, 1, 0]);
  });

  it('counts a planned meal once, whether ticked or logged, and keeps free and unconfirmed meals apart', () => {
    const range = resolveCareProgressRange('week', today);
    const t = buildCareTimeline({
      ...base,
      range,
      planned: [
        { id: 'a', plan_date: '2026-12-21', slot: 'breakfast', done: true },
        { id: 'b', plan_date: '2026-12-21', slot: 'lunch', done: false },
        { id: 'c', plan_date: '2026-12-22', slot: 'lunch', done: false },
        { id: 'future', plan_date: '2026-12-27', slot: 'dinner', done: false },
      ],
      intakes: [
        intake({ id: '1', consumed_date: '2026-12-21', plan_entry_id: 'b' }),
        intake({ id: '2', consumed_date: '2026-12-22' }),
        intake({ id: '3', consumed_date: '2026-12-22', status: 'preliminary' }),
      ],
    });
    expect(t.slots.breakfast).toEqual({ done: 1, planned: 1 });
    expect(t.slots.lunch).toEqual({ done: 1, planned: 2 });
    expect(t.slots.dinner).toEqual({ done: 0, planned: 0 });
    expect(t.days.map((d) => d.freeIntakes)).toEqual([0, 1, 0, 0]);
    expect(careShares(t.days).nutrition).toBeCloseTo(2 / 3);
  });

  it('does not owe weekly habits on days they were not done, nor rest days', () => {
    const range = resolveCareProgressRange('week', today);
    const habits = [habit({ id: 'w', tracking_mode: 'weekly', weekly_target: 2 }), habit({ id: 'd', tracking_mode: 'boolean' })];
    const habitLogs = [log('w', '2026-12-22'), log('d', '2026-12-21'), log('d', '2026-12-22', { status: 'rest', completed: false, value: 0 })];
    const habitsProgress = computeHabitsProgress(habits, habitLogs, {}, range, today);
    const t = buildCareTimeline({ ...base, range, habits, habitLogs, habitsProgress });
    expect(t.days.map((d) => [d.habitsDone, d.habitsDue])).toEqual([[1, 1], [1, 1], [0, 1], [0, 1]]);
    expect(habitShare(habitsProgress.items[1], '2026-12-21', '2026-12-27')).toBeCloseTo(1 / 3);
  });

  it('gives morning and evening their own status, and none when not planned', () => {
    const range = resolveCareProgressRange('week', today);
    const habits = [habit({ id: 'am', name: 'Rutina de mañana', tracking_mode: 'routine', linked_activity_type: 'skincare', linked_activity_id: 'morning' })];
    const t = buildCareTimeline({ ...base, range, habits, habitLogs: [log('am', '2026-12-21', { status: 'done' })] });
    expect(t.days.map((d) => d.morning)).toEqual(['done', 'unlogged', 'unlogged', 'pending']);
    expect(t.days.every((d) => d.evening === null)).toBe(true);
  });
});

describe('careBuckets', () => {
  it('uses days, runs of seven days and months, and covers the whole period', () => {
    const sizes = (['week', 'month', '3m', 'year'] as const).map((p) => careBuckets(resolveCareProgressRange(p, today), []));
    expect(sizes.map((b) => b.length)).toEqual([7, 31, 14, 12]);
    expect(sizes[2].at(-1)).toMatchObject({ start: '2026-12-31', end: '2026-12-31' });
    expect(sizes[3][1]).toMatchObject({ start: '2026-02-01', end: '2026-02-28' });
  });
});

describe('streaks and grid', () => {
  it('keeps a streak over rest days and breaks it on a day without log', () => {
    const range = resolveCareProgressRange('week', '2026-12-27');
    const logs = [log('h', '2026-12-21'), log('h', '2026-12-22', { status: 'rest', completed: false, value: 0 }), log('h', '2026-12-23'), log('h', '2026-12-25')];
    const { items } = computeHabitsProgress([habit({ tracking_mode: 'boolean' })], logs, {}, range, '2026-12-27');
    expect(bestStreak(items[0].calendar)).toBe(2);
  });

  it('starts weeks on Monday', () => {
    expect(mondayOffset('2026-12-01')).toBe(1);
    expect(mondayOffset('2026-02-01')).toBe(6);
  });
});
