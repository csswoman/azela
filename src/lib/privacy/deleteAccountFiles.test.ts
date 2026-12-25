import { describe, expect, it, vi } from 'vitest';
import type { SupabaseClient } from '@supabase/supabase-js';
import { removeAvatars, removeFolder } from './deleteAccountFiles';

const file = (name: string) => ({ name, id: name });
function fake(entries: Record<string, { name: string; id: string | null }[]>, failRemoveCall = 0) {
  let calls = 0;
  const removed: string[] = [];
  const remove = vi.fn(async (paths: string[]) => {
    if (++calls === failRemoveCall) return { data: null, error: { message: 'x' } };
    removed.push(...paths);
    return { data: [], error: null };
  });
  const list = vi.fn(async (dir: string, o: { limit: number; offset: number }) => ({ data: (entries[dir] ?? []).slice(o.offset, o.offset + o.limit), error: null }));
  return { admin: { storage: { from: () => ({ list, remove }) } } as unknown as SupabaseClient, removed, remove };
}

describe('removeAvatars', () => {
  it.each([0, 100, 101, 205])('removes all %i avatars and keeps lookalikes', async (n) => {
    const mine = Array.from({ length: n }, (_, i) => file(`u1-${i}.png`));
    const f = fake({ '': [...mine, file('xu1-1.png'), file('u10-1.png')] });
    await removeAvatars(f.admin, 'u1');
    expect(f.removed.sort()).toEqual(mine.map((m) => m.name).sort());
  });
  it('keeps the picture in use when asked', async () => {
    const f = fake({ '': [file('u1-old.png'), file('u1-now.jpg'), file('u2-old.png')] });
    await removeAvatars(f.admin, 'u1', 'u1-now.jpg');
    expect(f.removed).toEqual(['u1-old.png']);
  });
  it('propagates a failure in the second batch', async () => {
    const f = fake({ '': Array.from({ length: 150 }, (_, i) => file(`u1-${i}.png`)) }, 2);
    await expect(removeAvatars(f.admin, 'u1')).rejects.toBeTruthy();
  });
});

describe('removeFolder', () => {
  it('walks subfolders and paginates', async () => {
    const f = fake({
      u1: [{ name: 'face', id: null }, { name: 'body', id: null }],
      'u1/face': Array.from({ length: 101 }, (_, i) => file(`${i}.jpg`)),
      'u1/body': [file('a.jpg')],
    });
    await removeFolder(f.admin, 'progress-photos', 'u1');
    expect(f.removed).toHaveLength(102);
    expect(f.removed).toContain('u1/body/a.jpg');
  });
});
