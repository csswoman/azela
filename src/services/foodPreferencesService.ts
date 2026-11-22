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
export async function fetchRemoteFoodPreferences(userId: string): Promise<FoodPreferences | null> {
  if ((await currentUserId()) !== userId) throw new Error('session changed');
  const { data, error } = await supabase
    .from('user_food_preferences')
    .select('likes, avoid, sun, activity')
    .eq('user_id', userId)
    .maybeSingle();
  if (error) throw error;
  return data ? parseFoodPreferences(data) : null;
}

/** Saves `prefs` for `userId`. Does nothing if the current session belongs to someone else. */
export async function saveRemoteFoodPreferences(userId: string, prefs: FoodPreferences): Promise<void> {
  if ((await currentUserId()) !== userId) return;
  const { error } = await supabase.from('user_food_preferences').upsert(
    {
      user_id: userId,
      likes: prefs.likes,
      avoid: prefs.avoid,
      sun: prefs.sun,
      activity: prefs.activity,
      updated_at: new Date().toISOString(),
    },
    { onConflict: 'user_id' }
  );
  if (error) console.warn('Could not save food preferences:', error);
}

/** Debounced saver bound to one user: a timer created for A can never write as B. */
export function createFoodPreferencesSaver(userId: string, delayMs = 600) {
  let timer: ReturnType<typeof setTimeout> | null = null;
  let pending: FoodPreferences | null = null;
  const send = () => {
    const p = pending;
    pending = null;
    timer = null;
    if (p) saveRemoteFoodPreferences(userId, p).catch(() => undefined);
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
