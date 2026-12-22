import { describe, it, expect, vi, beforeEach } from 'vitest';

const state = vi.hoisted(() => ({
  remote: {} as Record<string, { data: any[] | null; error: any }>,
  localDaily: [] as any[],
  localPcos: [] as any[],
  localHabits: [] as any[],
  localWorkouts: [] as any[],
}));

vi.mock('@/lib/supabase', () => ({
  supabase: {
    from: (table: string) => {
      const chain: any = {
        userId: null as string | null,
        fromDate: null as string | null,
        toDate: null as string | null,
        select: () => chain,
        eq: (col: string, val: string) => {
          if (col === 'user_id') chain.userId = val;
          return chain;
        },
        gte: (_col: string, val: string) => {
          chain.fromDate = val;
          return chain;
        },
        lte: (_col: string, val: string) => {
          chain.toDate = val;
          return chain;
        },
        then: (resolve: (value: any) => void, reject?: (reason: any) => void) => {
          const entry = state.remote[table] ?? { data: [], error: null };
          const filtered = entry.data
            ? entry.data.filter((row) =>
                (!chain.userId || row.user_id === chain.userId)
                && (!chain.fromDate || String(row.date).slice(0, 10) >= chain.fromDate)
                && (!chain.toDate || String(row.date).slice(0, 10) <= chain.toDate),
              )
            : null;
          return Promise.resolve({ data: filtered, error: entry.error }).then(resolve, reject);
        },
      };
      return chain;
    },
  },
}));

vi.mock('@/lib/offlineDb', () => ({
  db: {
    dailyLogs: {
      where: () => ({
        between: ([userId, from]: [string, string], [_u, to]: [string, string]) => ({
          toArray: async () =>
            state.localDaily.filter((row) => row.userId === userId && row.date >= from && row.date <= to),
        }),
      }),
    },
    pcosEntries: {
      filter: (fn: (row: any) => boolean) => ({
        toArray: async () => state.localPcos.filter(fn),
      }),
    },
    habitLogs: {
      filter: (fn: (row: any) => boolean) => ({
        toArray: async () => state.localHabits.filter(fn),
      }),
    },
    workoutLogs: {
      filter: (fn: (row: any) => boolean) => ({
        toArray: async () => state.localWorkouts.filter(fn),
      }),
    },
  },
}));

import {
  dailyLogPatch,
  readDailyLogs,
  readHabitLogs,
  readWorkoutDatesWithStatus,
} from './readRecords';

beforeEach(() => {
  state.remote = {};
  state.localDaily = [];
  state.localPcos = [];
  state.localHabits = [];
  state.localWorkouts = [];
});

describe('dailyLogPatch', () => {
  it('patches only dirtyFields when provided', () => {
    const patch = dailyLogPatch({
      userId: 'a',
      date: '2026-12-21',
      mood: 'good',
      sleepHours: 7.5,
      synced: false,
      dirtyFields: ['sleepHours'],
    } as any);
    expect(patch).toEqual({ sleep_hours: 7.5 });
  });
});

