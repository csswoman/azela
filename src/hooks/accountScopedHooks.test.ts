import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

const h = vi.hoisted(() => ({ fake: null as any }));
vi.mock('react', async () => (await import('../test/hookHarness')).reactModule);
vi.mock('@/stores/appStore', async () => ({ useAppStore: (await import('../test/hookHarness')).createAppStoreMock() }));
vi.mock('@/lib/supabase', async () => {
  const { createFakeSupabase } = await import('../test/fakeSupabase');
  h.fake = createFakeSupabase();
  return { supabase: h.fake.supabase };
});

import { renderHook, installBrowser, flush, cleanupHooks } from '../test/hookHarness';
import { useAppStore } from '@/stores/appStore';
import { useFoodPreferences } from './useFoodPreferences';
import { useDisplayPrefs } from './useDisplayPrefs';
import { useScreeningOverrides } from './useScreeningOverrides';
import { useSyncStatus } from '@/lib/sync/syncStatus';
import { useBodyProfile } from './useBodyProfile';
import { useConfiguredSymptoms } from '@/features/health/pmos/useConfiguredSymptoms';
import { clearPersonalKeys, userKey } from '@/lib/privacy/userStorage';

type Fake = ReturnType<typeof import('../test/fakeSupabase').createFakeSupabase>;
const fake = () => h.fake as Fake;
let storage: ReturnType<typeof installBrowser>;

/** What the app does when the account changes: the session moves first, then the store follows. */
const switchTo = (id: string | null) => {
  fake().state.sessionUserId = id;
  (useAppStore as any).setState({ user: id ? { id } : null, authReady: true });
};
const personalKeysOf = (id: string) => storage.keys().filter((k) => k.startsWith(`cs:u:${id}:`));

beforeEach(() => {
  storage = installBrowser();
  const f = fake();
  f.state.tables = {};
  f.state.writes = [];
  f.state.reads = [];
  f.state.hold = false;
  f.state.held = [];
  f.state.failReads = false;
  f.state.sessionUserId = null;
  (useAppStore as any).setState({ user: null, authReady: false });
  vi.useFakeTimers();
  vi.spyOn(console, 'warn').mockImplementation(() => undefined);
});
afterEach(() => { cleanupHooks(); vi.useRealTimers(); vi.restoreAllMocks(); });

