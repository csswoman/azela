'use client';
import { validCalorieGoal } from '@/lib/body/goals';
import { useCallback, useEffect, useRef, useState } from 'react';
import { supabase } from '@/lib/supabase';
import { createConfigSync, listenForRetry } from '@/lib/sync/configSync';
import { clearSyncStatus, publishSyncStatus } from '@/lib/sync/syncStatus';
import { readUserJson, writeUserJson } from '@/lib/privacy/userStorage';
import { fetchConfigRow, saveConfigRow } from '@/services/cycleConfigService';
import { useAppStore } from '@/stores/appStore';

export interface BodyProfile {
  heightCm: number | null;
  startWeightKg: number | null;
  /** YYYY-MM-DD */
  startDate: string | null;
  /** How the day's protein is split in /nutrition. */
  mealsPerDay: 3 | 4 | null;
  /** HH:MM */
  firstMealTime: string | null;
  /** Goal weight the user wants to reach. */
  goalWeightKg: number | null;
  calorieGoal?: number | null;
  /** Habit goals (keys from lib/body/goals). */
  focusHabits: string[];
}

const EMPTY: BodyProfile = {
  heightCm: null, startWeightKg: null, startDate: null, mealsPerDay: null, firstMealTime: null,
  goalWeightKg: null, calorieGoal: null, focusHabits: [],
};

const isMissingColumn = (err: { code?: string } | null) => err?.code === '42703' || err?.code === 'PGRST204';

const num = (v: unknown): number | null => {
  const n = Number(v);
  return v != null && Number.isFinite(n) && n > 0 ? n : null;
};

const BODY_COLUMNS = 'height_cm, start_weight_kg, start_date';
const MEAL_COLUMNS = 'meals_per_day, first_meal_time';
const GOAL_COLUMNS = 'goal_weight_kg, focus_habits';

/** Goals are also kept on the device so they survive a reload before the goals migration is applied. */
type LocalGoals = Pick<BodyProfile, 'goalWeightKg' | 'focusHabits'>;
const goalsKey = (userId: string) => `cyclesync.bodyGoals.${userId}`;

function readLocalGoals(userId: string): Partial<LocalGoals> {
  try {
    const raw = localStorage.getItem(goalsKey(userId));
    if (!raw) return {};
    const v = JSON.parse(raw) as Partial<LocalGoals>;
    return {
      ...(num(v.goalWeightKg) != null && { goalWeightKg: num(v.goalWeightKg) }),
      ...(Array.isArray(v.focusHabits) && { focusHabits: v.focusHabits.filter((h): h is string => typeof h === 'string') }),
    };
  } catch {
    return {};
  }
}

function writeLocalGoals(userId: string, patch: Partial<BodyProfile>) {
  if (!('goalWeightKg' in patch) && !('focusHabits' in patch)) return;
  try {
    const next: Partial<LocalGoals> = { ...readLocalGoals(userId) };
    if ('goalWeightKg' in patch) next.goalWeightKg = patch.goalWeightKg ?? null;
    if ('focusHabits' in patch) next.focusHabits = patch.focusHabits ?? [];
    localStorage.setItem(goalsKey(userId), JSON.stringify(next));
  } catch {
    // Storage blocked: the database copy is all there is.
  }
}

const STORAGE_NAME = 'body_profile';
const TIME = /^\d{2}:\d{2}$/;

/** Reads whatever shape came from storage or the database (`cycle_config` columns or a stored profile). */
function parseProfile(raw: unknown, local: Partial<LocalGoals> = {}): BodyProfile {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const pick = (camel: string, snake: string) => (camel in o ? o[camel] : o[snake]);
  const meals = Number(pick('mealsPerDay', 'meals_per_day'));
  const time = pick('firstMealTime', 'first_meal_time');
  const date = pick('startDate', 'start_date');
  const calorieGoal = pick('calorieGoal', 'calorie_goal');
  const habits = pick('focusHabits', 'focus_habits');
  return {
    heightCm: num(pick('heightCm', 'height_cm')),
    startWeightKg: num(pick('startWeightKg', 'start_weight_kg')),
    startDate: typeof date === 'string' ? date : null,
    mealsPerDay: meals === 3 || meals === 4 ? meals : null,
    firstMealTime: typeof time === 'string' && TIME.test(time) ? time : null,
    // Database first; the device copy covers a missing goals migration or a save that failed.
    goalWeightKg: num(pick('goalWeightKg', 'goal_weight_kg')) ?? local.goalWeightKg ?? null,
    calorieGoal: validCalorieGoal(calorieGoal) ? calorieGoal : null,
    focusHabits: Array.isArray(habits) && habits.length > 0 ? habits.filter((h): h is string => typeof h === 'string') : local.focusHabits ?? [],
  };
}

