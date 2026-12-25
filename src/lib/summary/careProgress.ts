import { addDays, parseISODate, toISODate, weekStartOf } from '@/lib/planner/week';
import {
  dedupeBuiltIns,
  evaluateHabitOnDate,
  isHabitArchived,
  isHabitPausedOn,
  isoDayOfWeek,
  resolveGoalForDate,
  resolveTrackingMode,
  type DerivedActivitySources,
} from '@/lib/habits/habits';
import { groupHistory, personalRecords, type JournalLog } from '@/lib/exercise/trainingStats';
import {
  effectiveDate,
  effectiveStatus,
  isCountedAsIntake,
  type MealIntakeRecord,
} from '@/lib/nutrition/mealIntake';
import { resolveRoutineHabit, summarizeRoutineLog, type RoutineTime } from '@/lib/skincare/skincare';
import type { Habit, HabitLog, HabitLogStatus, HabitTrackingMode } from '@/types';

export type CareProgressPeriod = 'week' | 'month' | '3m' | 'year';

export interface CareProgressRange {
  period: CareProgressPeriod;
  offset: number;
  start: string;
  end: string;
  fullEnd: string;
  prevStart: string;
  prevEnd: string;
  isOpen: boolean;
  elapsedDays: number;
  totalDays: number;
}

export interface PlannedMealRow {
  id: string;
  plan_date: string;
  slot?: string | null;
  done?: boolean | null;
}

export interface CookMovementRow {
  id: string;
  occurred_at: string; // ISO timestamp or YYYY-MM-DD
  operation_id?: string | null;
}

export interface ExerciseEvolutionItem {
  key: string;
  name: string;
  currentBestKg: number | null;
  previousBestKg: number | null;
  deltaKg: number | null;
  isNewRecord: boolean;
}

export interface MovementProgressSummary {
  sessions: number;
  prevSessions: number;
  activeDays: number;
  prevActiveDays: number;
  minutes: number;
  prevMinutes: number;
  knownDistanceKm: number | null;
  prevKnownDistanceKm: number | null;
  exerciseEvolution: ExerciseEvolutionItem[];
  recordsCount: number;
  qualitative: string;
  qualitativePrev: string;
  hasData: boolean;
}

export interface NutritionProgressSummary {
  plannedTotal: number;
  plannedDone: number;
  prevPlannedTotal: number;
  prevPlannedDone: number;
  freeIntakes: number;
  prevFreeIntakes: number;
  ownIngredientPreps: number;
  prevOwnIngredientPreps: number;
  preliminaryCount: number;
  loggedMealsTotal: number;
  qualitative: string;
  qualitativePrev: string;
  emptyReason: 'no_planned' | null;
}

export interface SkincareSlotSummary {
  time: RoutineTime;
  habitId: string | null;
  habitName: string | null;
  scheduled: number;
  completed: number;
  partial: number;
  skipped: number;
  unlogged: number;
  pending: number;
  qualitative: string;
}

export interface SkincareProgressSummary {
  scheduled: number;
  completed: number;
  partial: number;
  skipped: number;
  unlogged: number;
  prevScheduled: number;
  prevCompleted: number;
  slots: SkincareSlotSummary[];
  qualitative: string;
  qualitativePrev: string;
  emptyReason: 'no_planned' | null;
}

export interface HabitCalendarDay {
  date: string;
  status: HabitLogStatus | 'future' | 'not_created';
  value: number;
  goal: number;
  symbol: string;
  ariaLabel: string;
}

export interface HabitProgressItem {
  habit: Habit;
  mode: HabitTrackingMode;
  scheduled: number;
  done: number;
  partial: number;
  pending: number;
  unlogged: number;
  skipped: number;
  rest: number;
  /** For weekly habits: distinct weeks meeting their target vs evaluated weeks. */
  weeklyMet: number;
  weeklyPlanned: number;
  /** For scale habits: average and qualitative trend (no implicit maximize). */
  scaleAvg: number | null;
  prevScaleAvg: number | null;
  scaleTrend: 'up' | 'down' | 'stable' | 'insufficient';
  prevScheduled: number;
  prevDone: number;
  emptyReason: 'no_planned' | null;
  qualitative: string;
  calendar: HabitCalendarDay[];
}

