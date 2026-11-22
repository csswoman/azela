import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { createConfigSync, mergeFlat, type SaveResult, type SyncBinding } from './configSync';

const store = new Map<string, string>();
vi.mock('@/lib/privacy/userStorage', () => ({
  readUserJson: (u: string, n: string) => JSON.parse(store.get(`${u}:${n}`) ?? 'null'),
  writeUserJson: (u: string, n: string, v: unknown) => void store.set(`${u}:${n}`, JSON.stringify(v)),
}));

type V = { hideNumbers: boolean; height: number | null; habits: string[] };
const E: V = { hideNumbers: false, height: null, habits: [] };

describe('mergeFlat', () => {
  it('keeps the side that changed each field', () => {
    const r = mergeFlat(E, { ...E, hideNumbers: true }, { ...E, height: 170 });
    expect(r).toEqual({ ok: true, value: { hideNumbers: true, height: 170, habits: [] } });
  });
  it('conflicts when both changed a field to different values', () => {
    const r = mergeFlat({ ...E, height: 160 }, { ...E, height: 165 }, { ...E, height: 170 });
    expect(r.ok).toBe(false);
    expect('conflicts' in r && r.conflicts).toEqual([{ field: 'height', local: 165, remote: 170 }]);
  });
  it('is not a conflict when both made the same change', () => {
    expect(mergeFlat(E, { ...E, height: 170 }, { ...E, height: 170 }).ok).toBe(true);
  });
  it('merges list items from both sides and honours removals', () => {
    const base = { ...E, habits: ['a', 'b'] };
    const r = mergeFlat(base, { ...E, habits: ['a', 'b', 'c'] }, { ...E, habits: ['b', 'd'] });
    expect(r.ok && r.value.habits.sort()).toEqual(['b', 'c', 'd']);
  });
});

describe('createConfigSync', () => {
  let remote: { value: V; updatedAt: string | null } | null;
  let local: V;
  let clock: number;
  let pushes: { value: V; baseAt: string | null }[];
  let failPush: boolean;
  let failFetch: boolean;
  let state: { unsynced: boolean; conflicts: unknown };
  const binding = (userId = 'a'): SyncBinding<V> => ({
    userId, name: 'cfg', empty: E,
    getLocal: () => local,
    setLocal: (v) => { local = v; },
    fetch: async () => { if (failFetch) throw new Error('offline'); return remote; },
    push: async (value, baseAt): Promise<SaveResult> => {
      if (failPush) return { status: 'failed' };
      pushes.push({ value, baseAt });
      if ((remote?.updatedAt ?? null) !== baseAt) return { status: 'stale' };
      remote = { value, updatedAt: `t${++clock}` };
      return { status: 'saved', updatedAt: remote.updatedAt! };
    },
    isLive: () => true,
    onState: (s) => { state = s; },
    debounceMs: 10,
  });
  const settle = () => vi.advanceTimersByTimeAsync(50);
  beforeEach(() => {
    store.clear(); remote = { value: E, updatedAt: 't0' }; local = E; clock = 0; pushes = []; failPush = false; failFetch = false;
    state = { unsynced: false, conflicts: null };
    vi.useFakeTimers();
  });
  afterEach(() => vi.useRealTimers());

  it('takes the remote value when nothing is unsynced', async () => {
    remote = { value: { ...E, height: 170 }, updatedAt: 't5' };
    await createConfigSync(binding()).sync();
    expect(local.height).toBe(170);
    expect(pushes).toEqual([]);
  });
  it('an offline edit stays unsynced, then uploads once the network is back', async () => {
    const s = createConfigSync(binding());
    await s.sync();
    failPush = true;
    local = { ...E, hideNumbers: true };
    s.edited();
    await settle();
    expect(state.unsynced).toBe(true);
    failPush = false;
    await s.sync();
    expect(pushes).toHaveLength(1);
    expect(remote?.value.hideNumbers).toBe(true);
    expect(state.unsynced).toBe(false);
  });
  it('a failed read keeps the unsynced edit and sends nothing', async () => {
    const s = createConfigSync(binding());
    await s.sync();
    failPush = true;
    local = { ...E, height: 180 };
    s.edited();
    await settle();
    failFetch = true;
    failPush = false;
    await s.sync();
    expect(local.height).toBe(180);
    expect(pushes).toEqual([]);
  });
  it('merges a non-clashing remote change and uploads the result against the new base', async () => {
    const s = createConfigSync(binding());
    await s.sync();
    failPush = true;
    local = { ...E, hideNumbers: true };
    s.edited();
    await settle();
    failPush = false;
    remote = { value: { ...E, height: 170 }, updatedAt: 't7' };
    await s.sync();
    expect(local).toMatchObject({ hideNumbers: true, height: 170 });
    expect(pushes[0].baseAt).toBe('t7');
  });
  it('a clash uploads nothing until chosen; each choice does what it says', async () => {
    const run = async (choice: 'local' | 'remote') => {
      store.clear(); remote = { value: { ...E, height: 160 }, updatedAt: 't0' }; local = { ...E, height: 160 }; pushes = [];
      const s = createConfigSync(binding());
      await s.sync();
      failPush = true;
      local = { ...local, height: 165 };
      s.edited();
      await settle();
      failPush = false;
      remote = { value: { ...E, height: 170 }, updatedAt: 't7' };
      await s.sync();
      expect(state.conflicts).toEqual([{ field: 'height', local: 165, remote: 170 }]);
      expect(pushes).toEqual([]);
      s.resolve(choice);
      await settle();
      return s;
    };
    await run('remote');
    expect(local.height).toBe(170);
    expect(pushes).toEqual([]);
    await run('local');
    expect(remote?.value.height).toBe(165);
    expect(pushes).toHaveLength(1);
  });
  it('a write that finds the row changed re-reads and merges', async () => {
    const s = createConfigSync(binding());
    await s.sync();
    remote = { value: { ...E, height: 170 }, updatedAt: 't9' }; // another device saved after our read
    local = { ...E, hideNumbers: true };
    s.edited();
    await settle();
    expect(remote?.value).toMatchObject({ hideNumbers: true, height: 170 });
    expect(state.unsynced).toBe(false);
  });
  it('a value kept before the side record existed is uploaded, not overwritten', async () => {
    local = { ...E, hideNumbers: true };
    await createConfigSync(binding()).sync();
    expect(remote?.value.hideNumbers).toBe(true);
  });
  it('sends nothing when the server already has the same value', async () => {
    local = E;
    remote = { value: E, updatedAt: 't3' };
    await createConfigSync(binding()).sync();
    expect(pushes).toEqual([]);
  });
  it('inserts when the account has no row yet', async () => {
    remote = null;
    local = { ...E, height: 150 };
    await createConfigSync(binding()).sync();
    expect(pushes).toEqual([{ value: local, baseAt: null }]);
  });
});
