import {
  getModulePrefs,
  isModuleScheduledOnDate,
  type CareModuleId,
  type CarePrefs,
} from '@/lib/carePrefs';
import {
  evaluateHabitOnDate,
  isHabitArchived,
  isHabitScheduledOn,
  resolveTrackingMode,
  type DerivedActivitySources,
} from '@/lib/habits/habits';
import type { MealSlot } from '@/lib/planner/week';
import { readUserJson, writeUserJson } from '@/lib/privacy/userStorage';
import type { MealEntry, WorkoutEntry } from '@/services/plannerService';
import type { Habit, HabitLog, HabitLogStatus } from '@/types';

export type TodayTimeSlot = 'morning' | 'afternoon' | 'evening' | 'anytime';
export type TodayAgendaSource = 'meal' | 'workout' | 'habit' | 'medication' | 'checkin';

export interface TodayMedicationDose {
  medId: string;
  name: string;
  dose?: string | null;
  time: string;
  taken: boolean;
  /** How to take it, already in the user's language ("Con el desayuno"). */
  instruction?: string;
}

export interface TodayAgendaItem {
  /** Stable key `${source}:${date}:${refId}` used for deduplication and tracking in-flight actions. */
  key: string;
  source: TodayAgendaSource;
  date: string;
  refId: string;
  slot: TodayTimeSlot;
  title: string;
  subtitle?: string;
  timeLabel?: string;
  icon: string;
  done: boolean;
  status: HabitLogStatus;
  module: CareModuleId | 'core';
  href: string;
  /** True when the action writes directly to Supabase without an offline queue yet. */
  requiresOnline: boolean;
  /** Present when the item comes from a habit row that supports direct increment/toggle. */
  habit?: Habit;
  /** Present for a meal planned entry. */
  meal?: MealEntry;
  /** Present for a workout planned entry. */
  workout?: WorkoutEntry;
  /** Present for a medication dose. */
  medication?: TodayMedicationDose;
  /** When a planned workout is merged with a linked habit, keep reference so both stay consistent. */
  linkedHabitId?: string;
  quantity?: {
    value: number;
    goal: number;
    unit: string;
    step: number;
  };
}

export interface BuildTodayAgendaInput {
  date: string;
  lang: 'es' | 'en';
  meals: MealEntry[];
  workout: WorkoutEntry | null;
  habits: Habit[];
  habitLogs: HabitLog[];
  medications: TodayMedicationDose[];
  checkinLogged: boolean;
  carePrefs: CarePrefs;
  difficultDay?: boolean;
  hideTodayNumbersDuplicates?: boolean;
  hideNumbers?: boolean;
  derivedSources?: DerivedActivitySources;
}

export interface GroupedAgendaSlot {
  slot: TodayTimeSlot;
  pending: TodayAgendaItem[];
  completed: TodayAgendaItem[];
}

export function currentDaySlot(hour: number = new Date().getHours()): TodayTimeSlot {
  if (hour >= 5 && hour < 12) return 'morning';
  if (hour >= 12 && hour < 19) return 'afternoon';
  return 'evening';
}

export function mealSlotToDaySlot(slot: MealSlot): TodayTimeSlot {
  if (slot === 'breakfast') return 'morning';
  if (slot === 'lunch' || slot === 'snack') return 'afternoon';
  return 'evening';
}

export function timeToDaySlot(hhmm: string | null | undefined): TodayTimeSlot {
  if (!hhmm || !/^\d{1,2}:\d{2}/.test(hhmm)) return 'anytime';
  const hour = Number(hhmm.split(':')[0]);
  if (!Number.isFinite(hour)) return 'anytime';
  if (hour < 12) return 'morning';
  if (hour < 19) return 'afternoon';
  return 'evening';
}

export function agendaKey(source: TodayAgendaSource, date: string, refId: string): string {
  return `${source}:${date}:${refId}`;
}

function habitIcon(habit: Habit): string {
  if (habit.icon) return habit.icon;
  if (habit.type === 'water') return 'water_drop';
  if (habit.type === 'sleep') return 'bedtime';
  if (habit.type === 'mindfulness') return 'spa';
  return 'star';
}

function mealSlotLabel(slot: MealSlot, lang: 'es' | 'en'): string {
  if (lang === 'es') {
    return slot === 'breakfast' ? 'Desayuno' : slot === 'lunch' ? 'Almuerzo' : slot === 'snack' ? 'Merienda' : 'Cena';
  }
  return slot === 'breakfast' ? 'Breakfast' : slot === 'lunch' ? 'Lunch' : slot === 'snack' ? 'Snack' : 'Dinner';
}

