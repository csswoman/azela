import { describe, expect, it } from 'vitest';
import type { Habit, HabitLog } from '@/types';
import {
  appendGoalHistory,
  clampHabitValue,
  deriveHabitValueForDate,
  evaluateHabitOnDate,
  evaluateWeeklyHabitProgress,
  isHabitScheduledOn,
  resolveGoalForDate,
} from './habits';

function makeHabit(overrides: Partial<Habit> = {}): Habit {
  return {
    id: 'h-1',
    user_id: 'u-1',
    name: 'Caminar 20 minutos',
    type: 'custom',
    goal: 20,
    unit: 'min',
    active: true,
    tracking_mode: 'quantity',
    ...overrides,
  };
}

describe('habits domain rules (block 07)', () => {
  it('completes a 20 min walk habit from two 10 min walks and turns partial when one is deleted', () => {
    const habit = makeHabit({
      linked_activity_type: 'workout',
      linked_activity_id: 'walk',
      linked_activity_rule: 'sum_duration',
    });

    const twoWalks = evaluateHabitOnDate(
      habit,
      '2026-12-21',
      [],
      {
        workouts: [
          { date: '2026-12-21', refId: 'walk', durationMinutes: 10 },
          { date: '2026-12-21', refId: 'walk', durationMinutes: 10 },
        ],
      },
      '2026-12-21',
    );
    expect(twoWalks.value).toBe(20);
    expect(twoWalks.status).toBe('done');
    expect(twoWalks.completed).toBe(true);
    expect(twoWalks.source).toBe('derived');

    const oneWalk = evaluateHabitOnDate(
      habit,
      '2026-12-21',
      [],
      {
        workouts: [{ date: '2026-12-21', refId: 'walk', durationMinutes: 10 }],
      },
      '2026-12-21',
    );
    expect(oneWalk.value).toBe(10);
    expect(oneWalk.status).toBe('partial');
    expect(oneWalk.completed).toBe(false);
  });

  it('preserves stable activity links even after renaming the habit', () => {
    const renamed = makeHabit({
      name: 'Paseo de tarde (nuevo nombre)',
      linked_activity_type: 'workout',
      linked_activity_id: 'walk',
      linked_activity_rule: 'sum_duration',
    });
    const derived = deriveHabitValueForDate(renamed, '2026-12-21', {
      workouts: [
        { date: '2026-12-21', refId: 'walk', durationMinutes: 15 },
        { date: '2026-12-21', refId: 'bike', durationMinutes: 40 },
      ],
    });
    expect(derived).toBe(15);
  });

  it('never counts absence of a log as success for avoid habits', () => {
    const habit = makeHabit({ tracking_mode: 'avoid', goal: 1, unit: 'días' });

    const todayUnlogged = evaluateHabitOnDate(habit, '2026-12-21', [], {}, '2026-12-21');
    expect(todayUnlogged.completed).toBe(false);
    expect(todayUnlogged.status).toBe('pending');

    const pastUnlogged = evaluateHabitOnDate(habit, '2026-12-20', [], {}, '2026-12-21');
    expect(pastUnlogged.completed).toBe(false);
    expect(pastUnlogged.status).toBe('unlogged');

    const confirmed: HabitLog[] = [
      { id: 'l1', user_id: 'u-1', habit_id: 'h-1', date: '2026-12-21', value: 1, completed: true },
    ];
    expect(evaluateHabitOnDate(habit, '2026-12-21', confirmed, {}, '2026-12-21').status).toBe('done');
  });

  it('counts weekly frequency by distinct days and marks remaining days as rest once target is met', () => {
    const habit = makeHabit({ tracking_mode: 'weekly', goal: 1, weekly_target: 3 });
    // Monday 2026-12-21 .. Sunday 2026-12-27
    const logs: HabitLog[] = [
      { id: 'l1', user_id: 'u-1', habit_id: 'h-1', date: '2026-12-21', value: 1, completed: true },
      { id: 'l2', user_id: 'u-1', habit_id: 'h-1', date: '2026-12-22', value: 1, completed: true },
      { id: 'l3', user_id: 'u-1', habit_id: 'h-1', date: '2026-12-23', value: 1, completed: true },
    ];

    const weekly = evaluateWeeklyHabitProgress(habit, '2026-12-24', logs);
    expect(weekly.doneDays).toBe(3);
    expect(weekly.targetDays).toBe(3);
    expect(weekly.targetMet).toBe(true);

    const thursday = evaluateHabitOnDate(habit, '2026-12-24', logs, {}, '2026-12-24');
    expect(thursday.status).toBe('rest');
  });

  it('evaluates scale habits without requiring the max value', () => {
    const habit = makeHabit({ tracking_mode: 'scale', goal: 5, unit: 'nivel' });
    const logs: HabitLog[] = [
      { id: 'l1', user_id: 'u-1', habit_id: 'h-1', date: '2026-12-21', value: 2, completed: true },
    ];
    const ev = evaluateHabitOnDate(habit, '2026-12-21', logs, {}, '2026-12-21');
    expect(ev.status).toBe('done');
    expect(ev.value).toBe(2);
  });

  it('keeps historical goals intact when updating goal with an effective date', () => {
    const history = appendGoalHistory(
      [{ goal: 10, effective_from: '2026-12-01' }],
      { goal: 20, effective_from: '2026-12-15' },
    );
    const habit = makeHabit({ goal: 20, effective_from: '2026-12-15', goal_history: history });

    expect(resolveGoalForDate(habit, '2026-12-10').goal).toBe(10);
    expect(resolveGoalForDate(habit, '2026-12-15').goal).toBe(20);
  });

  it('distinguishes paused, archived, skipped, rest, and clamps negative values', () => {
    const paused = makeHabit({ paused_until: '2026-12-25' });
    expect(isHabitScheduledOn(paused, '2026-12-21')).toBe(false);
    expect(evaluateHabitOnDate(paused, '2026-12-21', [], {}, '2026-12-21').status).toBe('rest');

    const archived = makeHabit({ active: false, archived_at: '2026-12-20T10:00:00Z' });
    expect(isHabitScheduledOn(archived, '2026-12-21')).toBe(false);

    const skippedLog: HabitLog[] = [
      { id: 'l1', user_id: 'u-1', habit_id: 'h-1', date: '2026-12-21', value: 0, completed: false, status: 'skipped' },
    ];
    expect(evaluateHabitOnDate(makeHabit(), '2026-12-21', skippedLog, {}, '2026-12-21').status).toBe('skipped');
    expect(clampHabitValue(-5)).toBe(0);
  });
});
