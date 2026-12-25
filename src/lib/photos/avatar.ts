import type { SupabaseClient } from '@supabase/supabase-js';
import { prepareAvatar } from './prepare';

const AVATAR_BUCKET = 'avatars';

/** File name of an avatar URL when it is one of this user's own uploads; null for anything else. */
export function ownAvatarFile(url: unknown, userId: string): string | null {
  if (typeof url !== 'string') return null;
  const name = url.split('?')[0].split(`/${AVATAR_BUCKET}/`)[1];
  return name && !name.includes('/') && name.startsWith(`${userId}-`) ? name : null;
}

/**
 * Re-encodes the picture (dropping its metadata), uploads it, makes it the profile picture and asks
 * the server to delete the replaced ones. Returns the new public URL.
 */
export async function uploadAvatar(client: SupabaseClient, file: File): Promise<string> {
  const { data: { user } } = await client.auth.getUser();
  if (!user) throw new Error('User not found');
  const blob = await prepareAvatar(file);
  const path = `${user.id}-${crypto.randomUUID()}.jpg`;
  const { error: uploadError } = await client.storage.from(AVATAR_BUCKET).upload(path, blob, { contentType: 'image/jpeg' });
  if (uploadError) throw uploadError;
  const { data: { publicUrl } } = client.storage.from(AVATAR_BUCKET).getPublicUrl(path);
  const { error: updateError } = await client.auth.updateUser({ data: { avatar_url: publicUrl } });
  if (updateError) throw updateError;
  // Best effort: the new picture is already saved, and the next change sweeps whatever is left.
  await fetch('/api/account/avatar-cleanup', { method: 'POST' }).catch(() => undefined);
  return publicUrl;
}