/**
 * Derives a single deduplicated agenda for `date`.
 * - Linked workout habits merge with the day's planned workout so the activity shows and counts once.
 * - `water` and `mindfulness` are skipped when `TodayNumbers` already displays their controls.
 * - Hidden or paused modules in `carePrefs` do not generate pending items.
 * - In `difficultDay` mode only essential care items (checkin + medications) remain.
 */
export function buildTodayAgenda(input: BuildTodayAgendaInput): TodayAgendaItem[] {
  const {
    date,
    lang,
    meals,
    workout,
    habits,
    habitLogs,
    medications,
    checkinLogged,
    carePrefs,
    difficultDay = false,
    hideTodayNumbersDuplicates = true,
    hideNumbers = false,
    derivedSources = {},
  } = input;

  const es = lang === 'es';
  const items: TodayAgendaItem[] = [];
  const seenKeys = new Set<string>();
  const push = (item: TodayAgendaItem) => {
    if (seenKeys.has(item.key)) return;
    seenKeys.add(item.key);
    items.push(item);
  };

  // Medications are always delegated to useMedications and never duplicated as habits.
  for (const med of medications) {
    push({
      key: agendaKey('medication', date, `${med.medId}-${med.time}`),
      source: 'medication',
      date,
      refId: `${med.medId}-${med.time}`,
      slot: timeToDaySlot(med.time),
      title: med.name,
      subtitle: med.dose || undefined,
      timeLabel: med.time,
      icon: 'medication',
      done: med.taken,
      status: med.taken ? 'done' : 'pending',
      module: 'core',
      href: '/medications',
      requiresOnline: false,
      medication: med,
    });
  }

  // Daily check-in row.
  push({
    key: agendaKey('checkin', date, 'daily-log'),
    source: 'checkin',
    date,
    refId: 'daily-log',
    slot: difficultDay ? 'anytime' : 'evening',
    title: es ? 'Registro de cómo te sientes' : 'Daily check-in',
    subtitle: checkinLogged
      ? (es ? 'Registrado hoy' : 'Logged today')
      : (es ? 'Ánimo, energía y síntomas' : 'Mood, energy & symptoms'),
    icon: 'edit_note',
    done: checkinLogged,
    status: checkinLogged ? 'done' : 'pending',
    module: 'core',
    href: '/log',
    requiresOnline: false,
  });

  if (difficultDay) {
    return items;
  }

  const nutritionActive = isModuleScheduledOnDate(carePrefs, 'nutrition', date);
  const movementActive = isModuleScheduledOnDate(carePrefs, 'movement', date);
  const habitsActive = isModuleScheduledOnDate(carePrefs, 'habits', date);
  const movementSlot = getModulePrefs(carePrefs, 'movement').slot;
  const habitsSlot = getModulePrefs(carePrefs, 'habits').slot;

  // Planned meals (only when nutrition module is active on this date).
  if (nutritionActive) {
    for (const meal of meals) {
      push({
        key: agendaKey('meal', date, meal.id),
        source: 'meal',
        date,
        refId: meal.id,
        slot: mealSlotToDaySlot(meal.slot),
        title: meal.title,
        subtitle: mealSlotLabel(meal.slot, lang),
        icon: meal.slot === 'breakfast' ? 'free_breakfast' : meal.slot === 'dinner' ? 'soup_kitchen' : 'restaurant',
        done: meal.done,
        status: meal.done ? 'done' : 'pending',
        module: 'nutrition',
        href: '/nutrition',
        requiresOnline: true,
        meal,
      });
    }
  }

  // Identify habits linked to workouts so a planned workout and its linked habit merge into one row.
  const workoutLinkedHabitIds = new Set<string>();
  let primaryWorkoutLinkedHabit: Habit | undefined;

  if (workout && workout.kind !== 'rest' && movementActive) {
    for (const h of habits) {
      if (isHabitArchived(h)) continue;
      if (h.linked_activity_type === 'workout') {
        const matchesSpecific =
          h.linked_activity_id &&
          (h.linked_activity_id === workout.videoId || h.linked_activity_id === workout.id || h.linked_activity_id === workout.kind);
        const matchesGeneral = !h.linked_activity_id;
        if (matchesSpecific || matchesGeneral) {
          workoutLinkedHabitIds.add(h.id);
          if (!primaryWorkoutLinkedHabit) primaryWorkoutLinkedHabit = h;
        }
      }
    }

    const durationText =
      !hideNumbers && workout.durationMinutes
        ? `${workout.durationMinutes} min`
        : undefined;
    const subtitleParts = [
      workout.kind === 'gym' ? (es ? 'Fuerza' : 'Strength') : (es ? 'Sesión guiada' : 'Guided session'),
      durationText,
      primaryWorkoutLinkedHabit ? (es ? 'Vinculado a hábito' : 'Linked habit') : undefined,
    ].filter(Boolean);

    push({
      key: agendaKey('workout', date, workout.id),
      source: 'workout',
      date,
      refId: workout.id,
      slot: movementSlot,
      title: workout.title,
      subtitle: subtitleParts.join(' · ') || undefined,
      icon: 'fitness_center',
      done: workout.done,
      status: workout.done ? 'done' : 'pending',
      module: 'movement',
      href: '/routines',
      requiresOnline: true,
      workout,
      linkedHabitId: primaryWorkoutLinkedHabit?.id,
    });
  } else if (workout && workout.kind === 'rest' && movementActive) {
    push({
      key: agendaKey('workout', date, workout.id),
      source: 'workout',
      date,
      refId: workout.id,
      slot: 'anytime',
      title: workout.title || (es ? 'Día de descanso' : 'Rest day'),
      subtitle: es ? 'Descansar también cuenta' : 'Rest counts too',
      icon: 'bedtime',
      done: true,
      status: 'rest',
      module: 'movement',
      href: '/routines',
      requiresOnline: true,
      workout,
    });
  }

  // Habits (only when habits module is active on this date).
  if (habitsActive || isModuleScheduledOnDate(carePrefs, 'skin', date)) {
    for (const habit of habits) {
      if (habit.linked_activity_type === 'skincare' ? !isModuleScheduledOnDate(carePrefs, 'skin', date) : !habitsActive) continue;
      if (isHabitArchived(habit)) continue;
      if (hideTodayNumbersDuplicates && (habit.type === 'water' || habit.type === 'mindfulness')) continue;
      // Avoid duplicating sleep if handled elsewhere only when linked to sleep? Keep visible unless archived.
      if (workoutLinkedHabitIds.has(habit.id)) continue;
      if (!isHabitScheduledOn(habit, date)) continue;

      const ev = evaluateHabitOnDate(habit, date, habitLogs, derivedSources, date);
      const mode = resolveTrackingMode(habit);
      const slot: TodayTimeSlot = habit.time_of_day ?? habitsSlot ?? 'anytime';
      const unit = habit.unit || (es ? 'veces' : 'times');
      const isQuantity = mode === 'quantity' && ev.goal > 0;

      const subtitle = (() => {
        if (ev.source === 'derived') return es ? 'Automático desde tu registro' : 'Auto from activity log';
        if (hideNumbers) {
          if (ev.status === 'done') return es ? 'Hecho' : 'Done';
          if (ev.status === 'partial') return es ? 'En marcha' : 'In progress';
          if (mode === 'avoid') return es ? 'Confirma si lo lograste' : 'Confirm explicitly';
          return undefined;
        }
        if (mode === 'weekly') {
          return `${ev.weeklyDoneDays ?? 0}/${ev.weeklyTarget ?? 1} ${es ? 'días esta semana' : 'days this week'}`;
        }
        if (isQuantity) {
          return `${ev.value} / ${ev.goal} ${unit}`;
        }
        if (mode === 'routine') return es ? 'Rutina' : 'Routine';
        if (mode === 'avoid') return es ? 'Confirmar' : 'Confirm';
        return undefined;
      })();

      push({
        key: agendaKey('habit', date, habit.id),
        source: 'habit',
        date,
        refId: habit.id,
        slot,
        title: habit.name,
        subtitle,
        icon: habitIcon(habit),
        done: ev.completed || ev.status === 'rest',
        status: ev.status,
        module: 'habits',
        href: '/skincare',
        requiresOnline: false,
        habit,
        quantity: isQuantity
          ? {
              value: ev.value,
              goal: ev.goal,
              unit,
              step: 1,
            }
          : undefined,
      });
    }
  }

  return items;
}