export interface HabitsProgressSummary {
  items: HabitProgressItem[];
  totalScheduled: number;
  totalDone: number;
  totalPartial: number;
  totalSkipped: number;
  totalUnlogged: number;
  emptyReason: 'no_planned' | null;
}

/* ------------------------------------------------------------- Date ranges */

function daysInMonth(year: number, monthIndex: number): number {
  return new Date(year, monthIndex + 1, 0).getDate();
}

function daysBetweenInclusive(start: string, end: string): number {
  const s = Date.UTC(+start.slice(0, 4), +start.slice(5, 7) - 1, +start.slice(8, 10));
  const e = Date.UTC(+end.slice(0, 4), +end.slice(5, 7) - 1, +end.slice(8, 10));
  return Math.max(0, Math.round((e - s) / 86_400_000) + 1);
}

function monthStart(year: number, monthIndex: number): string {
  return toISODate(new Date(year, monthIndex, 1));
}

function monthEnd(year: number, monthIndex: number): string {
  return toISODate(new Date(year, monthIndex, daysInMonth(year, monthIndex)));
}

function shiftMonth(year: number, monthIndex: number, deltaMonths: number): { year: number; monthIndex: number } {
  const d = new Date(year, monthIndex + deltaMonths, 1);
  return { year: d.getFullYear(), monthIndex: d.getMonth() };
}

export function enumerateDates(start: string, end: string): string[] {
  if (end < start) return [];
  const out: string[] = [];
  let cursor = start;
  while (cursor <= end) {
    out.push(cursor);
    cursor = addDays(cursor, 1);
  }
  return out;
}

/**
 * Computes equivalent calendar ranges for week, month, 3m and year.
 * When the current period is still open (offset === 0), compares only elapsed days
 * and clamps month-end / leap-year boundaries safely.
 */
export function resolveCareProgressRange(
  period: CareProgressPeriod,
  today: string,
  offset = 0,
): CareProgressRange {
  const safeOffset = Math.max(0, Math.floor(offset));
  const todayDate = parseISODate(today);

  if (period === 'week') {
    const baseStart = addDays(weekStartOf(todayDate), -(safeOffset * 7));
    const fullEnd = addDays(baseStart, 6);
    const isOpen = safeOffset === 0 && today < fullEnd;
    const end = isOpen ? today : fullEnd;
    const elapsedDays = daysBetweenInclusive(baseStart, end);
    const prevStart = addDays(baseStart, -7);
    const prevEnd = addDays(prevStart, elapsedDays - 1);
    return {
      period,
      offset: safeOffset,
      start: baseStart,
      end,
      fullEnd,
      prevStart,
      prevEnd,
      isOpen,
      elapsedDays,
      totalDays: 7,
    };
  }

  if (period === 'month') {
    const cur = shiftMonth(todayDate.getFullYear(), todayDate.getMonth(), -safeOffset);
    const start = monthStart(cur.year, cur.monthIndex);
    const fullEnd = monthEnd(cur.year, cur.monthIndex);
    const isOpen = safeOffset === 0 && today < fullEnd;
    const end = isOpen ? today : fullEnd;
    const totalDays = daysBetweenInclusive(start, fullEnd);
    const elapsedDays = daysBetweenInclusive(start, end);

    const prev = shiftMonth(cur.year, cur.monthIndex, -1);
    const prevStart = monthStart(prev.year, prev.monthIndex);
    const prevFullEnd = monthEnd(prev.year, prev.monthIndex);
    const prevCandidateEnd = addDays(prevStart, elapsedDays - 1);
    const prevEnd = prevCandidateEnd <= prevFullEnd ? prevCandidateEnd : prevFullEnd;

    return {
      period,
      offset: safeOffset,
      start,
      end,
      fullEnd,
      prevStart,
      prevEnd,
      isOpen,
      elapsedDays,
      totalDays,
    };
  }

  if (period === '3m') {
    const endMonth = shiftMonth(todayDate.getFullYear(), todayDate.getMonth(), -(safeOffset * 3));
    const startMonth = shiftMonth(endMonth.year, endMonth.monthIndex, -2);
    const start = monthStart(startMonth.year, startMonth.monthIndex);
    const fullEnd = monthEnd(endMonth.year, endMonth.monthIndex);
    const isOpen = safeOffset === 0 && today < fullEnd;
    const end = isOpen ? today : fullEnd;
    const totalDays = daysBetweenInclusive(start, fullEnd);
    const elapsedDays = daysBetweenInclusive(start, end);

    const prevEndMonth = shiftMonth(startMonth.year, startMonth.monthIndex, -1);
    const prevStartMonth = shiftMonth(prevEndMonth.year, prevEndMonth.monthIndex, -2);
    const prevStart = monthStart(prevStartMonth.year, prevStartMonth.monthIndex);
    const prevFullEnd = monthEnd(prevEndMonth.year, prevEndMonth.monthIndex);
    const prevCandidateEnd = addDays(prevStart, elapsedDays - 1);
    const prevEnd = prevCandidateEnd <= prevFullEnd ? prevCandidateEnd : prevFullEnd;

    return {
      period,
      offset: safeOffset,
      start,
      end,
      fullEnd,
      prevStart,
      prevEnd,
      isOpen,
      elapsedDays,
      totalDays,
    };
  }

  // year
  const year = todayDate.getFullYear() - safeOffset;
  const start = `${year}-01-01`;
  const fullEnd = `${year}-12-31`;
  const isOpen = safeOffset === 0 && today < fullEnd;
  const end = isOpen ? today : fullEnd;
  const totalDays = daysBetweenInclusive(start, fullEnd);
  const elapsedDays = daysBetweenInclusive(start, end);

  const prevYear = year - 1;
  const prevStart = `${prevYear}-01-01`;
  const prevFullEnd = `${prevYear}-12-31`;
  // Clamp Feb 29 (leap year) to Feb 28 in the previous non-leap year.
  const prevCandidateEnd = addDays(prevStart, elapsedDays - 1);
  const prevEnd = prevCandidateEnd <= prevFullEnd ? prevCandidateEnd : prevFullEnd;

  return {
    period,
    offset: safeOffset,
    start,
    end,
    fullEnd,
    prevStart,
    prevEnd,
    isOpen,
    elapsedDays,
    totalDays,
  };
}

