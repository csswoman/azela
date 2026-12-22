import 'fake-indexeddb/auto';
import { describe, it, expect, vi, beforeEach } from 'vitest';

vi.mock('@/lib/supabase', () => ({ supabase: { auth: { signOut: async () => undefined } } }));
vi.mock('@/hooks/useOfflineSync', () => ({ syncAll: async () => undefined }));
vi.mock('@/lib/privacy/pendingCleanup', () => ({ purgeOrMarkPending: async () => undefined }));

import { installBrowser } from '../test/hookHarness';
import { db } from '@/lib/offlineDb';
import { clearSyncedLocalData } from './signOut';
import { userKey } from '@/lib/privacy/userStorage';

const row = (synced: boolean, date: string) => ({ userId: 'a', date, mood: null, energyLevel: null, sleepHours: null, sleepQuality: null, symptoms: [], notes: null, synced, updatedAt: '2026-01-01' });

describe('session expiry / other-tab sign-out cleanup', () => {
  beforeEach(async () => {
    await db.dailyLogs.clear();
    await db.inventoryOps.clear();
  });

  it('removes the account\'s personal keys and synced rows but keeps unsynced offline entries and guest keys', async () => {
    const storage = installBrowser();
    storage.setItem(userKey('a', 'food_preferences'), '{}');
    storage.setItem(userKey(null, 'food_preferences'), '{"likes":["x"]}');
    storage.setItem('theme', 'dark');
    await db.dailyLogs.bulkAdd([row(true, '2026-01-01'), row(false, '2026-01-02')]);
    await db.inventoryOps.bulkAdd([
      { operationId: 'op-synced', userId: 'a', kind: 'purchase_confirm', weekStart: '2026-01-05', title: null, entries: [], status: 'synced', createdAt: '2026-01-05', updatedAt: '2026-01-05' },
      { operationId: 'op-pending', userId: 'a', kind: 'purchase_confirm', weekStart: '2026-01-05', title: null, entries: [], status: 'pending', createdAt: '2026-01-05', updatedAt: '2026-01-05' },
      { operationId: 'op-error', userId: 'a', kind: 'cook_recipe', weekStart: '2026-01-05', title: null, entries: [], status: 'error', error: 'net', createdAt: '2026-01-05', updatedAt: '2026-01-05' },
    ]);
    (globalThis as any).window.sessionStorage = { clear: () => undefined };
    await clearSyncedLocalData();
    const left = await db.dailyLogs.toArray();
    expect(left.map((r) => r.date)).toEqual(['2026-01-02']);
    const opsLeft = (await db.inventoryOps.toArray()).map((o) => o.operationId).sort();
    expect(opsLeft).toEqual(['op-error', 'op-pending']);
    expect(storage.keys().sort()).toEqual([userKey(null, 'food_preferences'), 'theme'].sort());
  });
});
