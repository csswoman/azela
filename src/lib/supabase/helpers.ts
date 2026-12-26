import type { SupabaseClient } from '@supabase/supabase-js';

/** True when Supabase/PostgREST reports a column missing from an unapplied migration. */
export function isMissingColumn(err: unknown): boolean {
  const code = (err as { code?: string } | null)?.code;
  return code === '42703' || code === 'PGRST204';
}

/** True when Supabase/PostgREST reports a missing column, table, or RPC from an unapplied migration. */
export function isSchemaMissingError(err: unknown): boolean {
  const e = err as { code?: string; message?: string } | null;
  const code = String(e?.code ?? '');
  const msg = String(e?.message ?? '').toLowerCase();
  return (
    code === '42703' ||
    code === '42P01' ||
    code === 'PGRST202' ||
    code === 'PGRST204' ||
    code === 'PGRST205' ||
    msg.includes('does not exist') ||
    msg.includes('could not find') ||
    /column|schema cache/i.test(msg)
  );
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