/* ----------------------------------------------------- Qualitative helpers */

function ratioLabel(done: number, total: number, isEn: boolean): string {
  if (total === 0) return isEn ? 'No planned activities' : 'Sin actividades previstas';
  const ratio = done / total;
  if (ratio >= 0.85) return isEn ? 'Very consistent' : 'Muy constante';
  if (ratio >= 0.6) return isEn ? 'Steady pace' : 'Buen ritmo';
  if (ratio >= 0.3) return isEn ? 'Getting started' : 'En camino';
  if (done > 0) return isEn ? 'Light activity' : 'Algunos avances';
  return isEn ? 'Not started yet' : 'Sin registros aún';
}

function movementLabel(sessions: number, isEn: boolean): string {
  if (sessions === 0) return isEn ? 'No sessions logged' : 'Sin sesiones registradas';
  if (sessions >= 10) return isEn ? 'Very active' : 'Muy activo';
  if (sessions >= 4) return isEn ? 'Steady movement' : 'Constante';
  return isEn ? 'Some movement' : 'Algo de movimiento';
}

/* --------------------------------------------------------------- Movement */

function summarizeWorkoutSlice(logs: JournalLog[], start: string, end: string) {
  const slice = logs.filter((l) => {
    const d = l.date.slice(0, 10);
    return d >= start && d <= end;
  });
  const days = groupHistory(slice);
  let sessions = 0;
  let minutes = 0;
  let distanceSum = 0;
  let hasDistance = false;
  for (const day of days) {
    sessions += day.items.length;
    minutes += day.minutes;
    for (const item of day.items) {
      if (item.distanceKm != null && item.distanceKm > 0) {
        distanceSum += item.distanceKm;
        hasDistance = true;
      }
    }
  }
  const bestByExercise = new Map<string, { name: string; best: number }>();
  for (const log of slice) {
    if (log.weightKg == null || log.weightKg <= 0) continue;
    const key = log.exercise.trim().toLowerCase();
    const prev = bestByExercise.get(key);
    if (!prev || log.weightKg > prev.best) {
      bestByExercise.set(key, { name: log.exercise.trim(), best: log.weightKg });
    }
  }
  return {
    sessions,
    activeDays: days.length,
    minutes: Math.round(minutes),
    knownDistanceKm: hasDistance ? Math.round(distanceSum * 100) / 100 : null,
    bestByExercise,
    slice,
  };
}

