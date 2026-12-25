import type { SupabaseClient } from '@supabase/supabase-js';

const PAGE = 100;

/** Lists every entry of a folder, page by page. Nothing is deleted while paginating (offsets would shift). */
async function listAll(admin: SupabaseClient, bucket: string, dir: string, search?: string) {
  const items: { name: string; id: string | null }[] = [];
  for (let offset = 0; ; offset += PAGE) {
    const { data, error } = await admin.storage.from(bucket).list(dir, { limit: PAGE, offset, ...(search ? { search } : {}) });
    if (error) throw error;
    if (!data?.length) break;
    items.push(...data);
    if (data.length < PAGE) break;
  }
  return items;
}

async function removeInBatches(admin: SupabaseClient, bucket: string, paths: string[]): Promise<void> {
  for (let i = 0; i < paths.length; i += PAGE) {
    const { error } = await admin.storage.from(bucket).remove(paths.slice(i, i + PAGE));
    if (error) throw error;
  }
}

/** Removes every file under `prefix/` in a bucket, including subfolders. */
export async function removeFolder(admin: SupabaseClient, bucket: string, prefix: string): Promise<void> {
  const files: string[] = [];
  const pending = [prefix];
  while (pending.length) {
    const dir = pending.pop()!;
    for (const item of await listAll(admin, bucket, dir)) {
      // Folders come back without an id.
      if (item.id) files.push(`${dir}/${item.name}`);
      else pending.push(`${dir}/${item.name}`);
    }
  }
  await removeInBatches(admin, bucket, files);
}

/**
 * Avatars are flat files named "<user_id>-<random>.<ext>". `search` is only a prefilter; the prefix check is exact.
 * `keep` is the file name of the picture in use, when only the replaced ones should go.
 */
export async function removeAvatars(admin: SupabaseClient, userId: string, keep?: string): Promise<void> {
  const items = await listAll(admin, 'avatars', '', userId);
  await removeInBatches(admin, 'avatars', items.filter((f) => f.name.startsWith(`${userId}-`) && f.name !== keep).map((f) => f.name));
}
