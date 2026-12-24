import { describe, expect, it } from 'vitest';
import {
  computeHabitsProgress,
  computeMovementProgress,
  computeNutritionProgress,
  computeSkincareProgress,
  resolveCareProgressRange,
} from './careProgress';
import type { Habit, HabitLog } from '@/types';
import type { JournalLog } from '@/lib/exercise/trainingStats';
import type { MealIntakeRecord } from '@/lib/nutrition/mealIntake';

const makeHabit = (overrides: Partial<Habit>): Habit => ({
  id: overrides.id ?? 'h1',
  user_id: 'u1',
  name: overrides.name ?? 'Hábito',
  type: overrides.type ?? 'custom',
  goal: overrides.goal ?? 1,
  unit: overrides.unit ?? 'vez',
  active: overrides.active ?? true,
  ...overrides,
});

const makeLog = (habitId: string, date: string, overrides: Partial<HabitLog> = {}): HabitLog => ({
  id: `${habitId}-${date}`,
  user_id: 'u1',
  habit_id: habitId,
  date,
  value: 1,
  completed: true,
  ...overrides,
});

describe('resolveCareProgressRange', () => {
  it('compares elapsed days only when the current week is open', () => {
    // 2026-12-23 is Wednesday (Mon=21, Tue=22, Wed=23 -> 3 elapsed days)
    const r = resolveCareProgressRange('week', '2026-12-23', 0);
    expect(r.start).toBe('2026-12-21');
    expect(r.end).toBe('2026-12-23');
    expect(r.isOpen).toBe(true);
    expect(r.elapsedDays).toBe(3);
    expect(r.prevStart).toBe('2026-12-14');
    expect(r.prevEnd).toBe('2026-12-16');
  });

  it('clamps month-end comparison when previous month is shorter (March 31 vs Feb)', () => {
    const r = resolveCareProgressRange('month', '2026-03-31', 0);
    expect(r.start).toBe('2026-03-01');
    expect(r.end).toBe('2026-03-31');
    expect(r.prevStart).toBe('2026-02-01');
    expect(r.prevEnd).toBe('2026-02-28');
  });

  it('handles leap year Feb 29 safely when comparing to previous non-leap year', () => {
    const r = resolveCareProgressRange('year', '2024-02-29', 0);
    expect(r.start).toBe('2024-01-01');
    expect(r.end).toBe('2024-02-29');
    expect(r.elapsedDays).toBe(60);
    expect(r.prevStart).toBe('2023-01-01');
    expect(r.prevEnd).toBe('2023-03-01');
  });

  it('supports closed 3m range without open flag', () => {
    const r = resolveCareProgressRange('3m', '2026-12-21', 1);
    expect(r.isOpen).toBe(false);
    expect(r.start).toBe('2026-07-01');
    expect(r.end).toBe('2026-09-30');
    expect(r.prevStart).toBe('2026-04-01');
    expect(r.prevEnd).toBe('2026-06-30');
  });
});

describe('computeMovementProgress', () => {
  it('separates grouped sessions from active days and preserves null distance when absent', () => {
    const range = resolveCareProgressRange('week', '2026-12-27', 0);
    const logs: JournalLog[] = [
      {
        id: '1',
        date: '2026-12-21',
        exercise: 'Sentadilla',
        sets: 3,
        weightKg: 40,
        durationMinutes: 20,
        feeling: 4,
        notes: null,
        sessionId: 's1',
      },
      {
        id: '2',
        date: '2026-12-21',
        exercise: 'Prensa',
        sets: 3,
        weightKg: 60,
        durationMinutes: 15,
        feeling: 4,
        notes: null,
        sessionId: 's1',
      },
      {
        id: '3',
        date: '2026-12-21',
        exercise: 'Caminata',
        sets: null,
        weightKg: null,
        durationMinutes: 25,
        feeling: 5,
        notes: null,
        sessionId: 's2',
      },
    ];
    const summary = computeMovementProgress(logs, range, false);
    expect(summary.sessions).toBe(2);
    expect(summary.activeDays).toBe(1);
    expect(summary.minutes).toBe(60);
    expect(summary.knownDistanceKm).toBeNull();
  });
});

describe('computeNutritionProgress', () => {
  it('counts planned meals completed separately from free intakes and excludes preliminary analyses', () => {
    const range = resolveCareProgressRange('week', '2026-12-27', 0);
    const planned = [
      { id: 'p1', plan_date: '2026-12-21', done: false },
      { id: 'p2', plan_date: '2026-12-22', done: false },
    ];
    const intakes: MealIntakeRecord[] = [
      {
        id: 'm1',
        created_at: '2026-12-21T12:00:00Z',
        thumbnail: null,
        result: null,
        raw: null,
        status: 'confirmed',
        consumed_date: '2026-12-21',
        plan_entry_id: 'p1',
      },
      {
        id: 'm2',
        created_at: '2026-12-22T18:00:00Z',
        thumbnail: null,
        result: null,
        raw: null,
        status: 'confirmed',
        consumed_date: '2026-12-22',
        plan_entry_id: null,
      },
      {
        id: 'm3',
        created_at: '2026-12-23T12:00:00Z',
        thumbnail: null,
        result: null,
        raw: null,
        status: 'preliminary',
        consumed_date: '2026-12-23',
      },
    ];
    const cooks = [{ id: 'c1', occurred_at: '2026-12-21T11:00:00Z', operation_id: 'op-1' }];
    const summary = computeNutritionProgress(intakes, planned, cooks, range, false);
    expect(summary.plannedTotal).toBe(2);
    expect(summary.plannedDone).toBe(1);
    expect(summary.freeIntakes).toBe(1);
    expect(summary.ownIngredientPreps).toBe(1);
    expect(summary.preliminaryCount).toBe(1);
    expect(summary.emptyReason).toBeNull();
  });

  it('reports no_planned when there are no planned meals in the period', () => {
    const range = resolveCareProgressRange('week', '2026-12-27', 0);
    const summary = computeNutritionProgress([], [], [], range, false);
    expect(summary.emptyReason).toBe('no_planned');
    expect(summary.qualitative).toBe('Sin actividades previstas');
  });
});

