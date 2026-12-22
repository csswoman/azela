'use client';

import { useRecordsRevision } from '@/hooks/useRecordsRevision';
import { useLocalToday } from '@/hooks/useLocalToday';
import { cacheHabitTypes } from '@/lib/garden/state';
import { readUserJson, writeUserJson } from '@/lib/privacy/userStorage';
import { readHabitLogs } from '@/lib/sync/readRecords';
import { RECORDS_REFRESH_EVENT } from '@/lib/sync/recordEvents';
import { appendGoalHistory, clampHabitValue, isHabitArchived } from '@/lib/habits/habits';

import { useEffect, useState, useCallback } from 'react';
import { supabase } from '@/lib/supabase';
import { saveHabitLogOffline } from '@/lib/offlineHelpers';
import { syncAll } from '@/hooks/useOfflineSync';
import type {
  Habit,
  HabitLinkedActivityRule,
  HabitLinkedActivityType,
  HabitLog,
  HabitLogStatus,
  HabitStepDetail,
  HabitTimeOfDay,
  HabitTrackingMode,
} from '@/types';
import { toISODate } from '@/lib/cycle/cycleEngine';

const DEFAULT_HABITS: Omit<Habit, 'id' | 'user_id'>[] = [
  { name: 'Water Intake', type: 'water', goal: 8, unit: 'glasses', active: true, tracking_mode: 'quantity' },
  { name: 'Sleep', type: 'sleep', goal: 8, unit: 'hours', active: true, tracking_mode: 'quantity' },
  { name: 'Mindfulness', type: 'mindfulness', goal: 10, unit: 'minutes', active: true, tracking_mode: 'quantity' },
];

const HABIT_DEFINITIONS_CACHE_KEY = 'habits-definitions';

// Several components mount useHabits at once on the home page. Without this guard each one
// saw an empty table and inserted its own copy of the defaults (duplicated "Water Intake").
const seeding = new Map<string, Promise<Habit[]>>();

function isMissingColumnError(error: { message?: string } | null | undefined): boolean {
  return Boolean(error && /column|schema cache|does not exist/i.test(error.message ?? ''));
}

async function seedDefaults(userId: string): Promise<Habit[]> {
  let pending = seeding.get(userId);
  if (!pending) {
    pending = (async () => {
      const inserts = DEFAULT_HABITS.map(({ tracking_mode: _mode, ...h }) => ({ ...h, user_id: userId }));
      const { data } = await supabase.from('habits').insert(inserts).select();
      return (data as Habit[]) ?? [];
    })().finally(() => seeding.delete(userId));
    seeding.set(userId, pending);
  }
  return pending;
}

/** Built-in habits (water, sleep, mindfulness) exist once per user; keeps the oldest row of each. */
function dedupeBuiltIns(list: Habit[]): Habit[] {
  const seen = new Set<string>();
  return list.filter((h) => {
    if (h.type === 'custom') return true;
    if (seen.has(h.type)) return false;
    seen.add(h.type);
    return true;
  });
}

export interface HabitCreateInput {
  name: string;
  goal: number;
  unit: string;
  tracking_mode?: HabitTrackingMode;
  icon?: string | null;
  color?: string | null;
  days_of_week?: number[] | null;
  time_of_day?: HabitTimeOfDay | null;
  weekly_target?: number | null;
  scale_labels?: string[] | null;
  effective_from?: string | null;
  linked_activity_type?: HabitLinkedActivityType | null;
  linked_activity_id?: string | null;
  linked_activity_rule?: HabitLinkedActivityRule | null;
}

export type HabitUpdatePatch = Partial<Omit<Habit, 'id' | 'user_id'>>;

export interface LogHabitOptions {
  date?: string;
  status?: HabitLogStatus | null;
  stepDetails?: HabitStepDetail[] | null;
  note?: string | null;
  source?: 'manual' | 'derived' | null;
}

function readCachedHabits(userId: string): Habit[] {
  const full = readUserJson(userId, HABIT_DEFINITIONS_CACHE_KEY);
  if (Array.isArray(full)) {
    return full.filter((h): h is Habit => Boolean(h && h.user_id === userId && typeof h.id === 'string'));
  }
  const legacy = readUserJson(userId, 'builtin-habits');
  return Array.isArray(legacy)
    ? legacy.filter((h): h is Habit => Boolean(h && h.user_id === userId && typeof h.id === 'string'))
    : [];
}

