import { NextResponse } from 'next/server';
import { requireUser } from '@/lib/api/requireUser';
import { createAdminClient } from '@/lib/supabase/admin';
import { removeAvatars, removeFolder } from '@/lib/privacy/deleteAccountFiles';

export const dynamic = 'force-dynamic';

export async function POST(request: Request) {
  const auth = await requireUser();
  if (auth.response) return auth.response;

  const body = await request.json().catch(() => null);
  if (body?.confirm !== true) {
    return NextResponse.json({ error: 'Confirmation required' }, { status: 400 });
  }

  try {
    const admin = createAdminClient();
    const userId = auth.user.id;
    // Files first: if this fails the account is still there and the user can retry.
    await removeFolder(admin, 'progress-photos', userId);
    await removeAvatars(admin, userId);
    // Tables go away through ON DELETE CASCADE from auth.users.
    const { error } = await admin.auth.admin.deleteUser(userId);
    if (error) throw error;
    return NextResponse.json({ ok: true });
  } catch (e) {
    console.error('account delete failed', e);
    return NextResponse.json({ error: 'Could not delete the account' }, { status: 500 });
  }
}