describe('readDailyLogs (sleep & account isolation)', () => {
  it('prefers manual sleep over imported health sleep without summing both', async () => {
    state.remote.daily_logs = {
      data: [{
        id: 'd1', user_id: 'a', date: '2026-12-21', mood: null, energy_level: 7,
        sleep_hours: 6.5, sleep_quality: null, symptoms: [], notes: null, created_at: '',
      }],
      error: null,
    };
    state.remote.health_data = {
      data: [{ user_id: 'a', date: '2026-12-21', sleep_duration_seconds: 8 * 3600 }],
      error: null,
    };

    const res = await readDailyLogs('a', '2026-12-20', '2026-12-22');
    expect(res.data).toHaveLength(1);
    expect(res.data[0].sleep_hours).toBe(6.5);
  });

  it('uses imported health sleep when diary sleep is empty', async () => {
    state.remote.daily_logs = { data: [], error: null };
    state.remote.health_data = {
      data: [{ user_id: 'a', date: '2026-12-21', sleep_duration_seconds: 7 * 3600 + 30 * 60 }],
      error: null,
    };

    const res = await readDailyLogs('a', '2026-12-20', '2026-12-22');
    expect(res.data).toHaveLength(1);
    expect(res.data[0].sleep_hours).toBe(7.5);
    expect(res.data[0].health_sleep_only).toBe(true);
  });

  it('overlays unsynced local edits on top of remote and keeps account data isolated', async () => {
    state.remote.daily_logs = {
      data: [{
        id: 'd1', user_id: 'a', date: '2026-12-21', mood: 'ok', energy_level: 5,
        sleep_hours: 7, sleep_quality: null, symptoms: [], notes: null, created_at: '',
      }],
      error: null,
    };
    state.localDaily = [
      { id: 1, userId: 'a', date: '2026-12-21', sleepHours: 8, synced: false, dirtyFields: ['sleepHours'] },
      { id: 2, userId: 'b', date: '2026-12-21', sleepHours: 4, synced: false, dirtyFields: ['sleepHours'] },
    ];

    const accountA = await readDailyLogs('a', '2026-12-20', '2026-12-22', false);
    const accountB = await readDailyLogs('b', '2026-12-20', '2026-12-22', false);
    expect(accountA.data[0]).toMatchObject({ mood: 'ok', sleep_hours: 8 });
    expect(accountB.data).toHaveLength(1);
    expect(accountB.data[0].sleep_hours).toBe(4);
  });
});

describe('readHabitLogs (register, edit, undo, offline, account switch)', () => {
  it('merges unsynced local updates over remote for the same habit and date', async () => {
    state.remote.habit_logs = {
      data: [{ id: 'r1', user_id: 'a', habit_id: 'water', date: '2026-12-21', value: 3, completed: false }],
      error: null,
    };
    state.localHabits = [
      { id: 10, userId: 'a', habitId: 'water', date: '2026-12-21', value: 2, completed: false, synced: false },
      { id: 11, userId: 'b', habitId: 'water', date: '2026-12-21', value: 8, completed: true, synced: false },
    ];

    const a = await readHabitLogs('a', '2026-12-20', '2026-12-22');
    const b = await readHabitLogs('b', '2026-12-20', '2026-12-22');
    expect(a.data).toHaveLength(1);
    expect(a.data[0]).toMatchObject({ id: 'local-10', value: 2, completed: false });
    expect(b.data).toHaveLength(1);
    expect(b.data[0]).toMatchObject({ id: 'local-11', value: 8, completed: true });
  });

  it('falls back to synced local logs when remote fails', async () => {
    state.remote.habit_logs = { data: null, error: { message: 'offline' } };
    state.localHabits = [
      { id: 20, userId: 'a', habitId: 'mind', date: '2026-12-21', value: 10, completed: true, synced: true },
    ];

    const res = await readHabitLogs('a', '2026-12-20', '2026-12-22');
    expect(res.error).toBeTruthy();
    expect(res.data).toHaveLength(1);
    expect(res.data[0]).toMatchObject({ habit_id: 'mind', value: 10, completed: true });
  });
});

describe('readWorkoutDatesWithStatus', () => {
  it('deduplicates remote and local dates in order and isolates accounts', async () => {
    state.remote.workout_logs = {
      data: [
        { user_id: 'a', date: '2026-12-21T10:00:00Z' },
        { user_id: 'a', date: '2026-12-19' },
        { user_id: 'b', date: '2026-12-20' },
      ],
      error: null,
    };
    state.localWorkouts = [
      { userId: 'a', date: '2026-12-21', synced: false },
      { userId: 'a', date: '2026-12-22', synced: false },
      { userId: 'b', date: '2026-12-18', synced: false },
    ];

    const a = await readWorkoutDatesWithStatus('a', '2026-12-18', '2026-12-22');
    const b = await readWorkoutDatesWithStatus('b', '2026-12-18', '2026-12-22');
    expect(a.data).toEqual(['2026-12-19', '2026-12-21', '2026-12-22']);
    expect(b.data).toEqual(['2026-12-18', '2026-12-20']);
  });
});
