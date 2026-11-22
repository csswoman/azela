import type { SupabaseClient } from '@supabase/supabase-js';

export type DeletePhotoResult =
  | { ok: true }
  | { ok: false; reason: 'auth' | 'invalid' | 'storage' | 'db' };

/**
 * Deletes a progress photo: object first, row second. Safe to retry: if the object is
 * already gone the row is still removed; if SQL fails the row stays so the user can retry.
 * Not-found rows count as already deleted.
 */
export async function deleteProgressPhoto(client: SupabaseClient, bucket: string, photoId: string): Promise<DeletePhotoResult> {
  const { data: { session } } = await client.auth.getSession();
  const userId = session?.user?.id;
  if (!userId) return { ok: false, reason: 'auth' };

  const { data: row, error: selError } = await client.from('progress_photos').select('id, path').eq('id', photoId).eq('user_id', userId).maybeSingle();
  if (selError) return { ok: false, reason: 'db' };
  if (!row) return { ok: true };

  const path = String(row.path);
  const slash = path.lastIndexOf('/');
  const dir = path.slice(0, slash);
  if (!path.startsWith(`${userId}/`) || path.split('/').includes('..')) return { ok: false, reason: 'invalid' };

  const store = client.storage.from(bucket);
  const { data: removed, error: rmError } = await store.remove([path]);
  if (rmError) return { ok: false, reason: 'storage' };
  if (!removed?.length) {
    // Storage returns no error both for a missing object and for a denied one: confirm it is really gone.
    const { data: left, error: listError } = await store.list(dir, { search: path.slice(slash + 1) });
    if (listError || left?.some((f) => f.name === path.slice(slash + 1))) return { ok: false, reason: 'storage' };
  }

  const { data: { session: after } } = await client.auth.getSession();
  if (after?.user?.id !== userId) return { ok: false, reason: 'auth' };
  const { data: deleted, error: delError } = await client.from('progress_photos').delete().eq('id', photoId).eq('user_id', userId).select('id');
  if (delError || !deleted?.length) return { ok: false, reason: 'db' };
  return { ok: true };
}
