import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';

const h = vi.hoisted(() => ({
  user: { id: 'u1' } as { id: string } | null,
  upsert: vi.fn(),
  recompute: vi.fn(),
  delResult: { data: { local_date: '2026-11-01' }, error: null } as any,
  gteDate: null as string | null,
}));

vi.mock('@/lib/supabase/server', () => ({
  createClient: async () => ({
    auth: { getUser: async () => ({ data: { user: h.user } }) },
    from: () => ({
      select: () => {
        const chain: any = {
          eq: () => chain,
          in: () => chain,
          gte: (_col: string, val: string) => { h.gteDate = val; return chain; },
          order: () => chain,
          then: (resolve: (v: unknown) => void) => resolve({ data: [], error: null }),
        };
        return chain;
      },
      delete: () => ({
        eq: () => ({
          eq: () => ({
            eq: () => ({
              select: () => ({ maybeSingle: async () => h.delResult }),
            }),
          }),
        }),
      }),
    }),
  }),
}));
vi.mock('@/lib/health/records', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/health/records')>();
  return {
    ...actual,
    upsertRecords: h.upsert,
    recomputeDays: h.recompute,
  };
});

import { DELETE, GET, POST } from './route';

const post = (body: unknown) =>
  POST(new NextRequest('http://x/api/health/manual', { method: 'POST', body: JSON.stringify(body) }));

beforeEach(() => {
  h.user = { id: 'u1' };
  h.upsert.mockReset().mockResolvedValue({ error: null });
  h.recompute.mockReset().mockResolvedValue({ error: null });
  h.delResult = { data: { local_date: '2026-11-01' }, error: null };
  h.gteDate = null;
});

describe('/api/health/manual', () => {
  it('computes the GET date window from the caller local date', async () => {
    const res = await GET(new NextRequest('http://x/api/health/manual?days=14&date=2026-12-08'));
    expect(res.status).toBe(200);
    expect(h.gteDate).toBe('2026-11-25');
  });

  it('returns 401 when unauthenticated', async () => {
    h.user = null;
    expect((await post({ type: 'steps', date: '2026-11-01', steps: 5000 })).status).toBe(401);
  });

  it('validates steps input and recomputes the day', async () => {
    expect((await post({ type: 'steps', date: '2026-11-01', steps: -5 })).status).toBe(400);
    const res = await post({ type: 'steps', date: '2026-11-01', steps: 5000 });
    expect(res.status).toBe(200);
    expect(h.upsert).toHaveBeenCalledTimes(1);
    expect(h.recompute).toHaveBeenCalledWith(expect.anything(), 'u1', ['2026-11-01']);
  });

  it('DELETE rejects bad UUID and recomputes local_date when deleted', async () => {
    const bad = await DELETE(new NextRequest('http://x/api/health/manual?id=bad', { method: 'DELETE' }));
    expect(bad.status).toBe(400);

    const ok = await DELETE(
      new NextRequest('http://x/api/health/manual?id=11111111-1111-1111-1111-111111111111', { method: 'DELETE' })
    );
    expect(ok.status).toBe(200);
    expect(h.recompute).toHaveBeenCalledWith(expect.anything(), 'u1', ['2026-11-01']);
  });
});
