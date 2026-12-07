'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  EMPTY_FOOD_PREFERENCES,
  parseFoodPreferences,
  setAllergy,
  setFoodState,
  type ActivityLevel,
  type FoodPreferences,
  type FoodState,
  type SunExposure,
} from '@/lib/nutrition/foodPreferences';
import {
  createFoodPreferencesSaver,
  fetchRemoteFoodPreferences,
} from '@/services/foodPreferencesService';
import { readUserJson, removeLegacyGlobalKeys, writeUserJson } from '@/lib/privacy/userStorage';
import { decideOnLoad, parseEnvelope, type Envelope, type FoodConflict } from '@/lib/sync/foodMerge';
import { useAppStore } from '@/stores/appStore';
const STORAGE_NAME = 'food_preferences';
const hasData = (p: FoodPreferences) =>
  p.likes.length + p.avoid.length + (p.allergies?.length ?? 0) > 0 || p.sun !== null || p.activity !== null;
const same = (a: FoodPreferences, b: FoodPreferences) => JSON.stringify(a) === JSON.stringify(b);
interface OpenConflict { conflicts: FoodConflict[]; remote: { value: FoodPreferences; updatedAt: string | null } }
/**
 * The user's food tastes and habits. Kept on this device under the account's own key (as an envelope
 * that remembers whether the server confirmed the last edit), and in Supabase when signed in.
 * An edit that could not be uploaded stays "dirty" and is retried; on load it is merged with the
 * remote copy, or shown as a conflict when both sides changed the same thing (plan 005).
 * Nothing loads before auth is resolved, and a response or timer of a previous account is dropped.
 */