describe('useFoodPreferences', () => {
  it('loads nothing before auth is resolved', () => {
    storage.setItem(userKey(null, 'food_preferences'), JSON.stringify({ likes: ['guest-food'] }));
    const { result } = renderHook(() => useFoodPreferences());
    expect(result.current.loaded).toBe(false);
    expect(result.current.prefs.likes).toEqual([]);
  });

  it('B never sees or uploads what A had on this device', async () => {
    switchTo('a');
    fake().state.tables.user_food_preferences = [{ user_id: 'a', likes: ['pollo'], avoid: [], sun: null, activity: null }];
    const hook = renderHook(() => useFoodPreferences());
    await flush();
    expect(hook.result.current.prefs.likes).toEqual(['pollo']);
    switchTo('b');
    await flush();
    expect(hook.result.current.prefs.likes).toEqual([]);
    await vi.advanceTimersByTimeAsync(2000);
    expect(fake().state.writes.filter((w) => w.row?.user_id === 'b')).toEqual([]);
    expect(personalKeysOf('b')).toEqual([]);
  });

  it('a response for A that arrives after the switch to B is dropped', async () => {
    switchTo('a');
    fake().state.tables.user_food_preferences = [{ user_id: 'a', likes: ['pollo'], avoid: [], sun: null, activity: null }];
    fake().state.hold = true;
    const hook = renderHook(() => useFoodPreferences());
    await flush();
    switchTo('b');
    fake().state.hold = false;
    await flush();
    fake().releaseAll();
    await flush();
    expect(hook.result.current.prefs.likes).toEqual([]);
    expect(personalKeysOf('b')).toEqual([]);
    expect(personalKeysOf('a')).toEqual([]);
  });

  it('a save scheduled by A does not run as B when the identity changes without unmounting', async () => {
    switchTo('a');
    const hook = renderHook(() => useFoodPreferences());
    await flush();
    hook.result.current.setFood('arroz', 'like');
    expect(hook.result.current.prefs.likes).toEqual(['arroz']);
    switchTo('b');
    await vi.advanceTimersByTimeAsync(2000);
    expect(fake().state.writes).toEqual([]);
    expect(hook.result.current.prefs.likes).toEqual([]);
    expect(personalKeysOf('b')).toEqual([]);
  });

  it('a stale setter from A is ignored once B is on screen', async () => {
    switchTo('a');
    const hook = renderHook(() => useFoodPreferences());
    await flush();
    const staleSetFood = hook.result.current.setFood;
    switchTo('b');
    await flush();
    staleSetFood('arroz', 'avoid');
    await vi.advanceTimersByTimeAsync(2000);
    expect(hook.result.current.prefs.avoid).toEqual([]);
    expect(fake().state.writes).toEqual([]);
    expect(personalKeysOf('a')).toEqual([]);
  });

  it('sign-out from another tab: pending save is dropped, keys are not repopulated, screen empties', async () => {
    switchTo('a');
    const hook = renderHook(() => useFoodPreferences());
    await flush();
    const staleSetFood = hook.result.current.setFood;
    hook.result.current.setFood('arroz', 'like');
    expect(personalKeysOf('a').length).toBe(1);
    // The other tab signed out and cleared storage; this tab learns it from the auth event.
    fake().state.sessionUserId = null;
    clearPersonalKeys();
    (useAppStore as any).setState({ user: null });
    await flush();
    staleSetFood('pollo', 'like');
    await vi.advanceTimersByTimeAsync(2000);
    expect(fake().state.writes).toEqual([]);
    expect(personalKeysOf('a')).toEqual([]);
    expect(hook.result.current.prefs.likes).toEqual([]);
  });

  it('an edit made offline by A is uploaded on the next successful load, as A', async () => {
    switchTo('a');
    storage.setItem(userKey('a', 'food_preferences'), JSON.stringify({ likes: ['pollo'] }));
    renderHook(() => useFoodPreferences());
    await flush();
    expect(fake().state.writes).toHaveLength(1);
    expect(fake().state.writes[0].row).toMatchObject({ user_id: 'a', likes: ['pollo'] });
    expect(fake().foreignWrites()).toEqual([]);
  });

  it('a read error uploads nothing and keeps the local copy', async () => {
    switchTo('a');
    storage.setItem(userKey('a', 'food_preferences'), JSON.stringify({ likes: ['pollo'] }));
    fake().state.failReads = true;
    const hook = renderHook(() => useFoodPreferences());
    await flush();
    await vi.advanceTimersByTimeAsync(2000);
    expect(hook.result.current.prefs.likes).toEqual(['pollo']);
    expect(fake().state.writes).toEqual([]);
  });

  it('an old global key is deleted and never given to the signed-in account', async () => {
    storage.setItem('cycle_sync_food_preferences', JSON.stringify({ likes: ['legacy'] }));
    switchTo('b');
    const hook = renderHook(() => useFoodPreferences());
    await flush();
    await vi.advanceTimersByTimeAsync(2000);
    expect(hook.result.current.prefs.likes).toEqual([]);
    expect(storage.getItem('cycle_sync_food_preferences')).toBeNull();
    expect(fake().state.writes).toEqual([]);
  });

  it('guest data stays in the guest namespace, is not uploaded, and survives sign-out cleanup', async () => {
    switchTo(null);
    const hook = renderHook(() => useFoodPreferences());
    await flush();
    hook.result.current.setFood('arroz', 'like');
    await vi.advanceTimersByTimeAsync(2000);
    expect(storage.getItem(userKey(null, 'food_preferences'))).toContain('arroz');
    expect(fake().state.writes).toEqual([]);
    clearPersonalKeys();
    expect(storage.getItem(userKey(null, 'food_preferences'))).toContain('arroz');
  });

  describe('offline edits (plan 005)', () => {
    const P = (likes: string[], avoid: string[] = []) => ({ likes, avoid, sun: null, activity: null });
    const dirtyEnv = (owner: string, value: unknown, base: unknown) =>
      JSON.stringify({ owner, value, base, baseAt: 't1', dirty: true, editedAt: 't2' });
    const row = (user_id: string, likes: string[], avoid: string[], updated_at: string) =>
      ({ user_id, likes, avoid, sun: null, activity: null, updated_at });
    const envOf = (id: string) => JSON.parse(storage.getItem(userKey(id, 'food_preferences'))!);

    it('S7: a dirty local edit over an unchanged remote is uploaded as A, with no conflict', async () => {
      switchTo('a');
      storage.setItem(userKey('a', 'food_preferences'), dirtyEnv('a', P(['pollo', 'res']), P(['pollo'])));
      fake().state.tables.user_food_preferences = [row('a', ['pollo'], [], 't1')];
      const hook = renderHook(() => useFoodPreferences());
      await flush(40);
      expect(hook.result.current.conflict).toBeNull();
      expect(hook.result.current.prefs.likes).toEqual(['pollo', 'res']);
      const w = fake().state.writes.filter((x) => x.table === 'user_food_preferences');
      expect(w.map((x) => [x.row.user_id, x.sessionUser, x.row.likes])).toEqual([['a', 'a', ['pollo', 'res']]]);
      expect(envOf('a').dirty).toBe(false);
      expect(hook.result.current.unsynced).toBe(false);
    });
    it('a remote change that does not clash is merged and uploaded', async () => {
      switchTo('a');
      storage.setItem(userKey('a', 'food_preferences'), dirtyEnv('a', P(['pollo', 'res']), P(['pollo'])));
      fake().state.tables.user_food_preferences = [row('a', ['pollo', 'arroz'], [], 't5')];
      const hook = renderHook(() => useFoodPreferences());
      await flush(40);
      expect(hook.result.current.prefs.likes.slice().sort()).toEqual(['arroz', 'pollo', 'res']);
      expect(fake().state.writes).toHaveLength(1);
    });
    it('S8: a real conflict uploads nothing until she chooses; each choice gives its result', async () => {
      const setup = async () => {
        fake().state.writes = [];
        switchTo('a');
        storage.setItem(userKey('a', 'food_preferences'), dirtyEnv('a', P(['res']), P(['pollo'])));
        fake().state.tables.user_food_preferences = [row('a', [], ['pollo'], 't5')];
        const hook = renderHook(() => useFoodPreferences());
        await flush(40);
        return hook;
      };
      let hook = await setup();
      expect(hook.result.current.conflict?.conflicts[0]).toMatchObject({ field: 'food:pollo', local: 'none', remote: 'avoid' });
      await vi.advanceTimersByTimeAsync(3000);
      expect(fake().state.writes).toEqual([]);
      expect(envOf('a').dirty).toBe(true);
      hook.result.current.resolveConflict('remote');
      await flush(40);
      expect(hook.result.current.prefs).toMatchObject({ likes: [], avoid: ['pollo'] });
      expect(envOf('a').dirty).toBe(false);
      expect(fake().state.writes).toEqual([]);
      cleanupHooks();
      storage.keys().forEach((k) => storage.removeItem(k));
      hook = await setup();
      hook.result.current.resolveConflict('local');
      await flush(40);
      expect(fake().state.writes.map((w) => w.row.likes)).toEqual([['res']]);
      expect(hook.result.current.conflict).toBeNull();
    });
    it('a write that finds the row changed in between re-reads, merges and uploads once', async () => {
      switchTo('a');
      fake().state.tables.user_food_preferences = [row('a', ['pollo'], [], 't1')];
      const hook = renderHook(() => useFoodPreferences());
      await flush(40);
      // Another device saves after our read.
      Object.assign(fake().state.tables.user_food_preferences[0], { likes: ['pollo', 'arroz'], updated_at: 't9' });
      hook.result.current.setFood('res', 'like');
      await vi.advanceTimersByTimeAsync(1000);
      await flush(60);
      const w = fake().state.writes.filter((x) => x.table === 'user_food_preferences');
      expect(w).toHaveLength(1);
      expect(w[0].row.likes.slice().sort()).toEqual(['arroz', 'pollo', 'res']);
      expect(hook.result.current.conflict).toBeNull();
      expect(envOf('a').dirty).toBe(false);
    });
    it('a failed read keeps the dirty edit and uploads nothing', async () => {
      switchTo('a');
      storage.setItem(userKey('a', 'food_preferences'), dirtyEnv('a', P(['res']), P([])));
      fake().state.failReads = true;
      const hook = renderHook(() => useFoodPreferences());
      await flush(40);
      expect(hook.result.current.prefs.likes).toEqual(['res']);
      expect(hook.result.current.unsynced).toBe(true);
      expect(fake().state.writes).toEqual([]);
    });
    it("A's dirty edit is not read or sent when B signs in", async () => {
      storage.setItem(userKey('a', 'food_preferences'), dirtyEnv('a', P(['res']), P([])));
      switchTo('b');
      const hook = renderHook(() => useFoodPreferences());
      await flush(40);
      expect(hook.result.current.prefs.likes).toEqual([]);
      expect(fake().state.writes).toEqual([]);
      expect(envOf('a').dirty).toBe(true);
    });
  });
});

