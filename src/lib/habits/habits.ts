import type { Habit, HabitGoalHistoryEntry, HabitLinkedActivityType, HabitLog, HabitLogStatus, HabitTimeOfDay, HabitTrackingMode } from '@/types';
import { parseISODate as parseLocalDate, toISODate, weekStartOf } from '@/lib/planner/week';

export interface DerivedActivitySources {
  /** Workout entries keyed by YYYY-MM-DD (or flat array filtered by date). */
  workouts?: Array<{
    date: string;
    durationMinutes?: number | null;
    refId?: string | null;
    source?: string | null;
    exercise?: string | null;
  }>;
  /** Resolved sleep hours by date (manual or imported, already deduplicated). */
  sleepHoursByDate?: Record<string, number | null | undefined>;
}

/** ISO day of week: 1 = Monday .. 7 = Sunday. */
export function isoDayOfWeek(date: string): number {
  const d = parseLocalDate(date).getDay();
  return d === 0 ? 7 : d;
}

/**
 * Resolves the tracking mode without conflating it with the internal habit.type
 * ('water', 'sleep', 'mindfulness', 'custom').
 */
export function resolveTrackingMode(habit: Pick<Habit, 'type' | 'goal' | 'tracking_mode'>): HabitTrackingMode {
  if (habit.tracking_mode) return habit.tracking_mode;
  if (habit.type === 'water' || habit.type === 'sleep' || habit.type === 'mindfulness') return 'quantity';
  return (habit.goal ?? 1) > 1 ? 'quantity' : 'boolean';
}

export function isHabitPausedOn(habit: Pick<Habit, 'paused_until'>, date: string): boolean {
  if (!habit.paused_until) return false;
  return date <= habit.paused_until;
}

export function isHabitArchived(habit: Pick<Habit, 'active' | 'archived_at'>): boolean {
  return Boolean(habit.archived_at) || habit.active === false;
}

/** Built-in habits (water, sleep, mindfulness) exist once per user; keeps the first row of each,
 * so pass them oldest first. */
export function dedupeBuiltIns(list: Habit[]): Habit[] {
  const seen = new Set<string>();
  return list.filter((h) => {
    if (h.type === 'custom') return true;
    if (seen.has(h.type)) return false;
    seen.add(h.type);
    return true;
  });
}

/** Returns true when a habit is expected on the given date (ignoring flexible weekly habits). */
export function isHabitScheduledOn(
  habit: Pick<Habit, 'active' | 'archived_at' | 'paused_until' | 'days_of_week' | 'effective_from' | 'tracking_mode' | 'type' | 'goal'>,
  date: string,
): boolean {
  if (isHabitArchived(habit)) return false;
  if (isHabitPausedOn(habit, date)) return false;
  if (habit.effective_from && date < habit.effective_from) return false;
  if (habit.days_of_week && habit.days_of_week.length > 0) {
    return habit.days_of_week.includes(isoDayOfWeek(date));
  }
  return true;
}

/** Returns the effective goal for a specific date using goal_history when present. */
export function resolveGoalForDate(
  habit: Pick<Habit, 'goal' | 'weekly_target' | 'effective_from' | 'goal_history'>,
  date: string,
): { goal: number; weeklyTarget: number | null } {
  const history: HabitGoalHistoryEntry[] = Array.isArray(habit.goal_history) ? [...habit.goal_history] : [];
  if (history.length > 0) {
    const applicable = history
      .filter((entry) => entry.effective_from <= date)
      .sort((a, b) => b.effective_from.localeCompare(a.effective_from));
    if (applicable[0]) {
      return {
        goal: Math.max(0, applicable[0].goal),
        weeklyTarget: applicable[0].weekly_target ?? habit.weekly_target ?? null,
      };
    }
  }
  return {
    goal: Math.max(0, habit.goal ?? 1),
    weeklyTarget: habit.weekly_target ?? null,
  };
}

/** Appends or replaces an entry in goal_history for the effective date without rewriting earlier dates. */
export function appendGoalHistory(
  current: HabitGoalHistoryEntry[] | null | undefined,
  entry: HabitGoalHistoryEntry,
): HabitGoalHistoryEntry[] {
  const filtered = (Array.isArray(current) ? current : []).filter((item) => item.effective_from !== entry.effective_from);
  return [...filtered, entry].sort((a, b) => a.effective_from.localeCompare(b.effective_from));
}

export function clampHabitValue(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, value);
}

/**
 * Computes the derived numeric value for a linked habit on a single date using
 * stable identifiers (never free-text title matching).
 */