const toColumns = (p: BodyProfile, level: number): Record<string, unknown> => ({
  height_cm: p.heightCm, start_weight_kg: p.startWeightKg, start_date: p.startDate,
  ...(level >= 1 && { meals_per_day: p.mealsPerDay, first_meal_time: p.firstMealTime }),
  ...(level >= 2 && { goal_weight_kg: p.goalWeightKg, focus_habits: p.focusHabits }),
  ...(level >= 3 && { calorie_goal: p.calorieGoal ?? null }),
});

/**
 * Height, starting weight and meal settings, stored on `cycle_config` and kept on this device.
 * An edit made offline stays "unsynced", is retried, and is merged with the remote copy on load (plan 005).
 * `available` is false when the body migration is not applied yet; the page then
 * keeps working with local values only. Meal and goal columns need later migrations and
 * are skipped silently without them.
 */
export function useBodyProfile() {
  const [profile, setProfile] = useState<BodyProfile>(EMPTY);
  const [loading, setLoading] = useState(true);
  const [available, setAvailable] = useState(true);
  const [signedIn, setSignedIn] = useState(false);
  const userId = useAppStore((s) => s.user?.id ?? null);
  const authReady = useAppStore((s) => s.authReady);
  const live = useRef<string | null | undefined>(undefined);
  const current = useRef<BodyProfile>(EMPTY);
  const engine = useRef<ReturnType<typeof createConfigSync<BodyProfile>> | null>(null);
  const show = useCallback((v: BodyProfile) => { current.current = v; setProfile(v); }, []);
  useEffect(() => {
    if (!authReady) return;
    live.current = userId;
    let isLive = true;
    // A previous account's profile never shows while this one loads.
    show(EMPTY);
    setSignedIn(false);
    setAvailable(true);
    setLoading(true);
    if (!userId) { setLoading(false); return () => { isLive = false; live.current = undefined; }; }
    const goals = readLocalGoals(userId);
    const stored = readUserJson(userId, STORAGE_NAME);
    show(stored ? parseProfile(stored, goals) : parseProfile(null, goals));
    const columns = [`${BODY_COLUMNS}, ${MEAL_COLUMNS}, ${GOAL_COLUMNS}, calorie_goal`, `${BODY_COLUMNS}, ${MEAL_COLUMNS}, ${GOAL_COLUMNS}`, `${BODY_COLUMNS}, ${MEAL_COLUMNS}`, BODY_COLUMNS];
    const s = createConfigSync<BodyProfile>({
      userId,
      name: STORAGE_NAME,
      empty: EMPTY,
      getLocal: () => current.current,
      setLocal: (v) => { writeUserJson(userId, STORAGE_NAME, v); if (isLive) show(v); },
      fetch: async () => {
        let last: unknown;
        for (const cols of columns) {
          try {
            const r = await fetchConfigRow(userId, cols);
            if (isLive) setAvailable(true);
            if (!r) return null;
            const value = parseProfile(r.row, goals);
            if (!cols.includes('calorie_goal')) value.calorieGoal = current.current.calorieGoal ?? null;
            return { value, updatedAt: r.updatedAt };
          } catch (e) {
            last = e;
            if (!isMissingColumn(e as { code?: string })) throw e;
          }
        }
        if (isLive) setAvailable(false);
        throw last;
      },
      push: async (value, baseAt) => {
        let r = await saveConfigRow(userId, toColumns(value, 3), baseAt);
        // Meal and goal columns come from later migrations: a missing one must not hide the body profile.
        for (const level of [2, 1, 0]) {
          if (r.status !== 'failed' || !isMissingColumn(r.error ?? null)) break;
          r = await saveConfigRow(userId, toColumns(value, level), baseAt);
        }
        if (r.status === 'failed') console.warn('body profile not saved:', r.error?.message);
        return r;
      },
      isLive: () => isLive && live.current === userId,
      onState: (st) => publishSyncStatus(STORAGE_NAME, { ...st, resolve: (c) => s.resolve(c) }),
    });
    engine.current = s;
    (async () => {
      try {
        const { data: { session } } = await supabase.auth.getSession();
        if (session?.user?.id !== userId) return;
        if (isLive) setSignedIn(true);
        await s.sync();
      } catch {
        // Offline: keep local values.
      } finally {
        if (isLive) setLoading(false);
      }
    })();
    const stopRetry = listenForRetry(() => void s.sync());
    return () => {
      isLive = false;
      stopRetry();
      s.flush();
      s.dispose();
      clearSyncStatus(STORAGE_NAME);
      engine.current = null;
      live.current = undefined;
    };
  }, [authReady, userId, show]);
  const save = useCallback(async (patch: Partial<BodyProfile>): Promise<boolean> => {
    if (!authReady || !userId || live.current !== userId || !engine.current) return false;
    if (patch.calorieGoal != null && !validCalorieGoal(patch.calorieGoal)) return false;
    const next = { ...current.current, ...patch };
    show(next);
    writeUserJson(userId, STORAGE_NAME, next);
    writeLocalGoals(userId, patch);
    engine.current.edited();
    return true;
  }, [authReady, userId, show]);
  return { profile, loading, available, signedIn, save };
}