describe('useDisplayPrefs', () => {
  it('B does not inherit A\'s choice and a late remote copy for A does not reach B', async () => {
    switchTo('a');
    fake().state.tables.cycle_config = [{ user_id: 'a', display_prefs: { hideNumbers: true } }];
    fake().state.hold = true;
    const hook = renderHook(() => useDisplayPrefs());
    await flush();
    switchTo('b');
    fake().releaseAll();
    await flush();
    expect(hook.result.current.hideNumbers).toBe(false);
    expect(storage.keys().filter((k) => k.includes(':b:'))).toEqual([]);
  });

  it('A\'s remote copy applies to A', async () => {
    switchTo('a');
    fake().state.tables.cycle_config = [{ user_id: 'a', display_prefs: { hideNumbers: true } }];
    const hook = renderHook(() => useDisplayPrefs());
    await flush();
    expect(hook.result.current.hideNumbers).toBe(true);
  });

  it('a stale update from A after the switch writes nothing remotely as B', async () => {
    switchTo('a');
    const hook = renderHook(() => useDisplayPrefs());
    await flush();
    const staleUpdate = hook.result.current.update;
    switchTo('b');
    await flush();
    await staleUpdate({ hideNumbers: true });
    expect(fake().foreignWrites()).toEqual([]);
    expect(fake().state.writes).toEqual([]);
    expect(hook.result.current.hideNumbers).toBe(false);
  });

  it('after another tab signs out and clears storage, the screen falls back to defaults', async () => {
    switchTo('a');
    const hook = renderHook(() => useDisplayPrefs());
    await flush();
    await hook.result.current.update({ hideNumbers: true });
    expect(hook.result.current.hideNumbers).toBe(true);
    fake().state.sessionUserId = null;
    clearPersonalKeys();
    (useAppStore as any).setState({ user: null });
    window.dispatchEvent(new Event('storage'));
    await flush();
    expect(hook.result.current.hideNumbers).toBe(false);
  });
});