export function computeMovementProgress(
  logs: JournalLog[],
  range: CareProgressRange,
  isEn = false,
): MovementProgressSummary {
  const cur = summarizeWorkoutSlice(logs, range.start, range.end);
  const prev = summarizeWorkoutSlice(logs, range.prevStart, range.prevEnd);
  const allRecords = personalRecords(logs);
  const recordsCount = cur.slice.filter((l) => allRecords.has(l.id)).length;

  const keys = new Set([...cur.bestByExercise.keys()]);
  const exerciseEvolution: ExerciseEvolutionItem[] = [];
  for (const key of keys) {
    const curBest = cur.bestByExercise.get(key)!;
    const prevBest = prev.bestByExercise.get(key) ?? null;
    const isNewRecord = cur.slice.some(
      (l) => l.exercise.trim().toLowerCase() === key && allRecords.has(l.id),
    );
    exerciseEvolution.push({
      key,
      name: curBest.name,
      currentBestKg: curBest.best,
      previousBestKg: prevBest?.best ?? null,
      deltaKg: prevBest ? Math.round((curBest.best - prevBest.best) * 10) / 10 : null,
      isNewRecord,
    });
  }
  exerciseEvolution.sort((a, b) => (b.deltaKg ?? 0) - (a.deltaKg ?? 0) || a.name.localeCompare(b.name));

  return {
    sessions: cur.sessions,
    prevSessions: prev.sessions,
    activeDays: cur.activeDays,
    prevActiveDays: prev.activeDays,
    minutes: cur.minutes,
    prevMinutes: prev.minutes,
    knownDistanceKm: cur.knownDistanceKm,
    prevKnownDistanceKm: prev.knownDistanceKm,
    exerciseEvolution: exerciseEvolution.slice(0, 6),
    recordsCount,
    qualitative: movementLabel(cur.sessions, isEn),
    qualitativePrev: movementLabel(prev.sessions, isEn),
    hasData: cur.sessions > 0 || prev.sessions > 0,
  };
}

/* -------------------------------------------------------------- Nutrition */

function summarizeNutritionSlice(
  intakes: MealIntakeRecord[],
  planned: PlannedMealRow[],
  cooks: CookMovementRow[],
  start: string,
  end: string,
) {
  const planSlice = planned.filter((p) => {
    const d = p.plan_date.slice(0, 10);
    return d >= start && d <= end;
  });
  const plannedIds = new Set(planSlice.map((p) => p.id));

  const intakeSlice = intakes.filter((r) => {
    const d = effectiveDate(r);
    return d >= start && d <= end;
  });
  const preliminaryCount = intakeSlice.filter((r) => effectiveStatus(r) === 'preliminary').length;
  const counted = intakeSlice.filter(isCountedAsIntake);

  const loggedPlanIds = new Set(
    counted.filter((r) => r.plan_entry_id && plannedIds.has(r.plan_entry_id)).map((r) => r.plan_entry_id!),
  );
  let plannedDone = 0;
  for (const p of planSlice) {
    if (p.done || loggedPlanIds.has(p.id)) plannedDone += 1;
  }

  const freeIntakes = counted.filter((r) => !r.plan_entry_id || !plannedIds.has(r.plan_entry_id)).length;
  const cookOps = new Set<string>();
  for (const c of cooks) {
    const d = c.occurred_at.slice(0, 10);
    if (d < start || d > end) continue;
    cookOps.add(c.operation_id || c.id);
  }

  return {
    plannedTotal: planSlice.length,
    plannedDone,
    freeIntakes,
    ownIngredientPreps: cookOps.size,
    preliminaryCount,
    loggedMealsTotal: counted.length,
  };
}

export function computeNutritionProgress(
  intakes: MealIntakeRecord[],
  planned: PlannedMealRow[],
  cooks: CookMovementRow[],
  range: CareProgressRange,
  isEn = false,
): NutritionProgressSummary {
  const cur = summarizeNutritionSlice(intakes, planned, cooks, range.start, range.end);
  const prev = summarizeNutritionSlice(intakes, planned, cooks, range.prevStart, range.prevEnd);
  return {
    ...cur,
    prevPlannedTotal: prev.plannedTotal,
    prevPlannedDone: prev.plannedDone,
    prevFreeIntakes: prev.freeIntakes,
    prevOwnIngredientPreps: prev.ownIngredientPreps,
    qualitative: ratioLabel(cur.plannedDone, cur.plannedTotal, isEn),
    qualitativePrev: ratioLabel(prev.plannedDone, prev.plannedTotal, isEn),
    emptyReason: cur.plannedTotal === 0 ? 'no_planned' : null,
  };
}

