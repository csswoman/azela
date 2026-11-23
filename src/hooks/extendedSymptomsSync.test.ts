import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it, vi } from 'vitest';
const fake = vi.hoisted(() => ({ fail: false, write: vi.fn(), onWrite: null as null | (() => Promise<void>) }));
vi.mock('@/lib/supabase', () => ({ supabase: {
  auth: { getSession: async () => ({ data: { session: { user: { id: 'owner' } } } }) },
  from: (table: string) => ({ upsert: async (row: unknown) => {
    fake.write(table, row);
    if (fake.onWrite) await fake.onWrite();
    return { error: fake.fail ? { message: 'column symptom_scores does not exist' } : null };
  } }),
} }));
import { db } from '@/lib/offlineDb';
import { savePMOSEntryOffline } from '@/lib/offlineHelpers';
import { syncAll } from './useOfflineSync';
const entry = (userId = 'owner') => ({
  userId, date: '2026-11-23', acne: 0, fatigue: 0, hirsutism: 0, hairLoss: 0, moodSwings: 0, bloating: 0,
  symptomScores: { acanthosis: 2, skin_irritation: 0 }, skinAreas: ['neck'], skinNotes: 'Observación privada',
});
beforeEach(async () => {
  vi.stubGlobal('navigator', { onLine: true });
  await Promise.all([db.pcosEntries.clear(), db.dailyLogs.clear(), db.habitLogs.clear(), db.workoutLogs.clear(), db.cycleSigns.clear()]);
  fake.fail = false; fake.write.mockClear(); fake.onWrite = null;
});
describe('extended symptom queue', () => {
  it('persists complete skin records, syncs only the account owner, and retains other accounts', async () => {
    await savePMOSEntryOffline(entry());
    await savePMOSEntryOffline(entry('someone-else'));
    await syncAll();
    expect(fake.write).toHaveBeenCalledExactlyOnceWith('pcos_symptoms', expect.objectContaining({
      user_id: 'owner', symptom_scores: { acanthosis: 2, skin_irritation: 0 }, skin_areas: ['neck'], skin_notes: 'Observación privada',
    }));
    const rows = await db.pcosEntries.toArray();
    expect(rows.find((r) => r.userId === 'owner')?.synced).toBe(true);
    expect(rows.find((r) => r.userId !== 'owner')?.synced).toBe(false);
  });
  it('keeps the full payload pending when the migration is missing, then retries intact', async () => {
    await savePMOSEntryOffline(entry());
    fake.fail = true;
    await syncAll();
    expect((await db.pcosEntries.toArray())[0]).toMatchObject({ synced: false, symptomScores: { acanthosis: 2, skin_irritation: 0 } });
    fake.fail = false;
    await syncAll();
    expect((await db.pcosEntries.toArray())[0].synced).toBe(true);
  });
  it('does not mark a newer local edit as synced by an older request', async () => {
    await savePMOSEntryOffline(entry());
    const first = (await db.pcosEntries.toArray())[0];
    fake.onWrite = async () => { await db.pcosEntries.update(first.id!, { symptomScores: { acanthosis: 3 }, updatedAt: 'newer-revision', revision: 'newer-revision' }); };
    await syncAll();
    expect((await db.pcosEntries.toArray())[0]).toMatchObject({ synced: false, symptomScores: { acanthosis: 3 } });
  });
  it('keeps pending legacy rows usable without inventing extended observations', async () => {
    const { symptomScores: _, skinAreas: __, skinNotes: ___, ...legacy } = entry();
    await savePMOSEntryOffline(legacy);
    await syncAll();
    expect(fake.write.mock.calls[0][1]).not.toHaveProperty('symptom_scores');
    expect((await db.pcosEntries.toArray())[0].synced).toBe(true);
  });
});