describe('useScreeningOverrides', () => {
  const event = { date: '2026-12-26', field: 'schedule', summary: 'Fecha acordada' };
  const remote = (value: unknown) => { fake().state.tables.cycle_config = [{ user_id: 'a', updated_at: 'remote-1', screening_overrides: value }]; };
  const saved = () => fake().state.tables.cycle_config[0].screening_overrides;

  it('a date agreed on another device shows here', async () => {
    switchTo('a');
    remote({ lipids: { agreedDueDate: '2027-06-01', source: 'clinician' } });
    const hook = renderHook(() => useScreeningOverrides());
    await flush();
    expect(hook.result.current.overrides.lipids?.agreedDueDate).toBe('2027-06-01');
  });

  it('a date agreed here is saved in the account', async () => {
    switchTo('a');
    remote({});
    const hook = renderHook(() => useScreeningOverrides());
    await flush();
    hook.result.current.save('glucose', { agreedDueDate: '2027-02-01', source: 'clinician' }, event);
    expect(hook.result.current.overrides.glucose?.agreedDueDate).toBe('2027-02-01');
    await vi.advanceTimersByTimeAsync(700);
    await flush();
    expect(saved().glucose.agreedDueDate).toBe('2027-02-01');
    expect(useSyncStatus.getState().items.screening_overrides.unsynced).toBe(false);
  });

  it('dates kept only on this device before the sync existed are uploaded and merged with the account', async () => {
    switchTo('a');
    storage.setItem(userKey('a', 'screening_overrides'), JSON.stringify({ glucose: { agreedDueDate: '2027-02-01' } }));
    remote({ lipids: { agreedDueDate: '2027-06-01' } });
    const hook = renderHook(() => useScreeningOverrides());
    await flush(40);
    expect(Object.keys(hook.result.current.overrides).sort()).toEqual(['glucose', 'lipids']);
    expect(saved().glucose.agreedDueDate).toBe('2027-02-01');
    expect(saved().lipids.agreedDueDate).toBe('2027-06-01');
    expect(useSyncStatus.getState().items.screening_overrides.unsynced).toBe(false);
  });

  it('asks when the same check has a different date on each side', async () => {
    switchTo('a');
    storage.setItem(userKey('a', 'screening_overrides'), JSON.stringify({ glucose: { agreedDueDate: '2027-02-01' } }));
    remote({ glucose: { agreedDueDate: '2027-09-01' } });
    renderHook(() => useScreeningOverrides());
    await flush(40);
    expect(useSyncStatus.getState().items.screening_overrides.conflicts?.map((c) => c.field)).toEqual(['glucose']);
    expect(saved().glucose.agreedDueDate).toBe('2027-09-01');
  });

  it('keeps the local date when the account cannot be read', async () => {
    switchTo('a');
    storage.setItem(userKey('a', 'screening_overrides'), JSON.stringify({ glucose: { agreedDueDate: '2027-02-01' } }));
    fake().state.failReads = true;
    const hook = renderHook(() => useScreeningOverrides());
    await flush(40);
    expect(hook.result.current.overrides.glucose?.agreedDueDate).toBe('2027-02-01');
    expect(fake().state.writes).toEqual([]);
  });

  it('B never sees or uploads the dates of A', async () => {
    switchTo('a');
    remote({ lipids: { agreedDueDate: '2027-06-01' } });
    const hook = renderHook(() => useScreeningOverrides());
    await flush();
    switchTo('b');
    await flush(40);
    expect(hook.result.current.overrides).toEqual({});
    expect(fake().foreignWrites()).toEqual([]);
  });
});

