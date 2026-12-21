import type { SupabaseClient } from '@supabase/supabase-js';

/** True when Supabase/PostgREST reports a column missing from an unapplied migration. */
export function isMissingColumn(err: unknown): boolean {
  const code = (err as { code?: string } | null)?.code;
  return code === '42703' || code === 'PGRST204';
}

/** Returns the current session's user id, or null if signed out or unreadable. */
export async function getSessionUserId(client: SupabaseClient): Promise<string | null> {
  try {
    const { data: { session } } = await client.auth.getSession();
    return session?.user?.id ?? null;
  } catch {
    return null;
  }
}