/* --------------------------------------------------------------- Skincare */

export type RoutineDayStatus = 'done' | 'partial' | 'skipped' | 'unlogged' | 'pending';

/** What happened with a skincare routine on a date; null when it was not planned that day. */
export function routineStatusOn(habit: Habit, date: string, logs: HabitLog[], today: string): RoutineDayStatus | null {
  if (date > today) return null;
  if (habit.effective_from && date < habit.effective_from) return null;
  if (isHabitPausedOn(habit, date)) return null;
  if (habit.days_of_week && habit.days_of_week.length > 0 && !habit.days_of_week.includes(isoDayOfWeek(date))) return null;

  const log = logs.find((l) => l.habit_id === habit.id && l.date === date);
  if (log?.status === 'rest') return null;

  const summary = summarizeRoutineLog(log);
  if (summary.status === 'skipped') return 'skipped';
  if (summary.completed || summary.status === 'done') return 'done';
  if (summary.status === 'partial') return 'partial';
  return date < today ? 'unlogged' : 'pending';
}

function summarizeSkincareSlot(
  time: RoutineTime,
  habit: Habit | null,
  logs: HabitLog[],
  dates: string[],
  today: string,
  isEn: boolean,
): SkincareSlotSummary {
  if (!habit) {
    return {
      time,
      habitId: null,
      habitName: null,
      scheduled: 0,
      completed: 0,
      partial: 0,
      skipped: 0,
      unlogged: 0,
      pending: 0,
      qualitative: isEn ? 'No planned activities' : 'Sin actividades previstas',
    };
  }
  let scheduled = 0;
  let completed = 0;
  let partial = 0;
  let skipped = 0;
  let unlogged = 0;
  let pending = 0;

  for (const date of dates) {
    const status = routineStatusOn(habit, date, logs, today);
    if (status == null) continue;
    scheduled += 1;
    if (status === 'skipped') skipped += 1;
    else if (status === 'done') completed += 1;
    else if (status === 'partial') partial += 1;
    else if (status === 'unlogged') unlogged += 1;
    else pending += 1;
  }

  return {
    time,
    habitId: habit.id,
    habitName: habit.name,
    scheduled,
    completed,
    partial,
    skipped,
    unlogged,
    pending,
    qualitative: ratioLabel(completed, scheduled, isEn),
  };
}

export function computeSkincareProgress(
  habits: Habit[],
  logs: HabitLog[],
  range: CareProgressRange,
  today: string,
  isEn = false,
): SkincareProgressSummary {
  const curDates = enumerateDates(range.start, range.end);
  const prevDates = enumerateDates(range.prevStart, range.prevEnd);
  const morningHabit = resolveRoutineHabit(habits, 'morning').habit;
  const eveningHabit = resolveRoutineHabit(habits, 'evening').habit;

  const morning = summarizeSkincareSlot('morning', morningHabit, logs, curDates, today, isEn);
  const evening = summarizeSkincareSlot('evening', eveningHabit, logs, curDates, today, isEn);
  const prevMorning = summarizeSkincareSlot('morning', morningHabit, logs, prevDates, today, isEn);
  const prevEvening = summarizeSkincareSlot('evening', eveningHabit, logs, prevDates, today, isEn);

  const scheduled = morning.scheduled + evening.scheduled;
  const completed = morning.completed + evening.completed;
  const partial = morning.partial + evening.partial;
  const skipped = morning.skipped + evening.skipped;
  const unlogged = morning.unlogged + evening.unlogged;
  const prevScheduled = prevMorning.scheduled + prevEvening.scheduled;
  const prevCompleted = prevMorning.completed + prevEvening.completed;

  return {
    scheduled,
    completed,
    partial,
    skipped,
    unlogged,
    prevScheduled,
    prevCompleted,
    slots: [morning, evening],
    qualitative: ratioLabel(completed, scheduled, isEn),
    qualitativePrev: ratioLabel(prevCompleted, prevScheduled, isEn),
    emptyReason: scheduled === 0 ? 'no_planned' : null,
  };
}

