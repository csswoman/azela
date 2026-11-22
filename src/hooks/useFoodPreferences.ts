'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  EMPTY_FOOD_PREFERENCES,
  parseFoodPreferences,
  setFoodState,
  type ActivityLevel,
  type FoodPreferences,
  type FoodState,
  type SunExposure,
} from '@/lib/nutrition/foodPreferences';
import {
  createFoodPreferencesSaver,
  fetchRemoteFoodPreferences,
  saveRemoteFoodPreferences,
} from '@/services/foodPreferencesService';
import { readUserJson, removeLegacyGlobalKeys, writeUserJson } from '@/lib/privacy/userStorage';
import { useAppStore } from '@/stores/appStore';

const STORAGE_NAME = 'food_preferences';
const hasData = (p: FoodPreferences) => p.likes.length + p.avoid.length > 0 || p.sun !== null || p.activity !== null;

/**
 * The user's food tastes and habits. Kept on this device under the account's own key, and in
 * Supabase when signed in (the remote copy wins on load). Nothing loads before auth is resolved,
 * and a response or timer that belongs to a previous account is dropped.
 */
export function useFoodPreferences() {
  const user = useAppStore((s) => s.user);
  const authReady = useAppStore((s) => s.authReady);
  const userId = user?.id ?? null;
  const [prefs, setPrefs] = useState<FoodPreferences>(EMPTY_FOOD_PREFERENCES);
  const [loaded, setLoaded] = useState(false);
  const edited = useRef(false);
  const saver = useRef<ReturnType<typeof createFoodPreferencesSaver> | null>(null);
  // Account whose state is on screen; an edit from a stale closure of another account is ignored.
  const live = useRef<string | null | undefined>(undefined);

  useEffect(() => {
    if (!authReady) return;
    let cancelled = false;
    edited.current = false;
    live.current = userId;
    removeLegacyGlobalKeys();
    const local = parseFoodPreferences(readUserJson(userId, STORAGE_NAME));
    setPrefs(local);
    setLoaded(true);
    const mySaver = userId ? createFoodPreferencesSaver(userId) : null;
    saver.current = mySaver;
    if (userId) {
      fetchRemoteFoodPreferences(userId)
        .then((remote) => {
          if (cancelled || edited.current) return;
          if (remote) {
            setPrefs(remote);
            writeUserJson(userId, STORAGE_NAME, remote);
          } else if (hasData(local)) {
            // This account's own copy (made offline or before the account existed); the read succeeded, so nothing is overwritten.
            saveRemoteFoodPreferences(userId, local).catch(() => undefined);
          }
        })
        .catch(() => {
          // Offline or read error: keep the local copy and upload nothing.
        });
    }
    return () => {
      cancelled = true;
      // Leaving the page sends a waiting edit; an account switch finds no session for it and sends nothing.
      mySaver?.flush();
      if (saver.current === mySaver) saver.current = null;
      live.current = undefined;
      setPrefs(EMPTY_FOOD_PREFERENCES);
      setLoaded(false);
    };
  }, [authReady, userId]);

  const update = useCallback((updater: (prev: FoodPreferences) => FoodPreferences) => {
    if (!authReady || live.current !== userId) return;
    edited.current = true;
    setPrefs((prev) => {
      const next = updater(prev);
      writeUserJson(userId, STORAGE_NAME, next);
      saver.current?.schedule(next);
      return next;
    });
  }, [authReady, userId]);
  const setFood = useCallback(
    (entry: string, state: FoodState) => update((p) => setFoodState(p, entry, state)),
    [update]
  );
  const setSun = useCallback((sun: SunExposure | null) => update((p) => ({ ...p, sun })), [update]);
  const setActivity = useCallback((activity: ActivityLevel | null) => update((p) => ({ ...p, activity })), [update]);
  const clearFoods = useCallback(() => update((p) => ({ ...p, likes: [], avoid: [] })), [update]);
  return { prefs, loaded, setFood, setSun, setActivity, clearFoods };
}
