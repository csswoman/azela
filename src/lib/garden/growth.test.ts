import { describe, expect, it } from 'vitest';
import { emptyDailyLog } from '@/lib/health/dailyMeasurements';
import { daysByPlant, growth, indices, parseArchive, shiftMonth, type Activity } from './growth';

const date = '2026-12-21';
const base: Activity = {
  diary: [],
  habits: [],
  types: {},
  workouts: [],
  care: [],
  tracking: [],
  reflections: [],
};
describe('botanical garden', () => {
  it('merges same-day sources, ignores empty logs and respects local boundaries', () => {
    const days = daysByPlant(
      {
        ...base,
        diary: [
          { ...emptyDailyLog('u', date), health_sleep_only: true, sleep_hours: 7 },
          emptyDailyLog('u', '2026-12-20'),
        ],
        types: { s: 'sleep', w: 'water' },
        habits: [
          { date, habit_id: 's', value: 7, completed: true },
          { date, habit_id: 'w', value: 0, completed: false },
        ],
        workouts: [date, date, '2026-12-22', '2026-11-30'],
      },
      '2026-12-01',
      date,
    );
    expect(days.map((s) => s.size)).toEqual([0, 1, 1, 0, 0, 0, 0, 0]);
  });
  it('rewards participation once regardless of amount, mood or completion', () => {
    const days = daysByPlant(
      {
        ...base,
        diary: [{ ...emptyDailyLog('u', date), mood: 'sad' }],
        types: { w: 'water' },
        habits: [{ date, habit_id: 'w', value: 1, completed: false }],
        care: [date],
        tracking: [date, date],
        reflections: [date],
      },
      date,
      date,
    );
    expect(days.map((s) => s.size)).toEqual([1, 0, 0, 1, 1, 1, 1, 1]);
  });
  it('preserves growth over breaks, counts each month once and excludes future growth', () => {
    const counts = indices.map((i) => i);
    const dec = growth({}, '2026-12', counts);
    expect(dec.stages).toEqual([0, 1, 1, 2, 2, 2, 2, 3]);
    expect(growth(dec.next, '2026-12', counts).unlocked).toBe(dec.unlocked);
    expect(
      growth(
        dec.next,
        '2027-02',
        counts.map(() => 0),
      ).stages,
    ).toEqual(dec.stages);
    expect(
      growth(
        dec.next,
        '2026-11',
        counts.map(() => 0),
      ).unlocked,
    ).toBe(0);
  });
  it('handles year boundaries and discards malformed data', () => {
    expect(shiftMonth('2026-12', 1)).toBe('2027-01');
    expect(shiftMonth('2027-01', -1)).toBe('2026-12');
    expect(parseArchive({ '2026-10': [1], '2026-11': Array(8).fill(-1) })).toEqual({});
  });
});