describe('computeSkincareProgress', () => {
  it('separates partial routines from completed routines per slot', () => {
    const range = resolveCareProgressRange('week', '2026-12-22', 0);
    const morningHabit = makeHabit({
      id: 'skin-am',
      name: 'Rutina de piel de mañana',
      tracking_mode: 'routine',
      linked_activity_type: 'skincare',
      linked_activity_id: 'morning',
      effective_from: '2026-12-21',
    });
    const logs: HabitLog[] = [
      makeLog('skin-am', '2026-12-21', {
        completed: true,
        status: 'done',
        step_details: [{ id: 'p1', label: 'Limpiador', done: true }],
      }),
      makeLog('skin-am', '2026-12-22', {
        completed: false,
        status: 'partial',
        step_details: [
          { id: 'p1', label: 'Limpiador', done: true },
          { id: 'p2', label: 'Protector', done: false },
        ],
      }),
    ];
    const summary = computeSkincareProgress([morningHabit], logs, range, '2026-12-22', false);
    expect(summary.scheduled).toBe(2);
    expect(summary.completed).toBe(1);
    expect(summary.partial).toBe(1);
  });
});

describe('computeHabitsProgress', () => {
  it('excludes rest days, respects effective_from mid-week, and evaluates goal_history per date', () => {
    const range = resolveCareProgressRange('week', '2026-12-27', 0);
    const habit = makeHabit({
      id: 'water',
      name: 'Agua',
      type: 'water',
      tracking_mode: 'quantity',
      goal: 8,
      effective_from: '2026-12-23', // Created Wednesday mid-week
      goal_history: [
        { effective_from: '2026-12-23', goal: 4 },
        { effective_from: '2026-12-25', goal: 8 },
      ],
    });
    const logs: HabitLog[] = [
      makeLog('water', '2026-12-23', { value: 4, completed: false }), // meets old goal 4 -> done
      makeLog('water', '2026-12-24', { value: 0, completed: false, status: 'rest' }), // rest -> excluded
      makeLog('water', '2026-12-25', { value: 4, completed: false }), // below new goal 8 -> partial
      makeLog('water', '2026-12-26', { value: 0, completed: false, status: 'skipped' }), // skipped -> separate
      // 2026-12-27 unlogged
    ];

    const summary = computeHabitsProgress([habit], logs, {}, range, '2026-12-28', false);
    const item = summary.items[0];
    expect(item.scheduled).toBe(4); // Wed, Fri, Sat, Sun (Mon-Tue before effective_from, Thu is rest)
    expect(item.done).toBe(1);
    expect(item.partial).toBe(1);
    expect(item.skipped).toBe(1);
    expect(item.unlogged).toBe(1);
    expect(item.rest).toBe(1);
  });

  it('evaluates weekly flexible habits per week instead of creating 7 daily pendings', () => {
    const range = resolveCareProgressRange('week', '2026-12-27', 0);
    const habit = makeHabit({
      id: 'stretch',
      name: 'Estirar',
      tracking_mode: 'weekly',
      weekly_target: 3,
      goal: 1,
    });
    const logs: HabitLog[] = [
      makeLog('stretch', '2026-12-21'),
      makeLog('stretch', '2026-12-23'),
      makeLog('stretch', '2026-12-25'),
    ];
    const summary = computeHabitsProgress([habit], logs, {}, range, '2026-12-27', false);
    const item = summary.items[0];
    expect(item.weeklyPlanned).toBe(1);
    expect(item.weeklyMet).toBe(1);
    expect(item.unlogged).toBe(0);
  });
  it('shows each built-in habit once when the account has repeated rows', () => {
    const range = resolveCareProgressRange('week', '2026-12-27', 0);
    const habits = [
      makeHabit({ id: 'w1', name: 'Water Intake', type: 'water', tracking_mode: 'quantity' }),
      makeHabit({ id: 'w2', name: 'Water Intake', type: 'water', tracking_mode: 'quantity' }),
      makeHabit({ id: 'c1', name: 'Leer' }),
      makeHabit({ id: 'c2', name: 'Caminar' }),
    ];
    const summary = computeHabitsProgress(habits, [], {}, range, '2026-12-27', false);
    expect(summary.items.map((i) => i.habit.id)).toEqual(['w1', 'c1', 'c2']);
    expect(summary.totalScheduled).toBe(21);
  });
});
