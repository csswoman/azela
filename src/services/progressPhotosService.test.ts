import { describe, expect, it, vi } from 'vitest';
import type { SupabaseClient } from '@supabase/supabase-js';
import { deleteProgressPhoto, uploadProgressPhoto, readProgressPhoto, recoverProgressPhotoUploads } from './progressPhotosService';

const U = 'user-a';
function fake(o: { user?: string | null; row?: unknown; selErr?: boolean; rm?: { data: unknown[] | null; error: unknown }; left?: { name: string }[]; del?: { data: unknown[] | null; error: unknown } } = {}) {
  const rm = vi.fn().mockResolvedValue(o.rm ?? { data: [{}], error: null });
  const list = vi.fn().mockResolvedValue({ data: o.left ?? [], error: null });
  const delEnd = vi.fn().mockResolvedValue(o.del ?? { data: [{ id: 'p1' }], error: null });
  const chain = (end: unknown): unknown => new Proxy({}, { get: (_t, k) => (k === 'maybeSingle' || k === 'select' ? end : () => chain(end)) });
  const select = vi.fn(() => chain(() => Promise.resolve({ data: o.row === undefined ? { id: 'p1', path: `${U}/face/1.jpg` } : o.row, error: o.selErr ? {} : null })));
  const del = vi.fn(() => chain(delEnd));
  const client = {
    auth: { getSession: async () => ({ data: { session: o.user === null ? null : { user: { id: o.user ?? U } } } }) },
    from: () => ({ select, delete: del }),
    storage: { from: () => ({ remove: rm, list }) },
  } as unknown as SupabaseClient;
  return { client, rm, del, list };
}

describe('deleteProgressPhoto', () => {
  it('removes object then row', async () => {
    const f = fake();
    expect(await deleteProgressPhoto(f.client, 'b', 'p1')).toEqual({ ok: true });
    expect(f.rm).toHaveBeenCalledWith([`${U}/face/1.jpg`]);
    expect(f.del).toHaveBeenCalled();
  });
  it('keeps the row when Storage fails', async () => {
    const f = fake({ rm: { data: null, error: { message: 'x' } } });
    expect(await deleteProgressPhoto(f.client, 'b', 'p1')).toEqual({ ok: false, reason: 'storage' });
    expect(f.del).not.toHaveBeenCalled();
  });
  it('reports a SQL failure after Storage so it can be retried', async () => {
    const f = fake({ del: { data: null, error: { message: 'x' } } });
    expect(await deleteProgressPhoto(f.client, 'b', 'p1')).toEqual({ ok: false, reason: 'db' });
  });
  it('retries when the object is already gone', async () => {
    const f = fake({ rm: { data: [], error: null }, left: [] });
    expect(await deleteProgressPhoto(f.client, 'b', 'p1')).toEqual({ ok: true });
  });
  it('treats an empty remove with the object still present as denied', async () => {
    const f = fake({ rm: { data: [], error: null }, left: [{ name: '1.jpg' }] });
    expect(await deleteProgressPhoto(f.client, 'b', 'p1')).toEqual({ ok: false, reason: 'storage' });
    expect(f.del).not.toHaveBeenCalled();
  });
  it('rejects without session and paths outside the user folder', async () => {
    expect(await deleteProgressPhoto(fake({ user: null }).client, 'b', 'p1')).toEqual({ ok: false, reason: 'auth' });
    const f = fake({ row: { id: 'p1', path: 'user-b/face/1.jpg' } });
    expect(await deleteProgressPhoto(f.client, 'b', 'p1')).toEqual({ ok: false, reason: 'invalid' });
    expect(f.rm).not.toHaveBeenCalled();
  });
  it('treats a row not owned by the user as nothing to delete', async () => {
    const f = fake({ row: null });
    expect(await deleteProgressPhoto(f.client, 'b', 'p1')).toEqual({ ok: true });
    expect(f.rm).not.toHaveBeenCalled();
  });
});

