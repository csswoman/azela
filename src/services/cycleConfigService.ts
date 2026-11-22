import { supabase } from '@/lib/supabase';
import type { SaveResult } from '@/lib/sync/configSync';

async function currentUserId(): Promise<string | null> {
  try {
    const { data: { session } } = await supabase.auth.getSession();
    return session?.user?.id ?? null;
  } catch {
    return null;
  }
}

/**
 * Reads `columns` and `updated_at` of the user's `cycle_config` row, or null when there is no row.
 * Throws when the read fails or the session is no longer `userId`'s, so a failure is never taken for "no row".
 */
export async function fetchConfigRow(userId: string, columns: string): Promise<{ row: Record<string, unknown>; updatedAt: string | null } | null> {
  if ((await currentUserId()) !== userId) throw new Error('session changed');
  const { data, error } = await supabase.from('cycle_config').select(`${columns}, updated_at`).eq('user_id', userId).maybeSingle();
  if (error) throw error;
  if (!data) return null;
  const row = data as unknown as Record<string, unknown>;
  return { row, updatedAt: typeof row.updated_at === 'string' ? row.updated_at : null };
}

/**
 * Writes `values` to the user's `cycle_config` row only if it is still at `baseAt` (the server's
 * `updated_at`; null means "no row yet"). 'stale' means someone else wrote first.
 */
export async function saveConfigRow(userId: string, values: Record<string, unknown>, baseAt: string | null): Promise<SaveResult & { error?: { code?: string; message?: string } }> {
  if ((await currentUserId()) !== userId) return { status: 'failed' };
  const table = supabase.from('cycle_config');
  if (baseAt) {
    const { data, error } = await table.update(values).eq('user_id', userId).eq('updated_at', baseAt).select('updated_at');
    if (error) return { status: 'failed', error };
    return data?.length ? { status: 'saved', updatedAt: data[0].updated_at } : { status: 'stale' };
  }
  const { data, error } = await table.insert({ user_id: userId, ...values }).select('updated_at').single();
  if (error) return error.code === '23505' ? { status: 'stale' } : { status: 'failed', error };
  return { status: 'saved', updatedAt: data.updated_at };
}
