import { beforeEach, describe, expect, it, vi } from 'vitest';
import { POST } from './route';

const m = vi.hoisted(() => ({ removeFolder: vi.fn(), removeAvatars: vi.fn(), deleteUser: vi.fn() }));
vi.mock('@/lib/api/requireUser', () => ({ requireUser: async () => ({ user: { id: 'u1' } }) }));
vi.mock('@/lib/supabase/admin', () => ({ createAdminClient: () => ({ auth: { admin: { deleteUser: m.deleteUser } } }) }));
vi.mock('@/lib/privacy/deleteAccountFiles', () => ({ removeFolder: m.removeFolder, removeAvatars: m.removeAvatars }));

const req = () => new Request('https://app.test/api/account/delete', { method: 'POST', body: JSON.stringify({ confirm: true }) });
beforeEach(() => { vi.clearAllMocks(); m.removeFolder.mockResolvedValue(undefined); m.removeAvatars.mockResolvedValue(undefined); m.deleteUser.mockResolvedValue({ error: null }); });

describe('account delete', () => {
  it('deletes the user after the files', async () => {
    expect((await POST(req())).status).toBe(200);
    expect(m.deleteUser).toHaveBeenCalledWith('u1');
  });
  it.each(['removeFolder', 'removeAvatars'] as const)('keeps the account when %s fails', async (k) => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    m[k].mockRejectedValue(new Error('x'));
    expect((await POST(req())).status).toBe(500);
    expect(m.deleteUser).not.toHaveBeenCalled();
  });
});
