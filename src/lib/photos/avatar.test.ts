import { afterEach, describe, expect, it, vi } from 'vitest';
import type { SupabaseClient } from '@supabase/supabase-js';
import { uploadAvatar } from './avatar';

const raster = new Blob(['raster'], { type: 'image/jpeg' });
const prepareAvatar = vi.hoisted(() => vi.fn());
vi.mock('./prepare', () => ({ prepareAvatar }));
afterEach(() => { vi.unstubAllGlobals(); vi.clearAllMocks(); });

function fake() {
  const upload = vi.fn(async (_path: string, _body: Blob, _options: unknown) => ({ error: null }));
  const updateUser = vi.fn(async () => ({ error: null as unknown }));
  const client = {
    auth: { getUser: async () => ({ data: { user: { id: 'u1' } } }), updateUser },
    storage: { from: () => ({ upload, getPublicUrl: (p: string) => ({ data: { publicUrl: `https://x/avatars/${p}` } }) }) },
  } as unknown as SupabaseClient;
  return { client, upload, updateUser };
}
const original = new File(['Exif GPS original'], 'me.png', { type: 'image/png' });

describe('uploadAvatar', () => {
  it('uploads the re-encoded picture, never the original, then sweeps the old ones', async () => {
    prepareAvatar.mockResolvedValue(raster);
    const fetchMock = vi.fn(async () => new Response());
    vi.stubGlobal('fetch', fetchMock);
    const f = fake();
    const url = await uploadAvatar(f.client, original);
    expect(f.upload.mock.calls[0][0]).toMatch(/^u1-[0-9a-f-]{36}\.jpg$/);
    expect(f.upload.mock.calls[0][1]).toBe(raster);
    expect(f.updateUser).toHaveBeenCalledWith({ data: { avatar_url: url } });
    expect(fetchMock).toHaveBeenCalledWith('/api/account/avatar-cleanup', { method: 'POST' });
  });
  it('uploads nothing when the picture cannot be re-encoded', async () => {
    prepareAvatar.mockRejectedValue(new Error('image-encoding'));
    const f = fake();
    await expect(uploadAvatar(f.client, original)).rejects.toThrow();
    expect(f.upload).not.toHaveBeenCalled();
  });
  it('keeps the new picture even if the sweep fails', async () => {
    prepareAvatar.mockResolvedValue(raster);
    vi.stubGlobal('fetch', vi.fn(async () => { throw new Error('offline'); }));
    await expect(uploadAvatar(fake().client, original)).resolves.toContain('/avatars/u1-');
  });
});