describe('useBodyProfile', () => {
  const row = (id: string, h: number) => ({ user_id: id, height_cm: h, start_weight_kg: 60, start_date: '2026-01-01' });

  it('a response for A that arrives after the switch to B never shows on B', async () => {
    switchTo('a');
    fake().state.tables.cycle_config = [row('a', 170), row('b', 155)];
    fake().state.hold = true;
    const hook = renderHook(() => useBodyProfile());
    await flush();
    switchTo('b');
    await flush();
    fake().releaseAll();
    await flush(10);
    expect(hook.result.current.profile.heightCm).toBe(155);
  });

  it('switching accounts empties the profile before B\'s data arrives', async () => {
    switchTo('a');
    fake().state.tables.cycle_config = [row('a', 170)];
    const hook = renderHook(() => useBodyProfile());
    await flush(10);
    expect(hook.result.current.profile.heightCm).toBe(170);
    fake().state.hold = true;
    switchTo('b');
    await flush();
    expect(hook.result.current.profile.heightCm).toBeNull();
  });

  it('a stale save from A after the switch writes nothing and returns false', async () => {
    switchTo('a');
    const hook = renderHook(() => useBodyProfile());
    await flush(10);
    const staleSave = hook.result.current.save;
    switchTo('b');
    await flush();
    expect(await staleSave({ heightCm: 180, goalWeightKg: 50 })).toBe(false);
    expect(fake().state.writes).toEqual([]);
    expect(storage.keys().filter((k) => k.startsWith('cyclesync.bodyGoals.'))).toEqual([]);
    expect(hook.result.current.profile.heightCm).toBeNull();
  });

  it('A\'s own save works', async () => {
    switchTo('a');
    const hook = renderHook(() => useBodyProfile());
    await flush(10);
    expect(await hook.result.current.save({ heightCm: 171 })).toBe(true);
    await vi.advanceTimersByTimeAsync(1000);
    await flush(20);
    expect(fake().state.writes).toHaveLength(1);
    expect(fake().foreignWrites()).toEqual([]);
  });
  it('an edit made offline survives a reload and is uploaded when the row is unchanged (S7)', async () => {
    switchTo('a');
    storage.setItem(userKey('a', 'body_profile'), JSON.stringify({ heightCm: 171, startWeightKg: 60, startDate: '2026-01-01', mealsPerDay: null, firstMealTime: null, goalWeightKg: null, focusHabits: [] }));
    storage.setItem(userKey('a', 'body_profile_sync'), JSON.stringify({ owner: 'a', base: null, baseAt: 't1', dirty: true, editedAt: 't2' }));
    fake().state.tables.cycle_config = [{ ...row('a', 160), updated_at: 't1' }];
    const hook = renderHook(() => useBodyProfile());
    expect(hook.result.current.profile.heightCm).toBe(171);
    await flush(40);
    expect(hook.result.current.profile.heightCm).toBe(171);
    const w = fake().state.writes.filter((x) => x.table === 'cycle_config');
    expect(w.map((x) => x.row.height_cm)).toEqual([171]);
    expect(JSON.parse(storage.getItem(userKey('a', 'body_profile_sync'))!).dirty).toBe(false);
  });
});

