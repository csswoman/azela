'use client';

import { useEffect, useMemo, useState } from 'react';
import { useHabits } from '@/hooks/useHabits';
import { useLocalToday } from '@/hooks/useLocalToday';
import {
  buildWeekHabitOccurrences, readWeekHabitOverrides, saveWeekHabitOverride,
  type HabitOccurrenceOverride, type WeekHabitOccurrence,
} from '@/lib/today/todayAgenda';
import { useAppStore } from '@/stores/appStore';
import type { HabitLog } from '@/types';

/** Habits of the week, read from their schedules without copying them into the plan. */
export function useWeekHabits(days: string[], enabled: boolean) {
  const userId = useAppStore((s) => s.user?.id ?? null);
  const today = useLocalToday();
  const { habits, loadHabitLogsRange, logHabit, loading } = useHabits();
  const [logs, setLogs] = useState<HabitLog[]>([]);
  const [overrides, setOverrides] = useState<HabitOccurrenceOverride[]>([]);
  const [from, to] = [days[0], days[6]];

  useEffect(() => setOverrides(readWeekHabitOverrides(userId)), [userId]);
  useEffect(() => {
    if (!enabled) return;
    let active = true;
    loadHabitLogsRange(from, to)
      .then((rows) => { if (active) setLogs(rows); })
      .catch(() => { if (active) setLogs([]); });
    return () => { active = false; };
  }, [enabled, from, to, loadHabitLogsRange]);

  const byDay = useMemo(() => buildWeekHabitOccurrences(habits, days, logs, overrides, today), [habits, days, logs, overrides, today]);

  const toggle = async (occ: WeekHabitOccurrence) => {
    const done = !occ.done;
    await logHabit(occ.habit.id, done ? Math.max(occ.habit.goal || 1, 1) : 0, done, { date: occ.date, status: done ? 'done' : 'pending', source: 'manual' });
    setLogs(await loadHabitLogsRange(from, to));
  };
  /** Moves this occurrence only; the habit keeps its schedule. */
  const move = (occ: WeekHabitOccurrence, toDate: string) =>
    setOverrides(saveWeekHabitOverride(userId, { habitId: occ.habit.id, fromDate: occ.originDate, toDate }));

  return { byDay, toggle, move, loading, empty: !loading && days.every((d) => !byDay[d]?.length) };
}

export type WeekHabits = ReturnType<typeof useWeekHabits>;
