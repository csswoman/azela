'use client';

import { useEffect } from 'react';
import type { useHabits } from '@/hooks/useHabits';
import {
  completeAllRoutineStepsSnapshot,
  evaluateRoutineSteps,
  resolveRoutineHabit,
  routineSteps,
  summarizeRoutineLog,
  todayRoutineSnapshot,
  toggleRoutineStepSnapshot,
  type RoutineTime,
  type SkinProduct,
} from '@/lib/skincare/skincare';
import type { HabitStepDetail } from '@/types';
import type { Lang, Notify } from './ui';
import type { QuickHabitLog } from './useQuickHabitLog';

export type RoutineState = 'none' | 'partial' | 'done';

export const routineLink = (time: RoutineTime) => ({
  linked_activity_type: 'skincare' as const,
  linked_activity_id: time,
  linked_activity_rule: 'routine_done' as const,
  tracking_mode: 'routine' as const,
  time_of_day: time,
});

/** One routine (morning or evening): its habit, today's steps and how to mark them. */
export function useRoutineLog({ time, lang, habits, quick, products, notify }: {
  time: RoutineTime; lang: Lang; habits: ReturnType<typeof useHabits>; quick: QuickHabitLog; products: SkinProduct[]; notify: Notify;
}) {
  const es = lang === 'es';
  const today = habits.today;
  const resolution = resolveRoutineHabit(habits.habits, time);
  const { habit, needsLinkMigration } = resolution;

  // Auto-persist unambiguous legacy name matches once so renaming or switching language never breaks the link.
  useEffect(() => {
    if (!needsLinkMigration || !habit) return;
    void habits.updateHabit(habit.id, routineLink(time)).catch(() => undefined);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [needsLinkMigration, habit?.id, time]);

  const logOn = (date: string) => (habit ? quick.logs.find((l) => l.habit_id === habit.id && l.date === date) : undefined);
  const todayLog = logOn(today);
  const steps = routineSteps(products, time, today);
  const summary = summarizeRoutineLog(todayLog);
  const snapshot = todayRoutineSnapshot(steps, todayLog?.step_details);
  const outcome = evaluateRoutineSteps(snapshot);
  /** Marked as done as a whole, without saying which products were used. */
  const legacy = summary.mode === 'legacy';
  const doneIds = new Set(snapshot.filter((s) => s.done).map((s) => s.id));

  const stateOn = (date: string): RoutineState => {
    if (date === today && !legacy) return outcome.completed ? 'done' : outcome.doneCount > 0 ? 'partial' : 'none';
    const log = logOn(date);
    return log?.completed ? 'done' : log?.status === 'partial' ? 'partial' : 'none';
  };

  const write = (completed: boolean, status: 'done' | 'partial' | 'pending', stepDetails: HabitStepDetail[] | null, text: string) => {
    if (!habit) return;
    const id = habit.id;
    const wasDone = Boolean(todayLog?.completed);
    const before = {
      value: todayLog?.value ?? 0,
      status: todayLog?.status ?? (wasDone ? 'done' as const : 'pending' as const),
      steps: todayLog?.step_details ?? null,
    };
    void quick.log(id, today, completed ? 1 : 0, completed, { status, stepDetails, source: 'manual' });
    notify(text, () => quick.log(id, today, before.value, wasDone, { status: before.status, stepDetails: before.steps, source: 'manual' }));
  };

  const doneText = time === 'morning'
    ? (es ? 'Rutina de mañana completada' : 'Morning routine completed')
    : (es ? 'Rutina de noche completada' : 'Evening routine completed');

  const toggleStep = (stepId: string) => {
    const next = toggleRoutineStepSnapshot(snapshot, stepId);
    const step = next.steps.find((s) => s.id === stepId);
    if (!step) return;
    write(next.completed, next.status === 'partial' ? 'partial' : next.completed ? 'done' : 'pending', next.steps, next.completed
      ? doneText
      : step.done ? `${step.label}: ${es ? 'hecho' : 'done'}` : `${step.label}: ${es ? 'pendiente' : 'pending'}`);
  };
  /** Completes the whole routine, or clears it when it is already done. */
  const toggleAll = () => {
    if (stateOn(today) === 'done') write(false, 'pending', null, es ? 'Rutina sin marcar' : 'Routine unmarked');
    else write(true, 'done', snapshot.length > 0 ? completeAllRoutineStepsSnapshot(snapshot).steps : null, doneText);
  };

  return { time, habit, candidates: resolution.ambiguousCandidates, steps, doneIds, legacy, today, state: stateOn(today), stateOn, toggleStep, toggleAll };
}

export type RoutineLog = ReturnType<typeof useRoutineLog>;
