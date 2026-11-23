import { beforeEach, describe, expect, it, vi } from 'vitest';
const state = vi.hoisted(() => ({
  user: 'owner-a' as string | null, row: null as any, error: null as unknown,
  blob: new Blob(['image'], { type: 'image/jpeg' }), filters: [] as unknown[], download: vi.fn(),
}));
vi.mock('@/lib/supabase/server', () => ({ createClient: async () => ({
  auth: { getUser: async () => ({ data: { user: state.user ? { id: state.user } : null }, error: null }) },
  from: () => ({ select: () => {
    const chain = {
      eq: (key: string, value: string) => { state.filters.push([key, value]); return chain; },
      maybeSingle: async () => ({ data: state.row, error: state.error }),
    };
    return chain;
  } }),
  storage: { from: (bucket: string) => ({ download: async (path: string) => {
    state.download(bucket, path); return { data: state.blob, error: null };
  } }) },
}) }));
import { GET } from './route';
const id = '00000000-0000-0000-0000-000000000001';
const call = (photoId = id, download = false) => GET(new Request(`https://example.test/api/progress-photos/${photoId}${download ? '?download=1' : ''}`), { params: Promise.resolve({ id: photoId }) });
beforeEach(() => {
  state.user = 'owner-a'; state.error = null;
  state.row = { id, user_id: 'owner-a', date: '2026-11-23', area: 'abdomen', path: 'owner-a/abdomen/photo.jpg' };
  state.blob = new Blob(['image'], { type: 'image/jpeg' }); state.filters = []; state.download.mockClear();
});
describe('private photo API', () => {
  it('requires an authenticated user even with a known photo identifier', async () => {
    state.user = null;
    expect((await call()).status).toBe(401);
    expect(state.download).not.toHaveBeenCalled();
  });
  it('loads only an owner row and uses no-store headers for both preview and download', async () => {
    const response = await call();
    expect(response.status).toBe(200);
    expect(state.filters).toContainEqual(['user_id', 'owner-a']);
    expect(state.download).toHaveBeenCalledWith('progress-photos', 'owner-a/abdomen/photo.jpg');
    expect(response.headers.get('Cache-Control')).toContain('no-store');
    expect(response.headers.get('CDN-Cache-Control')).toBe('no-store');
    expect(response.headers.get('Content-Disposition')).toContain('inline');
    expect((await call(id, true)).headers.get('Content-Disposition')).toContain('attachment');
  });
  it('refuses another owner even if a permissive database stub returns that row', async () => {
    state.row.user_id = 'owner-b';
    expect((await call()).status).toBe(404);
    expect(state.download).not.toHaveBeenCalled();
  });
  it.each(['owner-b/abdomen/photo.jpg','owner-a/../photo.jpg','owner-a/%2e%2e/photo.jpg','owner-a/abdomen\\photo.jpg'])(
    'rejects a foreign or malformed path %s', async (path) => {
      state.row.path = path;
      expect((await call()).status).toBe(404);
      expect(state.download).not.toHaveBeenCalled();
    },
  );
  it('returns the same private not-found response for missing or inaccessible records', async () => {
    state.row = null;
    const response = await call();
    expect(response.status).toBe(404);
    expect(response.headers.get('Cache-Control')).toContain('no-store');
    expect((await call('bad-id')).status).toBe(404);
  });
  it('rejects active/non-image content from storage', async () => {
    state.blob = new Blob(['<svg/>'], { type: 'image/svg+xml' });
    expect((await call()).status).toBe(404);
  });
});
