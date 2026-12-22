'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { Icon } from '@/components/ui/Icon';
import { useHabits } from '@/hooks/useHabits';
import { useAppStore } from '@/stores/appStore';
import { useLocalToday } from '@/hooks/useLocalToday';
import { parseISODate, weekDays } from '@/lib/planner/week';
import {
  buildWeekHabitOccurrences,
  readWeekHabitOverrides,
  saveWeekHabitOverride,
  type HabitOccurrenceOverride,
  type WeekHabitOccurrence,
} from '@/lib/today/todayAgenda';
import type { HabitLog } from '@/types';

const COPY = {
  es: {
    title: 'Rutinas y hábitos',
    hint: 'Se leen desde tus horarios sin copiarse como comidas ni entrenos.',
    empty: 'No hay hábitos programados esta semana.',
    moved: 'Movido solo hoy',
    moveTo: 'Mover esta ocurrencia',
    close: 'Cerrar',
    markDone: (name: string) => `Marcar ${name}`,
  },
  en: {
    title: 'Routines & habits',
    hint: 'Read from your schedules without copying them as meals or workouts.',
    empty: 'No habits scheduled this week.',
    moved: 'Moved once',
    moveTo: 'Move this occurrence',
    close: 'Close',
    markDone: (name: string) => `Mark ${name}`,
  },
} as const;

export const WeekHabitsLayer: React.FC<{
  weekStart: string;
  isEs: boolean;
  onClose?: () => void;
}> = ({ weekStart, isEs, onClose }) => {
  const c = COPY[isEs ? 'es' : 'en'];
  const userId = useAppStore((s) => s.user?.id ?? null);
  const today = useLocalToday();
  const { habits, loadHabitLogsRange, logHabit, loading } = useHabits();
  const dates = useMemo(() => weekDays(weekStart), [weekStart]);
  const [logs, setLogs] = useState<HabitLog[]>([]);
  const [overrides, setOverrides] = useState<HabitOccurrenceOverride[]>([]);
  const [moving, setMoving] = useState<WeekHabitOccurrence | null>(null);

  useEffect(() => {
    setOverrides(readWeekHabitOverrides(userId));
  }, [userId]);

  useEffect(() => {
    let active = true;
    const end = dates[dates.length - 1];
    if (!end) return;
    loadHabitLogsRange(weekStart, end)
      .then((rows) => { if (active) setLogs(rows); })
      .catch(() => { if (active) setLogs([]); });
    return () => { active = false; };
  }, [weekStart, dates, loadHabitLogsRange]);

  const byDay = useMemo(
    () => buildWeekHabitOccurrences(habits, dates, logs, overrides, today),
    [habits, dates, logs, overrides, today],
  );

  const totalOccurrences = useMemo(
    () => dates.reduce((sum, d) => sum + (byDay[d]?.length ?? 0), 0),
    [dates, byDay],
  );

  const toggle = async (occ: WeekHabitOccurrence) => {
    const nextDone = !occ.done;
    const nextValue = nextDone ? Math.max(occ.habit.goal || 1, 1) : 0;
    await logHabit(occ.habit.id, nextValue, nextDone, {
      date: occ.date,
      status: nextDone ? 'done' : 'pending',
      source: 'manual',
    });
    const end = dates[dates.length - 1];
    if (end) {
      const updated = await loadHabitLogsRange(weekStart, end);
      setLogs(updated);
    }
  };

  const moveOccurrence = (occ: WeekHabitOccurrence, toDate: string) => {
    const next = saveWeekHabitOverride(userId, {
      habitId: occ.habit.id,
      fromDate: occ.originDate,
      toDate,
    });
    setOverrides(next);
    setMoving(null);
  };

  const fmtDay = (iso: string) =>
    new Intl.DateTimeFormat(isEs ? 'es' : 'en', { weekday: 'short', day: 'numeric' })
      .format(parseISODate(iso))
      .replace('.', '');

  return (
    <section
      aria-label={c.title}
      className="rounded-card bg-card border border-border p-4 sm:p-5 flex flex-col gap-3"
    >
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="text-sm font-semibold text-foreground flex items-center gap-2">
            <Icon name="checklist" size={18} className="text-primary" />
            {c.title}
          </h2>
          <p className="text-xs text-muted-foreground">{c.hint}</p>
        </div>
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            aria-label={c.close}
            className="grid size-8 place-items-center rounded-full text-muted-foreground hover:text-foreground hover:bg-muted cursor-pointer"
          >
            <Icon name="close" size={16} />
          </button>
        )}
      </div>

      {loading ? (
        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2 animate-pulse">
          {dates.map((d) => <div key={d} className="h-16 rounded-xl bg-muted" />)}
        </div>
      ) : totalOccurrences === 0 ? (
        <p className="text-xs text-muted-foreground rounded-xl bg-muted px-3 py-2.5">{c.empty}</p>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-7 gap-2">
          {dates.map((d) => {
            const list = byDay[d] ?? [];
            const isToday = d === today;
            return (
              <div
                key={d}
                className={`rounded-xl p-2.5 flex flex-col gap-1.5 border ${isToday ? 'border-primary/40 bg-rosa-soft/25' : 'border-border/60 bg-muted/40'}`}
              >
                <p className={`text-xs font-semibold capitalize ${isToday ? 'text-primary' : 'text-muted-foreground'}`}>
                  {fmtDay(d)}
                </p>
                {list.length === 0 ? (
                  <span className="text-[11px] text-muted-foreground/60">—</span>
                ) : (
                  <ul className="flex flex-col gap-1">
                    {list.map((occ) => (
                      <li key={`${occ.habit.id}-${occ.originDate}`} className="flex flex-col gap-1 rounded-lg bg-card px-2 py-1.5 border border-border/50">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <button
                            type="button"
                            role="checkbox"
                            aria-checked={occ.done}
                            aria-label={c.markDone(occ.habit.name)}
                            onClick={() => void toggle(occ)}
                            className="shrink-0 cursor-pointer"
                          >
                            <Icon
                              name="check_circle"
                              size={16}
                              weight={occ.done ? 'fill' : 'regular'}
                              className={occ.done ? 'text-leaf' : 'text-muted-foreground'}
                            />
                          </button>
                          <span className={`text-xs font-medium truncate flex-1 ${occ.done ? 'line-through text-muted-foreground' : 'text-foreground'}`}>
                            {occ.habit.name}
                          </span>
                          <button
                            type="button"
                            onClick={() => setMoving(moving?.habit.id === occ.habit.id && moving?.originDate === occ.originDate ? null : occ)}
                            aria-label={c.moveTo}
                            title={c.moveTo}
                            className="shrink-0 text-muted-foreground hover:text-primary cursor-pointer"
                          >
                            <Icon name="drive_file_move" size={14} />
                          </button>
                        </div>
                        {occ.moved && (
                          <span className="text-[10px] font-medium text-primary">{c.moved}</span>
                        )}
                        {moving?.habit.id === occ.habit.id && moving?.originDate === occ.originDate && (
                          <div className="flex flex-wrap gap-1 pt-1">
                            {dates.map((target) => (
                              <button
                                key={target}
                                type="button"
                                onClick={() => moveOccurrence(occ, target)}
                                className={`px-1.5 py-0.5 rounded text-[10px] font-semibold cursor-pointer ${
                                  target === occ.date
                                    ? 'bg-primary text-primary-foreground'
                                    : 'bg-muted text-foreground hover:bg-segmented'
                                }`}
                              >
                                {fmtDay(target)}
                              </button>
                            ))}
                          </div>
                        )}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
};