describe('useConfiguredSymptoms', () => {
  it('B gets the defaults, not A\'s list; stale setters are ignored', async () => {
    switchTo('a');
    const hook = renderHook(() => useConfiguredSymptoms());
    await flush();
    const [, staleSet] = hook.result.current;
    hook.result.current[1](['acne']);
    expect(hook.result.current[0]).toEqual(['acne']);
    switchTo('b');
    await flush();
    expect(hook.result.current[0]).toContain('fatigue');
    staleSet(['hirsutism']);
    expect(hook.result.current[0]).toContain('fatigue');
    expect(personalKeysOf('b')).toEqual([]);
    expect(JSON.parse(storage.getItem(userKey('a', 'configured_symptoms'))!)).toEqual(['acne']);
  });

  it('old global key is deleted, not assigned', async () => {
    storage.setItem('pmos_configured_symptoms', JSON.stringify(['legacy']));
    switchTo('b');
    const hook = renderHook(() => useConfiguredSymptoms());
    await flush();
    expect(hook.result.current[0]).not.toContain('legacy');
    expect(storage.getItem('pmos_configured_symptoms')).toBeNull();
  });

  it('sign-out from another tab clears the list on screen and stays cleared', async () => {
    switchTo('a');
    const hook = renderHook(() => useConfiguredSymptoms());
    await flush();
    hook.result.current[1](['acne']);
    clearPersonalKeys();
    (useAppStore as any).setState({ user: null });
    await flush();
    expect(hook.result.current[0]).not.toEqual(['acne']);
    expect(personalKeysOf('a')).toEqual([]);
  });
});
