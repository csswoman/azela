import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NextResponse } from 'next/server';
import { POST } from './route';

const m = vi.hoisted(() => ({ requireUser: vi.fn(), removeAvatars: vi.fn() }));
vi.mock('@/lib/api/requireUser', () => ({
  requireUser: m.requireUser,
  serverError: () => NextResponse.json({ error: 'x' }, { status: 500 }),
}));
vi.mock('@/lib/supabase/admin', () => ({ createAdminClient: () => 'admin' }));
vi.mock('@/lib/privacy/deleteAccountFiles', () => ({ removeAvatars: m.removeAvatars }));

const base = 'https://x.supabase.co/storage/v1/object/public/avatars/';
const signedIn = (avatar_url?: string) => m.requireUser.mockResolvedValue({ user: { id: 'u1', user_metadata: { avatar_url } } });
beforeEach(() => { vi.clearAllMocks(); m.removeAvatars.mockResolvedValue(undefined); });

describe('avatar cleanup', () => {
  it('deletes the replaced pictures and keeps the current one', async () => {
    signedIn(`${base}u1-now.jpg`);
    expect((await POST()).status).toBe(200);
    expect(m.removeAvatars).toHaveBeenCalledWith('admin', 'u1', 'u1-now.jpg');
  });
  it.each([undefined, 'https://lh3.googleusercontent.com/a.jpg', `${base}u2-now.jpg`])('deletes nothing when the current picture is %s', async (url) => {
    signedIn(url);
    expect((await POST()).status).toBe(200);
    expect(m.removeAvatars).not.toHaveBeenCalled();
  });
  it('rejects visitors without a session', async () => {
    m.requireUser.mockResolvedValue({ response: NextResponse.json({}, { status: 401 }) });
    expect((await POST()).status).toBe(401);
    expect(m.removeAvatars).not.toHaveBeenCalled();
  });
  it('reports a storage failure', async () => {
    signedIn(`${base}u1-now.jpg`);
    m.removeAvatars.mockRejectedValue(new Error('x'));
    expect((await POST()).status).toBe(500);
  });
});
