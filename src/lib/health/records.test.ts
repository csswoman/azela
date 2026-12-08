import { describe, it, expect } from 'vitest';
import { aggregateDay, localDate, normalizePayload, recomputeDays, type HealthRecord } from './records';

const TZ = 'America/Bogota'; // UTC-5, no DST

describe('localDate', () => {
  it('converts UTC instants to the user timezone', () => {
    expect(localDate('2026-06-03T03:30:00Z', TZ)).toBe('2026-06-02');
    expect(localDate('2026-06-03T12:00:00Z', TZ)).toBe('2026-06-03');
  });
  it('keeps the wall-clock date when an offset is explicit', () => {
    expect(localDate('2026-06-02T23:30:00-05:00', 'UTC')).toBe('2026-06-02');
  });
  it('rejects invalid timestamps', () => {
    expect(localDate('nope', TZ)).toBeNull();
  });
});

describe('normalizePayload', () => {
  const payload = {
    steps: [
      { count: 100, start_time: '2026-06-03T10:00:00Z', end_time: '2026-06-03T10:30:00Z' },
      { count: 100, start_time: '2026-06-03T10:00:00Z', end_time: '2026-06-03T10:30:00Z' },
      { count: 'abc', start_time: '2026-06-03T11:00:00Z', end_time: '2026-06-03T11:30:00Z' },
    ],
    heart_rate: [
      { bpm: 70, time: '2026-06-03T10:00:00Z' },
      { bpm: 9999, time: '2026-06-03T10:01:00Z' },
    ],
    sleep: [
      { session_end_time: '2026-06-03T12:00:00Z', duration_seconds: 28800, stages: [{ stage: 'deep' }] },
    ],
  };

  it('drops duplicates and invalid values', () => {
    const recs = normalizePayload(payload, TZ);
    expect(recs.filter((r) => r.metric === 'steps')).toHaveLength(1);
    expect(recs.filter((r) => r.metric === 'heart_rate')).toHaveLength(1);
  });

  it('is idempotent: same payload yields the same keys', () => {
    const a = normalizePayload(payload, TZ).map((r) => `${r.metric}|${r.start_time}|${r.end_time}`);
    const b = normalizePayload(payload, TZ).map((r) => `${r.metric}|${r.start_time}|${r.end_time}`);
    expect(a).toEqual(b);
  });

  it('derives sleep start from duration and keeps stages', () => {
    const sleep = normalizePayload(payload, TZ).find((r) => r.metric === 'sleep')!;
    expect(sleep.start_time).toBe('2026-06-03T04:00:00.000Z');
    expect(sleep.details).toEqual({ stages: [{ stage: 'deep' }] });
  });

  it('tolerates garbage input', () => {
    expect(normalizePayload(null, TZ)).toEqual([]);
    expect(normalizePayload({ steps: 'x' }, TZ)).toEqual([]);
  });
});

describe('aggregateDay', () => {
  const rec = (r: Partial<HealthRecord> & Pick<HealthRecord, 'metric' | 'source' | 'value'>): HealthRecord => ({
    start_time: '2026-06-03T10:00:00.000Z',
    end_time: '2026-06-03T10:00:00.000Z',
    local_date: '2026-06-03',
    ...r,
  });

  it('sums device steps and ignores manual when the device has data', () => {
    const day = aggregateDay('2026-06-03', [
      rec({ metric: 'steps', source: 'health_connect', value: 3000 }),
      rec({ metric: 'steps', source: 'health_connect', value: 2000, start_time: '2026-06-03T14:00:00.000Z' }),
      rec({ metric: 'steps', source: 'manual', value: 9999 }),
    ]);
    expect(day.steps).toBe(5000);
  });

  it('falls back to manual values when there is no device data', () => {
    const day = aggregateDay('2026-06-03', [
      rec({ metric: 'steps', source: 'manual', value: 7000 }),
      rec({ metric: 'sleep', source: 'manual', value: 25200 }),
      rec({ metric: 'activity', source: 'manual', value: 45, details: { type: 'Yoga', kcal: 150 } }),
    ]);
    expect(day.steps).toBe(7000);
    expect(day.sleep_duration_seconds).toBe(25200);
    expect(day.active_minutes).toBe(45);
    expect(day.active_calories).toBe(150);
    expect(day.source).toBe('manual');
  });

  it('uses the longest device sleep session and the latest resting HR', () => {
    const day = aggregateDay('2026-06-03', [
      rec({ metric: 'sleep', source: 'health_connect', value: 3600 }),
      rec({ metric: 'sleep', source: 'health_connect', value: 27000, details: { stages: [1] } }),
      rec({ metric: 'resting_heart_rate', source: 'health_connect', value: 60, start_time: '2026-06-03T08:00:00.000Z' }),
      rec({ metric: 'resting_heart_rate', source: 'health_connect', value: 58, start_time: '2026-06-03T20:00:00.000Z' }),
    ]);
    expect(day.sleep_duration_seconds).toBe(27000);
    expect(day.sleep_stages).toEqual([1]);
    expect(day.resting_heart_rate).toBe(58);
  });
});

describe('recomputeDays', () => {
  it('paginates health_records beyond 1000 rows so late metrics are not dropped', async () => {
    const hrRows: HealthRecord[] = Array.from({ length: 1000 }, (_, i) => ({
      metric: 'heart_rate',
      source: 'health_connect',
      start_time: `2026-06-03T00:${String(i).padStart(4, '0')}`,
      end_time: `2026-06-03T00:${String(i).padStart(4, '0')}`,
      value: 70,
      local_date: '2026-06-03',
    }));
    const sleepRow: HealthRecord = {
      metric: 'sleep',
      source: 'health_connect',
      start_time: '2026-06-03T01:00:00Z',
      end_time: '2026-06-03T09:00:00Z',
      value: 28800,
      local_date: '2026-06-03',
    };
    const all = [...hrRows, sleepRow];
    let upserted: any[] = [];
    const client: any = {
      from: (table: string) => {
        if (table === 'health_records') {
          const chain: any = {
            select: () => chain,
            eq: () => chain,
            in: () => chain,
            order: () => chain,
            range: (from: number, to: number) => Promise.resolve({ data: all.slice(from, to + 1), error: null }),
          };
          return chain;
        }
        return {
          upsert: (rows: any[]) => { upserted = rows; return Promise.resolve({ error: null }); },
        };
      },
    };
    const res = await recomputeDays(client, 'u1', ['2026-06-03']);
    expect(res.error).toBeNull();
    expect(upserted[0].sleep_duration_seconds).toBe(28800);
  });

  it('uses the locked recompute_health_days RPC when available and falls back only if missing', async () => {
    const calls: any[] = [];
    const client: any = {
      rpc: (fn: string, args: unknown) => {
        calls.push({ fn, args });
        return Promise.resolve({ error: null });
      },
      from: () => { throw new Error('should not query tables when RPC succeeds'); },
    };
    expect(await recomputeDays(client, 'u1', ['2026-06-03', '2026-06-03'])).toEqual({ error: null });
    expect(calls).toEqual([{ fn: 'recompute_health_days', args: { p_user_id: 'u1', p_dates: ['2026-06-03'] } }]);

    const errClient: any = {
      rpc: () => Promise.resolve({ error: { code: '42501', message: 'denied' } }),
    };
    expect(await recomputeDays(errClient, 'u1', ['2026-06-03'])).toEqual({ error: 'denied' });
  });
});
