import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';
import { GET } from './route';

const { getUser, fromMock } = vi.hoisted(() => ({ getUser: vi.fn(), fromMock: vi.fn() }));
vi.mock('@/lib/supabase/server', () => ({
  createClient: async () => ({ auth: { getUser }, from: fromMock }),
}));

beforeEach(() => {
  vi.resetAllMocks();
  getUser.mockResolvedValue({ data: { user: { id: 'u1' } } });
});

describe('GET /api/health/summary', () => {
  it('rejects unauthenticated callers with 401', async () => {
    getUser.mockResolvedValue({ data: { user: null } });
    const res = await GET(new NextRequest('http://test/api/health/summary?date=2026-06-03'));
    expect(res.status).toBe(401);
  });

  it('returns connected: false when no health_data row exists', async () => {
    const chain: any = { select: () => chain, eq: () => chain, maybeSingle: () => Promise.resolve({ data: null, error: null }) };
    fromMock.mockReturnValue(chain);
    const res = await GET(new NextRequest('http://test/api/health/summary?date=2026-06-03'));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ connected: false, date: '2026-06-03' });
  });

  it('returns the daily summary when present', async () => {
    const chain: any = {
      select: () => chain,
      eq: () => chain,
      maybeSingle: () => Promise.resolve({
        data: { date: '2026-06-03', steps: 8100, sleep_duration_seconds: 27000, synced_at: '2026-06-03T12:00:00Z' },
        error: null,
      }),
    };
    fromMock.mockReturnValue(chain);
    const res = await GET(new NextRequest('http://test/api/health/summary?date=2026-06-03'));
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ connected: true, date: '2026-06-03', steps: 8100, sleep_duration_seconds: 27000 });
  });
});
