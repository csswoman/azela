import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { db } from '@/lib/offlineDb';
import { saveCycleSignOffline, saveDailyLogOffline, saveHabitLogOffline, savePMOSEntryOffline, saveWorkoutLogOffline } from '@/lib/offlineHelpers';
import { readDailyLogs, readHabitLogs, readPMOSSymptoms, readWorkoutDates } from '@/lib/sync/readRecords';
import { syncAll } from './useOfflineSync';

const backend = vi.hoisted(() => ({ online: true, rows: new Map<string, Record<string, unknown>[]>(), write: vi.fn(), planUpdates: [] as { values: unknown; filters: [string, unknown][] }[] }));
vi.mock('@/lib/supabase', () => ({ supabase: {
  auth: { getSession: async () => ({ data: { session: { user: { id: 'owner' } } } }) },
  rpc: async (_name: string, payload: Record<string, unknown>) => backend.write('daily_logs', { ...payload.p_patch as object, date: payload.p_date }),
  from: (table: string) => {
    let update: { values: unknown; filters: [string, unknown][] } | undefined;
    const query = { select: () => query, eq: (key: string, value: unknown) => { update?.filters.push([key, value]); return query; }, gte: () => query, lte: () => query,
      then: (resolve: (value: unknown) => unknown) => Promise.resolve(resolve({
        data: backend.online ? backend.rows.get(table) ?? [] : null, error: backend.online ? null : { message: 'offline' },
      })),
      upsert: (row: Record<string, unknown>) => backend.write(table, row),
      update: (values: unknown) => { update = { values, filters: [] }; backend.planUpdates.push(update); return query; },
    };
    return query;
  },
} }));

const date = '2026-12-02';
const habit = { userId: 'owner', habitId: 'h1', date, value: 1, completed: true };
const workout = { userId: 'owner', date, exercise: 'Test', sets: 1, weightKg: 10, durationMinutes: 3,
  feeling: 3, notes: null, phase: null, sessionId: 'session', setDetails: [{ reps: 5, weight: 10 }] };
const daily = { userId: 'owner', date, mood: null, energyLevel: 6, sleepHours: 7.25, sleepQuality: null, symptoms: [], notes: null };
const symptom = { userId: 'owner', date, acne: 2, fatigue: 0, hirsutism: 0, hairLoss: 0, moodSwings: 0, bloating: 0 };
const sign = { userId: 'owner', date, spotting: false, bbtCelsius: null, bbtDisturbed: false, cervicalMucus: null,
  sexCount: 0, sexProtection: null, notes: 'first', lhTest: null, flow: null, clots: false, pain: null, deleted: false };

beforeEach(async () => {
  vi.stubGlobal('navigator', { onLine: true });
  await Promise.all(db.tables.map((table) => table.clear()));
  backend.online = true;
  backend.rows.clear();
  backend.planUpdates = [];
  backend.write.mockReset().mockImplementation(async (table, row) => { backend.rows.set(table, [row]); return { error: null }; });
});

