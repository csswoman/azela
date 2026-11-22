import { supabase } from '@/lib/supabase';
import { parseFoodPreferences, type FoodPreferences } from '@/lib/nutrition/foodPreferences';

async function currentUserId(): Promise<string | null> {
  try {
    const { data: { session } } = await supabase.auth.getSession();
    return session?.user?.id ?? null;
  } catch {
    return null;
  }
}

/**
 * The saved preferences of `userId`, or null when none are saved yet.
 * Throws when the read fails or the session is no longer that user's, so a failure is never taken for "no preferences".
 */
export async function fetchRemoteFoodPreferences(userId: string): Promise<{ value: FoodPreferences; updatedAt: string | null } | null> {
  if ((await currentUserId()) !== userId) throw new Error('session changed');
  const { data, error } = await supabase
    .from('user_food_preferences')
    .select('likes, avoid, sun, activity, updated_at')
    .eq('user_id', userId)
    .maybeSingle();
  if (error) throw error;
  return data ? { value: parseFoodPreferences(data), updatedAt: typeof data.updated_at === 'string' ? data.updated_at : null } : null;
}

export type SaveResult = { status: 'saved'; updatedAt: string } | { status: 'stale' } | { status: 'failed' };

/**
 * Saves `prefs` for `userId` only if the row is still the one the caller last saw (`baseAt`, the
 * server's `updated_at`; null means "no row yet"). The server sets `updated_at` (trigger), so
 * 'stale' means someone else wrote first and the caller must re-read. 'failed' covers a session
 * that belongs to someone else and write errors; the edit then stays unsynced.
 */
export async function saveRemoteFoodPreferences(userId: string, prefs: FoodPreferences, baseAt: string | null): Promise<SaveResult> {
  if ((await currentUserId()) !== userId) return { status: 'failed' };
  const row = { likes: prefs.likes, avoid: prefs.avoid, sun: prefs.sun, activity: prefs.activity };
  const table = supabase.from('user_food_preferences');
  if (baseAt) {
    const { data, error } = await table.update(row).eq('user_id', userId).eq('updated_at', baseAt).select('updated_at');
    if (error) {
      console.warn('Could not save food preferences:', error);
      return { status: 'failed' };
    }
    return data?.length ? { status: 'saved', updatedAt: data[0].updated_at } : { status: 'stale' };
  }
  const { data, error } = await table.insert({ user_id: userId, ...row }).select('updated_at').single();
  if (error) {
    if (error.code === '23505') return { status: 'stale' }; // a row appeared since the last read
    console.warn('Could not save food preferences:', error);
    return { status: 'failed' };
  }
  return { status: 'saved', updatedAt: data.updated_at };
}
/** Debounced saver bound to one user: a timer created for A can never write as B. */
export function createFoodPreferencesSaver(
  userId: string,
  delayMs = 600,
  getBaseAt: () => string | null = () => null,
  onResult?: (sent: FoodPreferences, result: SaveResult) => void,
) {
  let timer: ReturnType<typeof setTimeout> | null = null;
  let pending: FoodPreferences | null = null;
  const send = () => {
    const p = pending;
    pending = null;
    timer = null;
    if (p) saveRemoteFoodPreferences(userId, p, getBaseAt()).then((r) => onResult?.(p, r), () => onResult?.(p, { status: 'failed' }));
  };
  return {
    schedule(prefs: FoodPreferences) {
      pending = prefs;
      if (timer) clearTimeout(timer);
      timer = setTimeout(send, delayMs);
    },
    /** Sends a waiting edit now (leaving the page). */
    flush() {
      if (timer) clearTimeout(timer);
      send();
    },
    /** Drops a waiting edit (identity changed). */
    cancel() {
      if (timer) clearTimeout(timer);
      timer = null;
      pending = null;
    },
  };
}
