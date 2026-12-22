import { describe, expect, it } from 'vitest';
import { DEFAULT_CARE_PREFS } from '@/lib/carePrefs';
import type { Habit, HabitLog } from '@/types';
import {
  applyHabitOccurrenceOverride,
  buildTodayAgenda,
  buildWeekHabitOccurrences,
  groupAgendaBySlot,
} from './todayAgenda';

const TODAY = '2026-12-21'; // Monday

const baseHabit = (overrides: Partial<Habit>): Habit => ({
  id: 'h-1',
  user_id: 'u-1',
  name: 'Leer',
  type: 'custom',
  goal: 1,
  unit: 'vez',
  active: true,
  ...overrides,
});

describe('todayAgenda', () => {
  it('merges a linked workout habit with the planned workout into one row', () => {
    const items = buildTodayAgenda({
      date: TODAY,
      lang: 'es',
      meals: [],
      workout: {
        id: 'w-1',
        date: TODAY,
        kind: 'gym',
        videoId: null,
        title: 'Fuerza tren superior',
        durationMinutes: 35,
        done: false,
      },
      habits: [
        baseHabit({
          id: 'h-walk',
          name: 'Entrenar',
          linked_activity_type: 'workout',
          linked_activity_id: 'gym',
        }),
      ],
      habitLogs: [],
      medications: [],
      checkinLogged: false,
      carePrefs: DEFAULT_CARE_PREFS,
    });

    const workoutRows = items.filter((i) => i.source === 'workout' || i.habit?.id === 'h-walk');
    expect(workoutRows).toHaveLength(1);
    expect(workoutRows[0].linkedHabitId).toBe('h-walk');
  });

  it('avoids duplicating water and mindfulness when TodayNumbers already shows them', () => {
    const items = buildTodayAgenda({
      date: TODAY,
      lang: 'es',
      meals: [],
      workout: null,
      habits: [
        baseHabit({ id: 'h-w', name: 'Water Intake', type: 'water', goal: 8, unit: 'glasses' }),
        baseHabit({ id: 'h-m', name: 'Mindfulness', type: 'mindfulness', goal: 10, unit: 'minutes' }),
        baseHabit({ id: 'h-s', name: 'Protector solar', type: 'custom', goal: 1, unit: 'vez', time_of_day: 'morning' }),
      ],
      habitLogs: [],
      medications: [],
      checkinLogged: false,
      carePrefs: DEFAULT_CARE_PREFS,
      hideTodayNumbersDuplicates: true,
    });

    expect(items.some((i) => i.refId === 'h-w')).toBe(false);
    expect(items.some((i) => i.refId === 'h-m')).toBe(false);
    expect(items.some((i) => i.refId === 'h-s')).toBe(true);
  });

  it('reduces items in difficultDay mode and respects disabled modules', () => {
    const difficultItems = buildTodayAgenda({
      date: TODAY,
      lang: 'es',
      meals: [{ id: 'm-1', date: TODAY, slot: 'lunch', title: 'Sopa', ingredients: [], done: false }],
      workout: { id: 'w-1', date: TODAY, kind: 'video', videoId: 'v-1', title: 'Cardio', durationMinutes: 20, done: false },
      habits: [baseHabit({ id: 'h-1', name: 'Estirar' })],
      habitLogs: [],
      medications: [{ medId: 'med-1', name: 'Vitamina D', time: '09:00', taken: false }],
      checkinLogged: false,
      carePrefs: DEFAULT_CARE_PREFS,
      difficultDay: true,
    });

    expect(difficultItems.map((i) => i.source)).toEqual(['medication', 'checkin']);

    const disabledNutrition = buildTodayAgenda({
      date: TODAY,
      lang: 'es',
      meals: [{ id: 'm-1', date: TODAY, slot: 'lunch', title: 'Sopa', ingredients: [], done: false }],
      workout: null,
      habits: [],
      habitLogs: [],
      medications: [],
      checkinLogged: true,
      carePrefs: { ...DEFAULT_CARE_PREFS, nutritionEnabled: false },
    });

    expect(disabledNutrition.some((i) => i.source === 'meal')).toBe(false);
  });

  it('prioritizes current slot, separates completed, and computes nextItem', () => {
    const items = buildTodayAgenda({
      date: TODAY,
      lang: 'es',
      meals: [
        { id: 'm-b', date: TODAY, slot: 'breakfast', title: 'Avena', ingredients: [], done: true },
        { id: 'm-l', date: TODAY, slot: 'lunch', title: 'Ensalada', ingredients: [], done: false },
      ],
      workout: null,
      habits: [baseHabit({ id: 'h-n', name: 'Skincare PM', time_of_day: 'evening' })],
      habitLogs: [],
      medications: [],
      checkinLogged: true,
      carePrefs: DEFAULT_CARE_PREFS,
    });

    const grouped = groupAgendaBySlot(items, 'afternoon');
    expect(grouped.groups[0].slot).toBe('afternoon');
    expect(grouped.nextItem?.refId).toBe('m-l');
    expect(grouped.completedCount).toBe(2);
    expect(grouped.totalCount).toBe(4);
  });

  it('moves a single week habit occurrence without mutating recurrence', () => {
    const week = ['2026-12-21', '2026-12-22', '2026-12-23'];
    const habit = baseHabit({ id: 'h-yoga', name: 'Estirar', days_of_week: [1, 3] }); // Mon, Wed
    const overrides = applyHabitOccurrenceOverride([], {
      habitId: 'h-yoga',
      fromDate: '2026-12-21',
      toDate: '2026-12-22',
    });
    const logs: HabitLog[] = [
      { id: 'l-1', user_id: 'u-1', habit_id: 'h-yoga', date: '2026-12-22', value: 1, completed: true },
    ];

    const byDay = buildWeekHabitOccurrences([habit], week, logs, overrides, '2026-12-21');
    expect(byDay['2026-12-21']).toHaveLength(0);
    expect(byDay['2026-12-22']).toHaveLength(1);
    expect(byDay['2026-12-22'][0].moved).toBe(true);
    expect(byDay['2026-12-22'][0].done).toBe(true);
    expect(byDay['2026-12-23']).toHaveLength(1);
    expect(byDay['2026-12-23'][0].moved).toBe(false);
  });
});
