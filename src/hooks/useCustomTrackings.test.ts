import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const h = vi.hoisted(() => ({ fake: null as any }));
vi.mock('react', async () => (await import('../test/hookHarness')).reactModule);
vi.mock('@/stores/appStore', async () => ({ useAppStore: (await import('../test/hookHarness')).createAppStoreMock() }));
vi.mock('@/lib/supabase', async () => {
  const { createFakeSupabase } = await import('../test/fakeSupabase');
  h.fake = createFakeSupabase();
  return { supabase: h.fake.supabase };
});

import { cleanupHooks, flush, installBrowser, renderHook } from '../test/hookHarness';
import { userKey } from '@/lib/privacy/userStorage';
import { useAppStore } from '@/stores/appStore';
import { useCustomTrackings } from './useCustomTrackings';

const ID = '10000000-0000-4000-8000-000000000000';
const row = {
  id: ID, user_id: 'a', template_id: 'treatment', title: 'Metformina', symptom_keys: ['fatigue'], data_sources: ['symptoms'],
  duration_value: 30, duration_unit: 'days', start_date: '2026-12-01', status: 'active', completed_at: null, created_at: '2026-12-01T00:00:00Z',
};
let storage: ReturnType<typeof installBrowser>;
const upserts = () => h.fake.state.writes.filter((w: any) => w.table === 'custom_trackings' && w.row?.id === ID).map((w: any) => w.row);

beforeEach(() => {
  storage = installBrowser();
  Object.assign(h.fake.state, { tables: { custom_trackings: [{ ...row }] }, writes: [], reads: [], hold: false, held: [], failReads: false, sessionUserId: 'a' });
  (useAppStore as any).setState({ user: { id: 'a' }, authReady: true });
});
afterEach(() => cleanupHooks());

describe('useCustomTrackings', () => {
  it('sends finishing and reopening to the server', async () => {
    const hook = renderHook(() => useCustomTrackings());
    await flush(20);
    hook.result.current.completeTracking(ID, '2026-12-10');
    await flush(20);
    expect(upserts().at(-1)).toMatchObject({ status: 'completed', completed_at: '2026-12-10' });
    hook.result.current.reopenTracking(ID);
    await flush(20);
    expect(upserts().at(-1)).toMatchObject({ status: 'active', completed_at: null });
  });

  it('puts back a removed tracking once', async () => {
    const hook = renderHook(() => useCustomTrackings());
    await flush(20);
    const [item] = hook.result.current.items;
    hook.result.current.removeTracking(ID);
    hook.result.current.restoreTracking(item);
    await flush(30);
    expect(hook.result.current.items.map((x) => x.id)).toEqual([ID]);
    expect(upserts().at(-1)).toMatchObject({ status: 'active' });
  });

  it('keeps what the table does not store', async () => {
    storage.setItem(userKey('a', 'custom_trackings'), JSON.stringify([{
      id: ID, templateId: 'treatment', title: 'Metformina', symptomKeys: ['fatigue'], dataSources: ['symptoms'], durationValue: 30, durationUnit: 'days',
      startDate: '2026-12-01', status: 'active', createdAt: row.created_at, reducedLog: true, changeKind: 'dose',
    }]));
    const hook = renderHook(() => useCustomTrackings());
    await flush(20);
    expect(hook.result.current.items[0]).toMatchObject({ reducedLog: true, changeKind: 'dose' });
  });
});