/* ----------------------------------------------------------------- Habits */

export const HABIT_STATUS_META: Record<
  HabitLogStatus | 'future' | 'not_created',
  { symbol: string; es: string; en: string; tone: string }
> = {
  done: { symbol: '✓', es: 'Hecho', en: 'Done', tone: 'bg-verde text-white dark:text-[#2A1A22]' },
  partial: { symbol: '◐', es: 'Parcial', en: 'Partial', tone: 'bg-durazno-soft text-durazno-ink' },
  pending: { symbol: '○', es: 'Pendiente', en: 'Pending', tone: 'bg-rosa-soft text-vino' },
  unlogged: { symbol: '—', es: 'Sin registro', en: 'No log', tone: 'bg-muted text-muted-foreground' },
  skipped: { symbol: '×', es: 'Omitido', en: 'Skipped', tone: 'bg-muted text-foreground' },
  rest: { symbol: '·', es: 'Descanso', en: 'Rest', tone: 'bg-secondary/60 text-muted-foreground' },
  future: { symbol: ' ', es: 'Próximo', en: 'Upcoming', tone: 'bg-transparent text-muted-foreground/50 border border-border' },
  not_created: { symbol: ' ', es: 'Aún no activo', en: 'Not active yet', tone: 'bg-transparent text-muted-foreground/40' },
};

function statusAriaLabel(
  habitName: string,
  date: string,
  status: HabitLogStatus | 'future' | 'not_created',
  isEn: boolean,
): string {
  const label = HABIT_STATUS_META[status][isEn ? 'en' : 'es'];
  return `${habitName} · ${date}: ${label}`;
}

function evaluateHabitWindow(
  habit: Habit,
  dates: string[],
  logs: HabitLog[],
  sources: DerivedActivitySources,
  today: string,
  isEn: boolean,
) {
  const mode = resolveTrackingMode(habit);
  let scheduled = 0;
  let done = 0;
  let partial = 0;
  let pending = 0;
  let unlogged = 0;
  let skipped = 0;
  let rest = 0;
  const scaleValues: number[] = [];
  const calendar: HabitCalendarDay[] = [];

  for (const date of dates) {
    if (date > today) {
      calendar.push({
        date,
        status: 'future',
        value: 0,
        goal: resolveGoalForDate(habit, date).goal,
        symbol: HABIT_STATUS_META.future.symbol,
        ariaLabel: statusAriaLabel(habit.name, date, 'future', isEn),
      });
      continue;
    }

    if (habit.effective_from && date < habit.effective_from) {
      calendar.push({
        date,
        status: 'not_created',
        value: 0,
        goal: resolveGoalForDate(habit, date).goal,
        symbol: HABIT_STATUS_META.not_created.symbol,
        ariaLabel: statusAriaLabel(habit.name, date, 'not_created', isEn),
      });
      continue;
    }

    const evalDay = evaluateHabitOnDate(habit, date, logs, sources, today);
    const meta = HABIT_STATUS_META[evalDay.status];
    calendar.push({
      date,
      status: evalDay.status,
      value: evalDay.value,
      goal: evalDay.goal,
      symbol: meta.symbol,
      ariaLabel: statusAriaLabel(habit.name, date, evalDay.status, isEn),
    });

    if (evalDay.status === 'rest') {
      rest += 1;
      continue;
    }

    if (mode !== 'weekly') {
      scheduled += 1;
      if (evalDay.status === 'done') done += 1;
      else if (evalDay.status === 'partial') partial += 1;
      else if (evalDay.status === 'pending') pending += 1;
      else if (evalDay.status === 'skipped') skipped += 1;
      else unlogged += 1;
    } else if (evalDay.status === 'skipped') {
      skipped += 1;
    }

    if (mode === 'scale' && evalDay.status === 'done' && evalDay.value > 0) {
      scaleValues.push(evalDay.value);
    }
  }

  // Flexible weekly goals are evaluated per week (not as 7 daily pendings).
  let weeklyMet = 0;
  let weeklyPlanned = 0;
  if (mode === 'weekly') {
    const activeDates = dates.filter(
      (d) => d <= today && (!habit.effective_from || d >= habit.effective_from) && !isHabitPausedOn(habit, d),
    );
    const byWeek = new Map<string, string[]>();
    for (const d of activeDates) {
      const ws = weekStartOf(parseISODate(d));
      const list = byWeek.get(ws) ?? [];
      list.push(d);
      byWeek.set(ws, list);
    }
    for (const [, weekDates] of byWeek) {
      const refDate = weekDates[weekDates.length - 1];
      const { goal, weeklyTarget } = resolveGoalForDate(habit, refDate);
      const targetDays = Math.max(1, weeklyTarget ?? habit.days_of_week?.length ?? 3);
      const doneDays = calendar.filter((c) => weekDates.includes(c.date) && c.status === 'done').length;
      const partialDays = calendar.filter((c) => weekDates.includes(c.date) && c.status === 'partial').length;
      weeklyPlanned += 1;
      if (doneDays >= targetDays) {
        weeklyMet += 1;
      } else if (partialDays > 0 || doneDays > 0) {
        partial += 1;
      } else {
        unlogged += 1;
      }
      // Keep aggregate counters consistent for display
      scheduled += 1;
      if (doneDays >= targetDays) done += 1;
      void goal;
    }
  }

  const scaleAvg = scaleValues.length > 0
    ? Math.round((scaleValues.reduce((s, v) => s + v, 0) / scaleValues.length) * 10) / 10
    : null;

  return {
    mode,
    scheduled,
    done,
    partial,
    pending,
    unlogged,
    skipped,
    rest,
    weeklyMet,
    weeklyPlanned,
    scaleAvg,
    calendar,
  };
}