describe('records before and after reconnect', () => {
  it('marks a matching planned video complete when its journal entry syncs', async () => {
    backend.rows.set('workout_plan_entries', [{ id: 'plan-1', plan_date: date, kind: 'video', video_id: 'video-1', title: 'Video', done: false }]);
    await saveWorkoutLogOffline({ ...workout, source: 'video', refId: 'video-1', refName: 'Video' });
    await syncAll();
    expect(backend.planUpdates).toEqual([{ values: { done: true }, filters: [
      ['user_id', 'owner'], ['id', 'plan-1'], ['done', false],
    ] }]);
  });
  it('retains a newer cycle sign edited while the earlier version is uploading', async () => {
    await saveCycleSignOffline(sign);
    backend.write.mockImplementationOnce(async (table, row) => {
      backend.rows.set(table, [row]);
      await saveCycleSignOffline({ ...sign, notes: 'newer' });
      return { error: null };
    });
    await syncAll();
    expect((await db.cycleSigns.toArray())[0]).toMatchObject({ notes: 'newer', synced: false });
    await syncAll();
    expect(backend.rows.get('cycle_signs')?.[0].notes).toBe('newer');
    expect((await db.cycleSigns.toArray())[0].synced).toBe(true);
  });
  it('does not acknowledge an older habit edit over the newer local revision', async () => {
    await saveHabitLogOffline(habit);
    backend.write.mockImplementationOnce(async (table, row) => {
      backend.rows.set(table, [row]);
      await saveHabitLogOffline({ ...habit, value: 2 });
      return { error: null };
    });
    await syncAll();
    expect((await db.habitLogs.toArray())[0]).toMatchObject({ value: 2, synced: false });
    expect((await readHabitLogs('owner', date, date)).data[0].value).toBe(2);
    await syncAll();
    expect(backend.rows.get('habit_logs')?.[0].value).toBe(2);
    expect((await db.habitLogs.toArray())[0].synced).toBe(true);
  });

  it('retains training details until the full record can be sent using the same id', async () => {
    const id = await saveWorkoutLogOffline(workout);
    backend.write.mockImplementationOnce(async () => ({ error: { code: 'PGRST204' } }));
    await syncAll();
    expect(backend.rows.get('workout_logs')?.[0]).toMatchObject({ id });
    expect(backend.rows.get('workout_logs')?.[0]).not.toHaveProperty('set_details');
    expect((await db.workoutLogs.toArray())[0]).toMatchObject({ synced: false, coreSynced: true });
    await syncAll();
    expect(backend.rows.get('workout_logs')?.[0]).toMatchObject({ id, session_id: 'session', set_details: workout.setDetails });
    expect((await db.workoutLogs.toArray())[0].synced).toBe(true);
  });

  it('retains a newer workout edit made while the earlier version is uploading', async () => {
    const remoteId = await saveWorkoutLogOffline(workout);
    backend.write.mockImplementationOnce(async (table, row) => {
      backend.rows.set(table, [row]);
      const existing = (await db.workoutLogs.toArray())[0];
      await db.workoutLogs.update(existing.id!, { notes: 'edited during upload', updatedAt: new Date(Date.now() + 1000).toISOString(), synced: false });
      return { error: null };
    });
    await syncAll();
    expect((await db.workoutLogs.toArray())[0]).toMatchObject({ remoteId, notes: 'edited during upload', synced: false });
    await syncAll();
    expect(backend.rows.get('workout_logs')?.[0].notes).toBe('edited during upload');
    expect((await db.workoutLogs.toArray())[0].synced).toBe(true);
  });

  it('uses local records offline and returns the same values after a successful reconnect', async () => {
    backend.online = false;
    await Promise.all([saveDailyLogOffline(daily), saveHabitLogOffline(habit), savePMOSEntryOffline(symptom), saveWorkoutLogOffline(workout)]);
    const snapshot = async () => [
      (await readDailyLogs('owner', date, date)).data.map((row) => row.sleep_hours),
      (await readHabitLogs('owner', date, date)).data.map((row) => row.value),
      (await readPMOSSymptoms('owner', date, date)).data.map((row) => row.acne),
      await readWorkoutDates('owner', date, date),
    ];
    expect(await snapshot()).toEqual([[7.25], [1], [2], [date]]);
    expect((await readDailyLogs('other', date, date)).data).toEqual([]);
    backend.online = true;
    backend.rows.set('health_data', [{ date, sleep_duration_seconds: 8 * 3600 }]);
    await syncAll();
    expect(await snapshot()).toEqual([[7.25], [1], [2], [date]]);
  });

  it('overlays only dirty fields and uses imported sleep when diary duration is empty', async () => {
    backend.rows.set('daily_logs', [{ date, energy_level: 4, notes: 'remote', sleep_hours: null }]);
    backend.rows.set('health_data', [{ date, sleep_duration_seconds: 8 * 3600 }]);
    await saveDailyLogOffline({ ...daily, notes: 'old' }, ['energyLevel']);
    expect((await readDailyLogs('owner', date, date)).data[0]).toMatchObject({ energy_level: 6, notes: 'remote', sleep_hours: 8 });
  });
});