const DEFAULT_SLOT_ORDER: TodayTimeSlot[] = ['morning', 'afternoon', 'evening', 'anytime'];

/**
 * Groups items into morning/afternoon/evening/anytime, placing `currentSlot` first
 * and separating pending vs completed entries inside each slot.
 */
export function groupAgendaBySlot(
  items: TodayAgendaItem[],
  currentSlot: TodayTimeSlot = currentDaySlot(),
): { groups: GroupedAgendaSlot[]; nextItem: TodayAgendaItem | null; completedCount: number; totalCount: number } {
  const orderedSlots: TodayTimeSlot[] = [
    currentSlot,
    ...DEFAULT_SLOT_ORDER.filter((s) => s !== currentSlot),
  ];

  const bySlot = new Map<TodayTimeSlot, TodayAgendaItem[]>();
  for (const s of orderedSlots) bySlot.set(s, []);

  for (const item of items) {
    const bucket = bySlot.get(item.slot) ?? bySlot.get('anytime')!;
    bucket.push(item);
  }

  const groups: GroupedAgendaSlot[] = orderedSlots
    .map((slot) => {
      const list = bySlot.get(slot) ?? [];
      return {
        slot,
        pending: list.filter((i) => !i.done),
        completed: list.filter((i) => i.done),
      };
    })
    .filter((g) => g.pending.length > 0 || g.completed.length > 0);

  const nextItem = groups.find((g) => g.pending.length > 0)?.pending[0] ?? null;
  const completedCount = items.filter((i) => i.done).length;

  return {
    groups,
    nextItem,
    completedCount,
    totalCount: items.length,
  };
}

