import { describe, expect, it, vi } from 'vitest';
import type { SupabaseClient } from '@supabase/supabase-js';
import { deleteProgressPhoto } from './progressPhotosService';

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
