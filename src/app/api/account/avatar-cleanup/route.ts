import { NextResponse } from 'next/server';
import { requireUser, serverError } from '@/lib/api/requireUser';
import { ownAvatarFile } from '@/lib/photos/avatar';
import { createAdminClient } from '@/lib/supabase/admin';
import { removeAvatars } from '@/lib/privacy/deleteAccountFiles';

export const dynamic = 'force-dynamic';

/**
 * Deletes the signed-in user's replaced profile pictures. Runs on the server because the bucket has no
 * SELECT policy (so nobody can list it), and Storage needs one to delete from the browser.
 */
export async function POST() {
  const auth = await requireUser();
  if (auth.response) return auth.response;

  // Without a recognizable current picture, deleting could remove the one in use.
  const current = ownAvatarFile(auth.user.user_metadata?.avatar_url, auth.user.id);
  if (!current) return NextResponse.json({ ok: true });

  try {
    await removeAvatars(createAdminClient(), auth.user.id, current);
    return NextResponse.json({ ok: true });
  } catch (error) {
    return serverError('avatar cleanup', error, 'Could not delete the previous pictures');
  }
}
