'use client';
import { useRecordsRevision } from '@/hooks/useRecordsRevision';
import { cacheHabitTypes } from '@/lib/garden/state';
import { readUserJson, writeUserJson } from '@/lib/privacy/userStorage';
import { readHabitLogs } from '@/lib/sync/readRecords';
import { RECORDS_REFRESH_EVENT } from '@/lib/sync/recordEvents';

import { useEffect, useState, useCallback } from 'react';
import { supabase } from '@/lib/supabase';
import { saveHabitLogOffline } from '@/lib/offlineHelpers';
import { syncAll } from '@/hooks/useOfflineSync';
import type { Habit, HabitLog } from '@/types';
import { toISODate } from '@/lib/cycle/cycleEngine';

const DEFAULT_HABITS: Omit<Habit, 'id' | 'user_id'>[] = [
  { name: 'Water Intake', type: 'water', goal: 8, unit: 'glasses', active: true },
  { name: 'Sleep', type: 'sleep', goal: 8, unit: 'hours', active: true },
  { name: 'Mindfulness', type: 'mindfulness', goal: 10, unit: 'minutes', active: true },
];

// Several components mount useHabits at once on the home page. Without this guard each one
// saw an empty table and inserted its own copy of the defaults (duplicated "Water Intake").
const seeding = new Map<string, Promise<Habit[]>>();

function seedDefaults(userId: string): Promise<Habit[]> {
  let pending = seeding.get(userId);
  if (!pending) {
    pending = (async () => {
      const inserts = DEFAULT_HABITS.map((h) => ({ ...h, user_id: userId }));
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

export function useHabits() {
  const recordsRevision = useRecordsRevision();
  const [habits, setHabits] = useState<Habit[]>([]);
  const [todayLogs, setTodayLogs] = useState<HabitLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [weekLogs, setWeekLogs] = useState<HabitLog[]>([]);

  const today = toISODate(new Date());

  const loadData = useCallback(async () => {
    const { data: { session } } = await supabase.auth.getSession();
    const user = session?.user;
    if (!user) { setHabits([]); setTodayLogs([]); setWeekLogs([]); setLoading(false); return; }
    const weekStart = toISODate(new Date(new Date().getFullYear(), new Date().getMonth(), new Date().getDate() - 7));
    try {
      const [habitsRes, weekRes] = await Promise.all([
        supabase.from('habits').select('*').eq('user_id', user.id).eq('active', true).order('created_at'),
        readHabitLogs(user.id, weekStart, today),
      ]);
      if (habitsRes.error) {
        const cached = readUserJson(user.id, 'builtin-habits');
        setHabits(Array.isArray(cached) ? cached.filter(h => h?.user_id === user.id && h.active && typeof h.id === 'string') : []);
      } else {
        let userHabits = (habitsRes.data as Habit[]) ?? [];
        if (userHabits.length === 0) {
          userHabits = await seedDefaults(user.id);
        }
        cacheHabitTypes(user.id, userHabits);
        writeUserJson(user.id, 'builtin-habits', userHabits.filter(h => h.type !== 'custom'));
        setHabits(dedupeBuiltIns(userHabits));
      }
      const merged = weekRes.data;
      setWeekLogs(merged);
      setTodayLogs(merged.filter((l) => l.date === today));
    } finally {
      setLoading(false);
    }
  }, [today]);

  useEffect(() => { loadData(); }, [loadData, recordsRevision]);

  const logHabit = async (habitId: string, value: number, completed: boolean) => {
    const { data: { session } } = await supabase.auth.getSession();
    const user = session?.user;
    if (!user || !habits.some(h => h.user_id === user.id && h.id === habitId)) return;
    await saveHabitLogOffline({ userId: user.id, habitId, date: today, value, completed });
    if (navigator.onLine) await syncAll();
    window.dispatchEvent(new Event(RECORDS_REFRESH_EVENT));
  };

  const addCustomHabit = async (name: string, goal: number, unit: string) => {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) throw new Error('Authentication required');

    const { error } = await supabase.from('habits').insert({
      user_id: user.id,
      name,
      type: 'custom',
      goal,
      unit,
      active: true,
    });
    if (error) throw error;

    await loadData();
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
    const d = new Date();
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

  return { habits, todayLogs, loading, logHabit, addCustomHabit, getLogForHabit, dailyProgress, getStreak, weekLogs };
}
