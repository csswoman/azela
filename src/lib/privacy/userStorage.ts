/**
 * Browser storage that belongs to one account. Keys carry the owner's id, so an account never
 * reads another one's values, and sign-out can find and remove every personal key.
 * Every new personal localStorage key must be built here (or listed below) so cleanup covers it.
 */
export interface KeyStore {
  readonly length: number;
  key(i: number): string | null;
  getItem(k: string): string | null;
  setItem(k: string, v: string): void;
  removeItem(k: string): void;
}

/** Account-owned keys: `cs:u:<userId>:<name>`. Removed on sign-out. */
const ACCOUNT_PREFIX = 'cs:u:';
/** Guest keys: `cs:g:<name>`. Not account data, so sign-out keeps them. */
const GUEST_PREFIX = 'cs:g:';

export const userKey = (userId: string | null, name: string) =>
  userId ? `${ACCOUNT_PREFIX}${userId}:${name}` : `${GUEST_PREFIX}${name}`;

/** Old global keys whose owner is unknown. They are deleted, never assigned to whoever is signed in. */
export const LEGACY_GLOBAL_KEYS = [
  'cycle_sync_food_preferences',
  'pmos_configured_symptoms',
  'cycle_sync_display_prefs',
  'cyclesync.routineBuilder.draft.v1',
  // Body values, meal settings, questionnaire answers and per-person UI state, formerly shared by every account on the device.
  'cycle_sync_first_meal_time',
  'cycle_sync_meals_per_day',
  'cycle_sync_user_height_cm',
  'cycle_sync_user_weight_kg',
  'cs_onboarding_answers',
  'cs_profile_nudge_dismissed',
  'cycle_sync_scoff_skipped',
];

/**
 * Old recipe keys. The custom list tags each recipe with its owner, so `migrateLegacyRecipes` moves
 * those to the right account (or guest); the favorites map has no owner and is dropped. Both are
 * wiped on sign-out.
 */
export const LEGACY_RECIPE_KEYS = {
  custom: 'cycle_sync_local_custom_recipes',
  state: 'cycle_sync_local_recipe_state',
};

/** Old recipe keys are removed with the rest on sign-out. */
const DEVICE_PERSONAL_KEYS = [LEGACY_RECIPE_KEYS.custom, LEGACY_RECIPE_KEYS.state];
/** Key families that already include the owner id. */
const PERSONAL_PREFIXES = [ACCOUNT_PREFIX, 'cyclesync.bodyGoals.', 'azela:movement-prefs:v1:', 'azela:visit-continuity:', 'med-notified:', 'articles:'];

// Theme, language and the device PIN (cycle_sync_pin_lock) are device settings: never touched here.

const defaultStore = (): KeyStore | undefined => {
  try { return globalThis.localStorage; } catch { return undefined; }
};

const keysOf = (s: KeyStore) => Array.from({ length: s.length }, (_, i) => s.key(i)).filter((k): k is string => k !== null);

/** Removes every known personal key. Blocked storage is a no-op. */
export function clearPersonalKeys(store: KeyStore | undefined = defaultStore()): void {
  if (!store) return;
  try {
    const doomed = keysOf(store).filter((k) => PERSONAL_PREFIXES.some((p) => k.startsWith(p)));
    [...doomed, ...LEGACY_GLOBAL_KEYS, ...DEVICE_PERSONAL_KEYS].forEach((k) => store.removeItem(k));
  } catch {
    // Storage blocked: nothing stored there either.
  }
}

/**
 * Deletes the keys of every account other than `userId` (null keeps only guest and device keys).
 * Covers a session that ended without a sign-out event (expired while the app was closed), so the
 * previous person's data does not stay on the device once someone else signs in.
 */
export function pruneOtherAccountKeys(userId: string | null, store: KeyStore | undefined = defaultStore()): void {
  if (!store) return;
  try {
    const mine = userId
      ? [`${ACCOUNT_PREFIX}${userId}:`, `cyclesync.bodyGoals.${userId}`, `azela:movement-prefs:v1:${userId}`, `azela:visit-continuity:${userId}`]
      : [];
    keysOf(store)
      .filter((k) => PERSONAL_PREFIXES.some((p) => k.startsWith(p)) && !mine.some((m) => k.startsWith(m)))
      .forEach((k) => store.removeItem(k));
  } catch {
    // Storage blocked.
  }
}

/** Deletes old global keys of unknown owner. */
export function removeLegacyGlobalKeys(store: KeyStore | undefined = defaultStore()): void {
  try { LEGACY_GLOBAL_KEYS.forEach((k) => store?.removeItem(k)); } catch { /* storage blocked */ }
}

export function readUserJson(userId: string | null, name: string, store: KeyStore | undefined = defaultStore()): unknown {
  try {
    const raw = store?.getItem(userKey(userId, name));
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function writeUserJson(userId: string | null, name: string, value: unknown, store: KeyStore | undefined = defaultStore()): void {
  try { store?.setItem(userKey(userId, name), JSON.stringify(value)); } catch { /* storage full or blocked */ }
}

/** Envelopes (plan 005) of `userId` whose last edit the server has not confirmed. */
export function countDirtyEnvelopes(userId: string, store: KeyStore | undefined = defaultStore()): number {
  if (!store) return 0;
  try {
    const prefix = `${ACCOUNT_PREFIX}${userId}:`;
    return keysOf(store).filter((k) => {
      if (!k.startsWith(prefix)) return false;
      const v = JSON.parse(store.getItem(k) ?? 'null');
      return v?.owner === userId && v?.dirty === true;
    }).length;
  } catch {
    return 0;
  }
}