export function deriveHabitValueForDate(
  habit: Pick<Habit, 'linked_activity_type' | 'linked_activity_id' | 'linked_activity_rule'>,
  date: string,
  sources: DerivedActivitySources,
): number | null {
  const type = habit.linked_activity_type;
  if (!type) return null;

  if (type === 'sleep') {
    const hours = sources.sleepHoursByDate?.[date];
    return typeof hours === 'number' && Number.isFinite(hours) ? Math.max(0, hours) : null;
  }

  if (type === 'workout') {
    const targetId = habit.linked_activity_id;
    const matches = (sources.workouts ?? []).filter((w) => {
      if (String(w.date).slice(0, 10) !== date) return false;
      if (!targetId) return true;
      return w.refId === targetId || w.source === targetId;
    });
    if (matches.length === 0) return 0;
    const rule = habit.linked_activity_rule ?? 'sum_duration';
    if (rule === 'count') return matches.length;
    return matches.reduce((sum, w) => sum + (typeof w.durationMinutes === 'number' && Number.isFinite(w.durationMinutes) ? Math.max(0, w.durationMinutes) : 0), 0);
  }

  return null;
}

export interface EvaluatedHabitDay {
  status: HabitLogStatus;
  value: number;
  goal: number;
  completed: boolean;
  source: 'manual' | 'derived' | 'none';
  mode: HabitTrackingMode;
  weeklyDoneDays?: number;
  weeklyTarget?: number | null;
}

/**
 * Evaluates a habit on a given date, keeping distinct statuses:
 * pending, partial, done, skipped, rest, unlogged.
 */
export function evaluateHabitOnDate(
  habit: Habit,
  date: string,
  logs: HabitLog[],
  sources: DerivedActivitySources = {},
  today: string = toISODate(new Date()),
): EvaluatedHabitDay {
  const mode = resolveTrackingMode(habit);
  const { goal, weeklyTarget } = resolveGoalForDate(habit, date);
  const log = logs.find((l) => l.habit_id === habit.id && l.date === date);

  if (log?.status === 'skipped' || log?.status === 'rest') {
    return {
      status: log.status,
      value: clampHabitValue(log.value ?? 0),
      goal,
      completed: false,
      source: 'manual',
      mode,
      weeklyTarget,
    };
  }

  if (isHabitPausedOn(habit, date) || (habit.days_of_week && habit.days_of_week.length > 0 && !habit.days_of_week.includes(isoDayOfWeek(date)))) {
    return {
      status: 'rest',
      value: clampHabitValue(log?.value ?? 0),
      goal,
      completed: Boolean(log?.completed),
      source: log ? 'manual' : 'none',
      mode,
      weeklyTarget,
    };
  }

  // Linked activities always prefer their origin source when available.
  const derivedValue = deriveHabitValueForDate(habit, date, sources);
  if (derivedValue !== null) {
    const val = clampHabitValue(derivedValue);
    if (mode === 'weekly') {
      const done = val >= (goal > 0 ? goal : 1);
      const weekly = evaluateWeeklyHabitProgress(habit, date, logs, sources);
      return {
        status: done ? 'done' : val > 0 ? 'partial' : date < today ? 'unlogged' : 'pending',
        value: val,
        goal,
        completed: done,
        source: 'derived',
        mode,
        weeklyDoneDays: weekly.doneDays,
        weeklyTarget: weekly.targetDays,
      };
    }
    const done = goal > 0 ? val >= goal : val > 0;
    const status: HabitLogStatus = done
      ? 'done'
      : val > 0
        ? 'partial'
        : date < today
          ? 'unlogged'
          : 'pending';
    return { status, value: val, goal, completed: done, source: 'derived', mode, weeklyTarget };
  }

  const hasLog = Boolean(log);
  const val = clampHabitValue(log?.value ?? 0);

  if (mode === 'avoid') {
    // Absence of a log NEVER counts as success for "avoid" habits.
    if (!hasLog) {
      return { status: date < today ? 'unlogged' : 'pending', value: 0, goal: 1, completed: false, source: 'none', mode };
    }
    const completed = Boolean(log?.completed);
    return { status: completed ? 'done' : 'skipped', value: val, goal: 1, completed, source: 'manual', mode };
  }

  if (mode === 'scale') {
    // Scale has no implicit goal to maximize; any explicit logged level counts as done.
    if (!hasLog || val <= 0) {
      return { status: date < today ? 'unlogged' : 'pending', value: 0, goal, completed: false, source: hasLog ? 'manual' : 'none', mode };
    }
    return { status: 'done', value: val, goal, completed: true, source: 'manual', mode };
  }

  if (mode === 'weekly') {
    const weekly = evaluateWeeklyHabitProgress(habit, date, logs, sources);
    const doneToday = Boolean(log?.completed) || (goal > 0 && val >= goal);
    const status: HabitLogStatus = doneToday
      ? 'done'
      : val > 0
        ? 'partial'
        : weekly.targetMet
          ? 'rest'
          : date < today
            ? 'unlogged'
            : 'pending';
    return {
      status,
      value: val,
      goal,
      completed: doneToday,
      source: hasLog ? 'manual' : 'none',
      mode,
      weeklyDoneDays: weekly.doneDays,
      weeklyTarget: weekly.targetDays,
    };
  }

  // boolean, quantity, routine
  if (log?.completed || (mode === 'quantity' && goal > 0 && val >= goal)) {
    return { status: 'done', value: val, goal, completed: true, source: 'manual', mode, weeklyTarget };
  }
  if (val > 0 || (mode === 'routine' && Array.isArray(log?.step_details) && log.step_details.some((s) => s.done))) {
    return { status: 'partial', value: val, goal, completed: false, source: 'manual', mode, weeklyTarget };
  }
  return {
    status: date < today ? 'unlogged' : 'pending',
    value: 0,
    goal,
    completed: false,
    source: hasLog ? 'manual' : 'none',
    mode,
    weeklyTarget,
  };
}

