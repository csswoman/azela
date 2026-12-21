import { beforeEach, describe, it, expect, vi } from 'vitest';
import { installBrowser } from '@/test/hookHarness';
import { writeUserJson, clearPersonalKeys } from '@/lib/privacy/userStorage';
import {
  defaults,
  localGarden,
  gardenMeta,
  markGardenPending,
  mergeGrowth,
  mergeReflections,
  cacheHabitTypes,
} from './state';
import { growth, indices } from './growth';
import { syncGarden } from './sync';

const mock = vi.hoisted(() => ({ from: vi.fn(), user: 'a' }));
vi.mock('@/lib/supabase', () => ({
  supabase: {
    from: mock.from,
    auth: { getSession: async () => ({ data: { session: { user: { id: mock.user } } } }) },
  },
}));
beforeEach(() => {
  installBrowser();
  vi.stubGlobal('navigator', { onLine: true });
  mock.user = 'a';
  mock.from.mockReset();
});
describe('Garden progress', () => {
  it('preserves a full month, grows past the first bloom and isolates later months', () => {
    const n = indices.map(() => 30);
    const archive = mergeGrowth({ '2026-11': n }, { '2026-11': indices, '2026-12': n });
    expect(growth(archive, '2026-11', indices).stages[0]).toBe(4);
    expect(growth(archive, '2026-12', indices).stages[0]).toBe(5);
    expect(growth(archive, '2026-12', indices).unlocked).toBe(480);
  });
  it('keeps one reflection per local week across months', () => {
    expect(mergeReflections(['2026-12-01', '2026-12-07'], ['2026-11-30', '2026-02-31'])).toEqual([
      '2026-11-30',
      '2026-12-07',
    ]);
  });
  it('keeps queued edits offline, reconciles a competing version and restores after sign out', async () => {
    let row = { layout: defaults, growth: { '2026-11': indices }, version: 1, reflections: ['2026-12-01'] };
    let conflict = true;
    mock.from.mockImplementation(() => {
      let patch: typeof row | undefined;
      let version: number | undefined;
      return {
        select() {
          return this;
        },
        eq(key: string, v: number) {
          if (key === 'version') version = v;
          return this;
        },
        update(value: typeof row) {
          patch = value;
          return this;
        },
        async maybeSingle() {
          if (patch) {
            if (conflict) {
              conflict = false;
              row = { ...row, version: 2, layout: { ...defaults, pot: 2 } };
            }
            if (row.version !== version) return { data: null };
            row = patch;
          }
          return { data: row };
        },
      };
    });
    expect(await syncGarden('a')).toBe(true);
    vi.stubGlobal('navigator', { onLine: false });
    writeUserJson('a', 'garden-layout', { ...defaults, colors: [2, ...indices.slice(1)] });
    writeUserJson('a', 'garden-reflections', ['2026-12-07']);
    markGardenPending('a');
    expect(await syncGarden('a')).toBe(false);
    expect(gardenMeta('a').dirty).toBe(true);
    vi.stubGlobal('navigator', { onLine: true });
    expect(await syncGarden('a')).toBe(true);
    expect(row.layout.colors[0]).toBe(2);
    expect(row.layout.pot).toBe(2);
    expect(row.version).toBe(3);
    expect(row.reflections).toEqual(['2026-12-01', '2026-12-07']);
    expect(gardenMeta('a').dirty).toBe(false);
    clearPersonalKeys();
    expect(localGarden('a').layout).toBeNull();
    expect(await syncGarden('a')).toBe(true);
    expect(localGarden('a').layout).toEqual(row.layout);
    expect(await syncGarden('b')).toBe(false);
    expect(localGarden('b').layout).toBeNull();
  });
  it('caches only recognized habit IDs and types', () => {
    expect(
      cacheHabitTypes('a', [
        { id: 'w', type: 'water' },
        { id: 'h', type: 'custom' },
      ]),
    ).toEqual({ w: 'water' });
  });
});