describe('private photo upload lifecycle', () => {
  function uploadFake() {
    const state = { owner: U, rows: [] as any[], order: [] as string[], uploadError: false, finishError: false, changeDuringUpload: false };
    const upload = vi.fn(async () => {
      state.order.push('object');
      if (state.changeDuringUpload) state.owner = 'user-b';
      return { error: state.uploadError ? {} : null };
    });
    const client = {
      auth: { getUser: async () => ({ data: { user: { id: state.owner } } }) },
      from: () => ({
        insert: (row: any) => ({ select: () => ({ single: async () => {
          state.order.push('row'); state.rows.push({ id: 'p1', ...row });
          return { data: { id: 'p1' }, error: null };
        } }) }),
        update: (patch: any) => {
          const chain: any = { eq: () => chain, select: async () => {
            if (!state.finishError) Object.assign(state.rows[0], patch);
            return { data: state.finishError ? null : [{ id: 'p1' }], error: state.finishError ? {} : null };
          } };
          return chain;
        },
      }),
      storage: { from: () => ({ upload }) },
    } as unknown as SupabaseClient;
    return { client, state, upload };
  }
  const input = () => ({ area: 'abdomen' as const, view: 'side' as const, date: '2026-01-01', note: 'Mi foto' });
  const blob = () => new Blob(['jpeg'], { type: 'image/jpeg' });
  it('creates an owner-visible record before uploading and marks it ready afterwards', async () => {
    const f = uploadFake();
    await uploadProgressPhoto(f.client, U, blob(), input());
    expect(f.state.order).toEqual(['row', 'object']);
    expect(f.state.rows[0]).toMatchObject({ user_id: U, upload_status: 'ready', area: 'abdomen' });
    expect(f.state.rows[0].path).toMatch(/^user-a\/abdomen\/[0-9a-f-]+\.jpg$/);
  });
  it('keeps the pending record discoverable after logout/account change during upload', async () => {
    const f = uploadFake(); f.state.changeDuringUpload = true;
    await expect(uploadProgressPhoto(f.client, U, blob(), input())).rejects.toThrow('account-changed');
    expect(f.state.rows[0]).toMatchObject({ user_id: U, upload_status: 'pending' });
  });
  it.each(['uploadError', 'finishError'] as const)('retains a recoverable owner record on %s', async (failure) => {
    const f = uploadFake(); f.state[failure] = true;
    await expect(uploadProgressPhoto(f.client, U, blob(), input())).rejects.toThrow();
    expect(f.state.rows[0]).toMatchObject({ user_id: U, upload_status: 'pending' });
  });
  it('rejects a foreign session before creating a row or uploading', async () => {
    const f = uploadFake(); f.state.owner = 'user-b';
    await expect(uploadProgressPhoto(f.client, U, blob(), input())).rejects.toThrow();
    expect(f.state.rows).toHaveLength(0); expect(f.upload).not.toHaveBeenCalled();
  });
  it('rejects invalid dates, future dates and active content before saving', async () => {
    const f = uploadFake();
    await expect(uploadProgressPhoto(f.client, U, blob(), { ...input(), date: '2026-02-30' })).rejects.toThrow();
    await expect(uploadProgressPhoto(f.client, U, blob(), { ...input(), date: '2999-01-01' })).rejects.toThrow();
    await expect(uploadProgressPhoto(f.client, U, new Blob(['svg'], { type: 'image/svg+xml' }), input())).rejects.toThrow();
    expect(f.state.rows).toHaveLength(0);
  });
  it('fetches previews using the authenticated no-store API, never a signed URL', async () => {
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response(blob()));
    try {
      const signal = new AbortController().signal;
      expect((await readProgressPhoto('p1', signal)).type).toBe('image/jpeg');
      expect(fetchMock).toHaveBeenCalledWith('/api/progress-photos/p1', expect.objectContaining({ credentials: 'same-origin', cache: 'no-store', signal }));
    } finally { fetchMock.mockRestore(); }
  });
});

describe('interrupted upload recovery', () => {
  function recoveryFake(owner = U) {
    const file = { id: 'object', name: 'orphan.jpg', created_at: '2026-01-01T12:00:00Z' };
    const list = vi.fn(async (folder: string, options: { offset: number }) => ({
      data: folder === `${U}/abdomen` && options.offset === 0 ? [file] : [], error: null,
    }));
    const upsert = vi.fn(async () => ({ error: null }));
    const client = {
      auth: { getUser: async () => ({ data: { user: { id: owner } } }) },
      storage: { from: () => ({ list }) }, from: () => ({ upsert }),
    } as unknown as SupabaseClient;
    return { client, list, upsert };
  }
  it('recovers an orphaned owner object as a deletable pending row', async () => {
    const f = recoveryFake();
    expect(await recoverProgressPhotoUploads(f.client, U, new Set())).toBe(1);
    expect(f.upsert).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({
      user_id: U, path: `${U}/abdomen/orphan.jpg`, area: 'abdomen', upload_status: 'pending',
    }), { onConflict: 'user_id,path', ignoreDuplicates: true });
    expect(f.list.mock.calls.every(([folder]) => folder.startsWith(`${U}/`))).toBe(true);
  });
  it('does not overwrite known metadata or attempt to recover another account', async () => {
    const f = recoveryFake();
    expect(await recoverProgressPhotoUploads(f.client, U, new Set([`${U}/abdomen/orphan.jpg`]))).toBe(0);
    expect(f.upsert).not.toHaveBeenCalled();
    const other = recoveryFake('user-b');
    await expect(recoverProgressPhotoUploads(other.client, U, new Set())).rejects.toThrow('account-changed');
    expect(other.list).not.toHaveBeenCalled();
  });
});