export function useHabits() {
  const recordsRevision = useRecordsRevision();
  const today = useLocalToday();
  const [allHabits, setAllHabits] = useState<Habit[]>([]);
  const [habits, setHabits] = useState<Habit[]>([]);
  const [todayLogs, setTodayLogs] = useState<HabitLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [weekLogs, setWeekLogs] = useState<HabitLog[]>([]);

  const loadData = useCallback(async () => {
    const { data: { session } } = await supabase.auth.getSession();
    const user = session?.user;
    if (!user) {
      setAllHabits([]);
      setHabits([]);
      setTodayLogs([]);
      setWeekLogs([]);
      setLoading(false);
      return;
    }
    const now = new Date(`${today}T12:00:00`);
    const weekStart = toISODate(new Date(now.getFullYear(), now.getMonth(), now.getDate() - 7));
    try {
      const [habitsRes, weekRes] = await Promise.all([
        // Load all rows (active + archived) so archiving every habit never triggers re-seeding defaults.
        supabase.from('habits').select('*').eq('user_id', user.id).order('created_at'),
        readHabitLogs(user.id, weekStart, today),
      ]);
      if (habitsRes.error) {
        const cached = readCachedHabits(user.id);
        setAllHabits(cached);
        setHabits(dedupeBuiltIns(cached.filter((h) => !isHabitArchived(h))));
      } else {
        let userHabits = (habitsRes.data as Habit[]) ?? [];
        if (userHabits.length === 0) {
          userHabits = await seedDefaults(user.id);
        }
        const activeHabits = dedupeBuiltIns(userHabits.filter((h) => !isHabitArchived(h)));
        cacheHabitTypes(user.id, activeHabits);
        writeUserJson(user.id, HABIT_DEFINITIONS_CACHE_KEY, userHabits);
        writeUserJson(user.id, 'builtin-habits', activeHabits.filter((h) => h.type !== 'custom'));
        setAllHabits(userHabits);
        setHabits(activeHabits);
      }
      const merged = weekRes.data;
      setWeekLogs(merged);
      setTodayLogs(merged.filter((l) => l.date === today));
    } finally {
      setLoading(false);
    }
  }, [today]);

  useEffect(() => { loadData(); }, [loadData, recordsRevision]);

  const loadHabitLogsRange = useCallback(async (from: string, to: string): Promise<HabitLog[]> => {
    const { data: { session } } = await supabase.auth.getSession();
    const user = session?.user;
    if (!user) return [];
    const res = await readHabitLogs(user.id, from, to);
    return res.data;
  }, []);

  const logHabit = async (habitId: string, value: number, completed: boolean, opts?: LogHabitOptions) => {
    const { data: { session } } = await supabase.auth.getSession();
    const user = session?.user;
    if (!user || !allHabits.some((h) => h.user_id === user.id && h.id === habitId)) return;
    const targetDate = opts?.date ?? today;
    await saveHabitLogOffline({
      userId: user.id,
      habitId,
      date: targetDate,
      value: clampHabitValue(value),
      completed,
      ...(opts?.status !== undefined ? { status: opts.status } : {}),
      ...(opts?.stepDetails !== undefined ? { stepDetails: opts.stepDetails } : {}),
      ...(opts?.note !== undefined ? { note: opts.note } : {}),
      ...(opts?.source !== undefined ? { source: opts.source } : {}),
    });
    if (navigator.onLine) await syncAll();
    window.dispatchEvent(new Event(RECORDS_REFRESH_EVENT));
  };

  const addHabit = async (input: HabitCreateInput) => {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) throw new Error('Authentication required');

    const effectiveFrom = input.effective_from ?? today;
    const baseRow = {
      user_id: user.id,
      name: input.name,
      type: 'custom' as const,
      goal: clampHabitValue(input.goal),
      unit: input.unit,
      active: true,
    };
    const extendedRow = {
      ...baseRow,
      tracking_mode: input.tracking_mode ?? (input.goal > 1 ? 'quantity' : 'boolean'),
      icon: input.icon ?? null,
      color: input.color ?? null,
      days_of_week: input.days_of_week ?? null,
      time_of_day: input.time_of_day ?? null,
      weekly_target: input.weekly_target ?? null,
      scale_labels: input.scale_labels ?? null,
      effective_from: effectiveFrom,
      goal_history: [{ goal: clampHabitValue(input.goal), weekly_target: input.weekly_target ?? null, effective_from: effectiveFrom }],
      linked_activity_type: input.linked_activity_type ?? null,
      linked_activity_id: input.linked_activity_id ?? null,
      linked_activity_rule: input.linked_activity_rule ?? null,
    };

    let { error } = await supabase.from('habits').insert(extendedRow);
    if (isMissingColumnError(error)) {
      const retry = await supabase.from('habits').insert(baseRow);
      error = retry.error;
    }
    if (error) throw error;

    await loadData();
    window.dispatchEvent(new Event(RECORDS_REFRESH_EVENT));
  };

  const addCustomHabit = async (name: string, goal: number, unit: string) => {
    await addHabit({ name, goal, unit });
  };

  const updateHabit = async (habitId: string, patch: HabitUpdatePatch, effectiveFrom: string = today) => {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) throw new Error('Authentication required');

    const current = allHabits.find((h) => h.id === habitId && h.user_id === user.id);
    const nextPatch: Record<string, unknown> = { ...patch, updated_at: new Date().toISOString() };

    if (current && (patch.goal !== undefined || patch.weekly_target !== undefined)) {
      const nextGoal = patch.goal !== undefined ? clampHabitValue(patch.goal ?? 0) : (current.goal ?? 1);
      const nextWeekly = patch.weekly_target !== undefined ? patch.weekly_target : (current.weekly_target ?? null);
      nextPatch.goal_history = appendGoalHistory(current.goal_history, {
        goal: nextGoal,
        weekly_target: nextWeekly,
        effective_from: effectiveFrom,
      });
      nextPatch.effective_from = effectiveFrom;
    }

    let { error } = await supabase
      .from('habits')
      .update(nextPatch)
      .eq('id', habitId)
      .eq('user_id', user.id);

    if (isMissingColumnError(error)) {
      const basePatch: Record<string, unknown> = {};
      if (patch.name !== undefined) basePatch.name = patch.name;
      if (patch.goal !== undefined) basePatch.goal = patch.goal;
      if (patch.unit !== undefined) basePatch.unit = patch.unit;
      if (patch.active !== undefined) basePatch.active = patch.active;
      const retry = await supabase.from('habits').update(basePatch).eq('id', habitId).eq('user_id', user.id);
      error = retry.error;
    }
    if (error) throw error;

    await loadData();
    window.dispatchEvent(new Event(RECORDS_REFRESH_EVENT));
  };

  const pauseHabit = async (habitId: string, untilDate: string) => {
    await updateHabit(habitId, { paused_until: untilDate });
  };

  const resumeHabit = async (habitId: string) => {
    await updateHabit(habitId, { paused_until: null, active: true, archived_at: null });
  };

  const archiveHabit = async (habitId: string) => {
    await updateHabit(habitId, { active: false, archived_at: new Date().toISOString() });
  };

  const getLogForHabit = (habitId: string): HabitLog | undefined => {
    return todayLogs.find((l) => l.habit_id === habitId);
  };

  const dailyProgress = (() => {
    if (habits.length === 0) return 0;
    const completed = habits.filter((h) => {
      const log = getLogForHabit(h.id);
      return log?.completed;
    }).length;
    return Math.round((completed / habits.length) * 100);
  })();

  const getStreak = (habitId: string): number => {
    const habitWeekLogs = weekLogs
      .filter((l) => l.habit_id === habitId && l.completed)
      .map((l) => l.date)
      .sort()
      .reverse();

    if (habitWeekLogs.length === 0) return 0;

    let streak = 0;
    const d = new Date(`${today}T12:00:00`);
    for (let i = 0; i < 7; i++) {
      const dateStr = toISODate(d);
      if (habitWeekLogs.includes(dateStr)) {
        streak++;
      } else if (i > 0) {
        break;
      }
      d.setDate(d.getDate() - 1);
    }
    return streak;
  };

  return {
    habits,
    allHabits,
    archivedHabits: allHabits.filter((h) => isHabitArchived(h)),
    todayLogs,
    loading,
    today,
    logHabit,
    loadHabitLogsRange,
    addHabit,
    addCustomHabit,
    updateHabit,
    pauseHabit,
    resumeHabit,
    archiveHabit,
    getLogForHabit,
    dailyProgress,
    getStreak,
    weekLogs,
  };
}