/** Single-occurrence override for the optional habits layer in WeeklyPlanner. */
export interface HabitOccurrenceOverride {
  habitId: string;
  fromDate: string;
  toDate: string;
}

const OVERRIDES_KEY = 'habit-occurrence-overrides';

export function readWeekHabitOverrides(userId: string | null | undefined): HabitOccurrenceOverride[] {
  if (!userId || typeof window === 'undefined') return [];
  const raw = readUserJson(userId, OVERRIDES_KEY);
  if (!Array.isArray(raw)) return [];
  return raw.filter(
    (x): x is HabitOccurrenceOverride =>
      Boolean(x && typeof x.habitId === 'string' && typeof x.fromDate === 'string' && typeof x.toDate === 'string'),
  );
}

export function applyHabitOccurrenceOverride(
  current: HabitOccurrenceOverride[],
  next: HabitOccurrenceOverride,
): HabitOccurrenceOverride[] {
  const filtered = current.filter(
    (o) => !(o.habitId === next.habitId && o.fromDate === next.fromDate),
  );
  if (next.fromDate === next.toDate) return filtered;
  return [...filtered, next];
}

export function saveWeekHabitOverride(userId: string | null | undefined, next: HabitOccurrenceOverride): HabitOccurrenceOverride[] {
  const updated = applyHabitOccurrenceOverride(readWeekHabitOverrides(userId), next);
  if (userId && typeof window !== 'undefined') {
    writeUserJson(userId, OVERRIDES_KEY, updated);
  }
  return updated;
}

export interface WeekHabitOccurrence {
  habit: Habit;
  /** Date on which the occurrence is currently displayed. */
  date: string;
  /** Original scheduled date (differs from `date` when moved once). */
  originDate: string;
  moved: boolean;
  done: boolean;
  status: HabitLogStatus;
}

/**
 * Builds the week's habit occurrences without copying them into planner meal/workout tables.
 * Respects single-occurrence overrides without modifying the habit's recurrence rule.
 */
export function buildWeekHabitOccurrences(
  habits: Habit[],
  weekDates: string[],
  logs: HabitLog[],
  overrides: HabitOccurrenceOverride[] = [],
  today: string = weekDates[0] ?? '',
): Record<string, WeekHabitOccurrence[]> {
  const result: Record<string, WeekHabitOccurrence[]> = {};
  for (const d of weekDates) result[d] = [];
  const weekSet = new Set(weekDates);

  for (const habit of habits) {
    if (isHabitArchived(habit)) continue;
    for (const date of weekDates) {
      if (!isHabitScheduledOn(habit, date)) continue;
      const override = overrides.find((o) => o.habitId === habit.id && o.fromDate === date);
      const targetDate = override ? override.toDate : date;
      if (!weekSet.has(targetDate)) continue;

      const ev = evaluateHabitOnDate(habit, targetDate, logs, {}, today);
      result[targetDate].push({
        habit,
        date: targetDate,
        originDate: date,
        moved: targetDate !== date,
        done: ev.completed,
        status: ev.status,
      });
    }
  }

  return result;
}