export function useFoodPreferences() {
  const user = useAppStore((s) => s.user);
  const authReady = useAppStore((s) => s.authReady);
  const userId = user?.id ?? null;
  const [prefs, setPrefs] = useState<FoodPreferences>(EMPTY_FOOD_PREFERENCES);
  const [loaded, setLoaded] = useState(false);
  const [unsynced, setUnsynced] = useState(false);
  const [conflict, setConflict] = useState<OpenConflict | null>(null);
  const current = useRef<FoodPreferences>(EMPTY_FOOD_PREFERENCES);
  const env = useRef<Envelope<FoodPreferences> | null>(null);
  const conflictRef = useRef<OpenConflict | null>(null);
  const syncAgain = useRef<(() => void) | null>(null);
  const saver = useRef<ReturnType<typeof createFoodPreferencesSaver> | null>(null);
  // Account whose state is on screen; an edit from a stale closure of another account is ignored.
  const live = useRef<string | null | undefined>(undefined);
  const show = useCallback((v: FoodPreferences) => {
    current.current = v;
    setPrefs(v);
  }, []);
  const store = useCallback((e: Envelope<FoodPreferences>) => {
    env.current = e;
    writeUserJson(e.owner, STORAGE_NAME, e);
    setUnsynced(e.dirty);
  }, []);
  /** Sends the envelope's value now; the saver's result clears `dirty` only if the server confirmed. */
  const upload = useCallback((e: Envelope<FoodPreferences>) => {
    store({ ...e, dirty: true });
    saver.current?.schedule(e.value);
    saver.current?.flush();
  }, [store]);
  useEffect(() => {
    if (!authReady) return;
    let cancelled = false;
    live.current = userId;
    removeLegacyGlobalKeys();
    const raw = readUserJson(userId, STORAGE_NAME);
    const localEnv = userId
      ? parseEnvelope(raw, userId, parseFoodPreferences) ??
        { owner: userId, value: EMPTY_FOOD_PREFERENCES, base: null, baseAt: null, dirty: false, editedAt: '' }
      : null;
    env.current = localEnv;
    conflictRef.current = null;
    setConflict(null);
    setUnsynced(localEnv?.dirty ?? false);
    show(localEnv ? localEnv.value : parseFoodPreferences(raw));
    setLoaded(true);
    let staleRun = 0; // caps the re-read loop if the server keeps rejecting the condition
    const mySaver = userId
      ? createFoodPreferencesSaver(userId, 600, () => env.current?.baseAt ?? null, (sent, result) => {
          const e = env.current;
          if (cancelled || !e) return;
          // Someone else wrote first: read again and apply the load rule. A failure leaves the edit dirty for the next retry.
          if (result.status === 'stale') { if (++staleRun <= 3) syncAgain.current?.(); return; }
          staleRun = 0;
          if (result.status === 'saved') store({ ...e, base: sent, baseAt: result.updatedAt, dirty: !same(e.value, sent) });
        })
      : null;
    saver.current = mySaver;
    const sync = () => {
      if (!userId || cancelled || conflictRef.current) return;
      fetchRemoteFoodPreferences(userId)
        .then((remote) => {
          const e = env.current;
          if (cancelled || !e) return;
          // A copy made before envelopes (or before the account existed) uploads when the account has no row.
          const d = !remote && !e.baseAt && !e.dirty && hasData(e.value)
            ? ({ action: 'push-local' } as const)
            : decideOnLoad(e, remote);
          if (d.action === 'accept-remote') {
            if (!remote) return;
            show(remote.value);
            store({ ...e, value: remote.value, base: remote.value, baseAt: remote.updatedAt, dirty: false });
          } else if (d.action === 'push-local') {
            upload({ ...e, baseAt: remote ? e.baseAt : null }); // no row on the server: insert, not update
          } else if (d.action === 'push-merged') {
            show(d.value);
            upload({ ...e, value: d.value, base: remote?.value ?? e.base, baseAt: remote?.updatedAt ?? null });
          } else if (remote) {
            conflictRef.current = { conflicts: d.conflicts, remote };
            setConflict(conflictRef.current);
          }
        })
        .catch(() => {
          // Offline or read error: keep the local copy, dirty or not, and try again later.
        });
    };
    syncAgain.current = sync;
    sync();
    const retry = () => {
      if (env.current?.dirty && (typeof document === 'undefined' || document.visibilityState !== 'hidden')) sync();
    };
    globalThis.addEventListener?.('online', retry);
    globalThis.document?.addEventListener?.('visibilitychange', retry);
    return () => {
      cancelled = true;
      globalThis.removeEventListener?.('online', retry);
      globalThis.document?.removeEventListener?.('visibilitychange', retry);
      // Leaving the page sends a waiting edit; an account switch finds no session for it and sends nothing.
      mySaver?.flush();
      if (saver.current === mySaver) saver.current = null;
      live.current = undefined;
      syncAgain.current = null;
      env.current = null;
      conflictRef.current = null;
      show(EMPTY_FOOD_PREFERENCES);
      setConflict(null);
      setUnsynced(false);
      setLoaded(false);
    };
  }, [authReady, userId, show, store, upload]);
  const update = useCallback((updater: (prev: FoodPreferences) => FoodPreferences) => {
    if (!authReady || live.current !== userId) return;
    const next = updater(current.current);
    show(next);
    if (env.current) {
      store({ ...env.current, value: next, dirty: true, editedAt: new Date().toISOString() });
      // While a conflict is open nothing is uploaded: the choice comes first.
      if (!conflictRef.current) saver.current?.schedule(next);
    } else {
      writeUserJson(userId, STORAGE_NAME, next);
    }
  }, [authReady, userId, show, store]);
  /** 'local' keeps this device's values and uploads them; 'remote' takes the saved ones. */
  const resolveConflict = useCallback((choice: 'local' | 'remote') => {
    const c = conflictRef.current;
    const e = env.current;
    if (!c || !e) return;
    conflictRef.current = null;
    setConflict(null);
    const base = { ...e, base: c.remote.value, baseAt: c.remote.updatedAt };
    if (choice === 'remote') {
      show(c.remote.value);
      store({ ...base, value: c.remote.value, dirty: false });
    } else {
      upload(base);
    }
  }, [show, store, upload]);
  const setFood = useCallback(
    (entry: string, state: FoodState) => update((p) => setFoodState(p, entry, state)),
    [update]
  );
  const toggleAllergy = useCallback(
    (entry: string, active?: boolean) =>
      update((p) => setAllergy(p, entry, active ?? !(p.allergies ?? []).includes(entry.trim().slice(0, 40)))),
    [update]
  );
  const setSun = useCallback((sun: SunExposure | null) => update((p) => ({ ...p, sun })), [update]);
  const setActivity = useCallback((activity: ActivityLevel | null) => update((p) => ({ ...p, activity })), [update]);
  const clearFoods = useCallback(() => update((p) => ({ ...p, likes: [], avoid: [] })), [update]);
  return { prefs, loaded, unsynced, conflict, resolveConflict, setFood, setAllergy: toggleAllergy, setSun, setActivity, clearFoods };
}
