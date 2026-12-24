'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { LogHabitOptions, useHabits } from '@/hooks/useHabits';
import type { HabitLog } from '@/types';

/**
 * Habit logs that change on tap. Saving waits for the network, so without this the shelf would answer
 * late and two quick taps would overwrite each other. Saves run one after another.
 */
export function useQuickHabitLog(habits: ReturnType<typeof useHabits>, onError: () => void) {
  const { weekLogs, logHabit } = habits;
  const [pending, setPending] = useState<Record<string, HabitLog>>({});
  const inFlight = useRef(0);
  const queue = useRef<Promise<unknown>>(Promise.resolve());
  const save = useRef(logHabit);
  const fail = useRef(onError);
  useEffect(() => { save.current = logHabit; fail.current = onError; });

  // Once nothing is being saved, what was read from storage is the truth.
  useEffect(() => { if (inFlight.current === 0) setPending({}); }, [weekLogs]);

  const logs = useMemo(() => {
    const extra = Object.values(pending);
    if (extra.length === 0) return weekLogs;
    return [...weekLogs.filter((l) => !pending[`${l.habit_id}:${l.date}`]), ...extra];
  }, [weekLogs, pending]);

  const latest = useRef(logs);
  useEffect(() => { latest.current = logs; }, [logs]);

  const log = useCallback((habitId: string, date: string, value: number, completed: boolean, opts: Omit<LogHabitOptions, 'date'> = {}) => {
    const key = `${habitId}:${date}`;
    const before = latest.current.find((l) => l.habit_id === habitId && l.date === date);
    const next: HabitLog = {
      id: before?.id ?? key,
      user_id: before?.user_id ?? '',
      habit_id: habitId,
      date,
      value,
      completed,
      status: opts.status ?? null,
      step_details: opts.stepDetails === undefined ? before?.step_details ?? null : opts.stepDetails,
    };
    latest.current = [...latest.current.filter((l) => l !== before), next];
    setPending((p) => ({ ...p, [key]: next }));
    inFlight.current++;
    const run = queue.current.then(async () => {
      try {
        await save.current(habitId, value, completed, { date, ...opts });
      } catch {
        setPending((p) => {
          const rest = { ...p };
          delete rest[key];
          return rest;
        });
        fail.current();
      } finally {
        inFlight.current--;
      }
    });
    queue.current = run;
    return run;
  }, []);

  return { logs, log };
}

export type QuickHabitLog = ReturnType<typeof useQuickHabitLog>;