/**
 * Flexible weekly goal: counts DISTINCT days within the Monday-Sunday week
 * that meet the daily target (e.g. 3 days/week never creates 7 pending alerts).
 */
export function evaluateWeeklyHabitProgress(
  habit: Habit,
  referenceDate: string,
  logs: HabitLog[],
  sources: DerivedActivitySources = {},
): { weekStart: string; doneDays: number; targetDays: number; targetMet: boolean } {
  const weekStart = weekStartOf(parseLocalDate(referenceDate));
  const start = parseLocalDate(weekStart);
  const { goal, weeklyTarget } = resolveGoalForDate(habit, referenceDate);
  const targetDays = Math.max(1, weeklyTarget ?? habit.days_of_week?.length ?? 3);
  const doneDates = new Set<string>();

  for (let i = 0; i < 7; i++) {
    const d = new Date(start.getFullYear(), start.getMonth(), start.getDate() + i);
    const iso = toISODate(d);
    const derived = deriveHabitValueForDate(habit, iso, sources);
    if (derived !== null && derived >= (goal > 0 ? goal : 1)) {
      doneDates.add(iso);
      continue;
    }
    const log = logs.find((l) => l.habit_id === habit.id && l.date === iso);
    if (log && (log.completed || (goal > 0 && (log.value ?? 0) >= goal))) {
      doneDates.add(iso);
    }
  }

  return {
    weekStart,
    doneDays: doneDates.size,
    targetDays,
    targetMet: doneDates.size >= targetDays,
  };
}

export interface HabitLinkOption {
  type: HabitLinkedActivityType;
  id: string;
  rule: 'sum_duration' | 'count' | 'resolved_sleep';
  label: { es: string; en: string };
}

export const HABIT_LINK_OPTIONS: HabitLinkOption[] = [
  { type: 'workout', id: 'walk', rule: 'sum_duration', label: { es: 'Caminata (min)', en: 'Walk (min)' } },
  { type: 'workout', id: 'bike', rule: 'sum_duration', label: { es: 'Bici (min)', en: 'Bike (min)' } },
  { type: 'workout', id: 'yoga', rule: 'sum_duration', label: { es: 'Yoga (min)', en: 'Yoga (min)' } },
  { type: 'workout', id: 'strength', rule: 'count', label: { es: 'Fuerza (sesiones)', en: 'Strength (sessions)' } },
  { type: 'sleep', id: 'sleep', rule: 'resolved_sleep', label: { es: 'Sueño resuelto (h)', en: 'Resolved sleep (h)' } },
];

export const HABIT_ICON_CHOICES = ['star', 'water_drop', 'bedtime', 'plant', 'directions_walk', 'fitness_center', 'wb_sunny', 'nightlight', 'menu_book', 'self_improvement', 'favorite', 'eco'] as const;

export const HABIT_TIME_CHOICES: Array<{ value: HabitTimeOfDay; label: { es: string; en: string } }> = [
  { value: 'morning', label: { es: 'Mañana', en: 'Morning' } },
  { value: 'afternoon', label: { es: 'Tarde', en: 'Afternoon' } },
  { value: 'evening', label: { es: 'Noche', en: 'Evening' } },
  { value: 'anytime', label: { es: 'Cuando quieras', en: 'Anytime' } },
];

export const HABIT_MODE_CHOICES: Array<{ value: HabitTrackingMode; label: { es: string; en: string }; hint: { es: string; en: string } }> = [
  { value: 'boolean', label: { es: 'Sí o no', en: 'Yes or no' }, hint: { es: 'Una marca por día previsto.', en: 'One check per planned day.' } },
  { value: 'quantity', label: { es: 'Cantidad o duración', en: 'Quantity or duration' }, hint: { es: 'Avance acumulado sin bajar de cero.', en: 'Cumulative progress, never below zero.' } },
  { value: 'weekly', label: { es: 'Frecuencia semanal', en: 'Weekly frequency' }, hint: { es: 'Días distintos por semana.', en: 'Distinct days per week.' } },
  { value: 'scale', label: { es: 'Escala', en: 'Scale' }, hint: { es: 'Nivel con texto, sin exigir el máximo.', en: 'Text level, no implicit max target.' } },
  { value: 'avoid', label: { es: 'Evitar algo', en: 'Avoid something' }, hint: { es: 'Confirmación explícita cada día.', en: 'Explicit check required each day.' } },
  { value: 'routine', label: { es: 'Rutina', en: 'Routine' }, hint: { es: 'Una rutina aunque tenga varios pasos.', en: 'Counts as one routine across steps.' } },
];
