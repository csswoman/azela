import type { SupabaseClient } from '@supabase/supabase-js';
import { ownedPhotoPath, PHOTO_AREAS, PHOTO_VIEWS, PROGRESS_PHOTO_BUCKET, type PhotoArea, type PhotoView } from '@/lib/photos/progress';
import { toISODate } from '@/lib/cycle/cycleEngine';

export async function readProgressPhoto(photoId: string, signal?: AbortSignal): Promise<Blob> {
  const response = await fetch(`/api/progress-photos/${encodeURIComponent(photoId)}`, {
    credentials: 'same-origin', cache: 'no-store', signal, redirect: 'error',
  });
  if (!response.ok) throw new Error('photo-unavailable');
  const blob = await response.blob();
  if (!['image/jpeg', 'image/png', 'image/webp'].includes(blob.type) || blob.size > 5 * 1024 * 1024) throw new Error('invalid-photo');
  return blob;
}

/** Reconcile owner files left by interruptions or another tab deleting a pending upload. */
export async function recoverProgressPhotoUploads(client: SupabaseClient, owner: string, knownPaths: Set<string>): Promise<number> {
  if ((await client.auth.getUser()).data.user?.id !== owner) throw new Error('account-changed');
  const store = client.storage.from(PROGRESS_PHOTO_BUCKET);
  let recovered = 0;
  await Promise.all((Object.keys(PHOTO_AREAS) as PhotoArea[]).map(async (area) => {
    for (let offset = 0; ; offset += 100) {
      const result = await store.list(`${owner}/${area}`, { limit: 100, offset, sortBy: { column: 'name', order: 'asc' } });
      if (result.error) throw new Error('photo-recovery-failed');
      for (const file of result.data ?? []) {
        const path = `${owner}/${area}/${file.name}`;
        if (!file.id || knownPaths.has(path) || !ownedPhotoPath(path, owner)) continue;
        if ((await client.auth.getUser()).data.user?.id !== owner) throw new Error('account-changed');
        const created = new Date(file.created_at);
        const today = toISODate(new Date());
        const date = Number.isFinite(created.getTime()) ? [toISODate(created), today].sort()[0] : today;
        const saved = await client.from('progress_photos').upsert({
          user_id: owner, path, area, view: 'unspecified', date, note: null, upload_status: 'pending',
        }, { onConflict: 'user_id,path', ignoreDuplicates: true });
        if (saved.error) throw new Error('photo-recovery-failed');
        knownPaths.add(path); ++recovered;
      }
      if ((result.data?.length ?? 0) < 100) return;
    }
  }));
  return recovered;
}

export async function uploadProgressPhoto(client: SupabaseClient, owner: string, blob: Blob, input: {
  area: PhotoArea; view: PhotoView; date: string; note: string;
}): Promise<void> {
  if (blob.type !== 'image/jpeg' || !blob.size || blob.size > 5 * 1024 * 1024 ||
      !Object.hasOwn(PHOTO_AREAS, input.area) || !Object.hasOwn(PHOTO_VIEWS, input.view) ||
      !/^\d{4}-\d{2}-\d{2}$/.test(input.date) || input.date > toISODate(new Date()) ||
      !Number.isFinite(Date.parse(`${input.date}T12:00:00Z`)) || new Date(`${input.date}T12:00:00Z`).toISOString().slice(0, 10) !== input.date || input.note.length > 200) throw new Error('invalid-photo');
  const ownSession = async () => (await client.auth.getUser()).data.user?.id === owner;
  if (!await ownSession()) throw new Error('account-changed');
  const path = `${owner}/${input.area}/${crypto.randomUUID()}.jpg`;
  // Create a durable owner-visible record first. An interrupted upload remains deletable after login.
  const inserted = await client.from('progress_photos').insert({
    user_id: owner, path, area: input.area, view: input.view, date: input.date,
    note: input.note.trim() || null, upload_status: 'pending',
  }).select('id').single();
  if (inserted.error || !inserted.data?.id) throw new Error('photo-record-failed');
  if (!await ownSession()) throw new Error('account-changed');
  const store = client.storage.from(PROGRESS_PHOTO_BUCKET);
  const { error } = await store.upload(path, blob, { contentType: 'image/jpeg', upsert: false, cacheControl: '0' });
  if (error) throw new Error('photo-upload-failed');
  if (!await ownSession()) throw new Error('account-changed');
  const finished = await client.from('progress_photos').update({ upload_status: 'ready' })
    .eq('id', inserted.data.id).eq('user_id', owner).select('id');
  if (finished.error || !finished.data?.length) throw new Error('photo-finalization-pending');

}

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
  if (!ownedPhotoPath(path, userId)) return { ok: false, reason: 'invalid' };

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