export function computeHabitsProgress(
  habits: Habit[],
  logs: HabitLog[],
  sources: DerivedActivitySources,
  range: CareProgressRange,
  today: string,
  isEn = false,
): HabitsProgressSummary {
  const curDates = enumerateDates(range.start, range.end);
  const prevDates = enumerateDates(range.prevStart, range.prevEnd);
  const eligible = dedupeBuiltIns(habits.filter((h) => !isHabitArchived(h)));

  const items: HabitProgressItem[] = eligible.map((habit) => {
    const cur = evaluateHabitWindow(habit, curDates, logs, sources, today, isEn);
    const prev = evaluateHabitWindow(habit, prevDates, logs, sources, today, isEn);
    let scaleTrend: HabitProgressItem['scaleTrend'] = 'insufficient';
    if (cur.mode === 'scale' && cur.scaleAvg != null && prev.scaleAvg != null) {
      const diff = cur.scaleAvg - prev.scaleAvg;
      scaleTrend = diff >= 0.5 ? 'up' : diff <= -0.5 ? 'down' : 'stable';
    }
    const qualitative =
      cur.mode === 'scale'
        ? cur.scaleAvg == null
          ? isEn ? 'No data' : 'Sin datos'
          : scaleTrend === 'up'
            ? isEn ? 'Trending higher' : 'Tendencia al alza'
            : scaleTrend === 'down'
              ? isEn ? 'Trending lower' : 'Tendencia a la baja'
              : isEn ? 'Steady level' : 'Nivel estable'
        : ratioLabel(cur.done, cur.scheduled, isEn);

    return {
      habit,
      mode: cur.mode,
      scheduled: cur.scheduled,
      done: cur.done,
      partial: cur.partial,
      pending: cur.pending,
      unlogged: cur.unlogged,
      skipped: cur.skipped,
      rest: cur.rest,
      weeklyMet: cur.weeklyMet,
      weeklyPlanned: cur.weeklyPlanned,
      scaleAvg: cur.scaleAvg,
      prevScaleAvg: prev.scaleAvg,
      scaleTrend,
      prevScheduled: prev.scheduled,
      prevDone: prev.done,
      emptyReason: cur.scheduled === 0 ? 'no_planned' : null,
      qualitative,
      calendar: cur.calendar,
    };
  });

  const totalScheduled = items.reduce((s, it) => s + it.scheduled, 0);
  const totalDone = items.reduce((s, it) => s + it.done, 0);
  const totalPartial = items.reduce((s, it) => s + it.partial, 0);
  const totalSkipped = items.reduce((s, it) => s + it.skipped, 0);
  const totalUnlogged = items.reduce((s, it) => s + it.unlogged, 0);

  return {
    items,
    totalScheduled,
    totalDone,
    totalPartial,
    totalSkipped,
    totalUnlogged,
    emptyReason: totalScheduled === 0 ? 'no_planned' : null,
  };
}
