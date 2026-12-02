import { beforeEach, describe, expect, it, vi } from 'vitest';
const h = vi.hoisted(() => ({
  row: { data: { user_id: 'u1', timezone: 'UTC' }, error: null } as any,
  upsert: vi.fn(),
  recompute: vi.fn(),
}));
vi.mock('@/lib/supabase/admin', () => ({
  createAdminClient: () => ({
    from: () => ({ select: () => ({ eq: () => ({ maybeSingle: async () => h.row }) }) }),
  }),
}));
vi.mock('@/lib/health/records', async (orig) => ({
  ...(await orig<typeof import('@/lib/health/records')>()),
  upsertRecords: h.upsert,
  recomputeDays: h.recompute,
}));
import { NextRequest } from 'next/server';
import { POST } from './route';
const post = (body: string, headers: Record<string, string> = { authorization: 'Bearer secret' }) =>
  POST(new NextRequest('http://x/api/health/webhook', { method: 'POST', body, headers }));
const valid = JSON.stringify({ steps: [{ count: 100, start_time: '2025-01-01T08:00:00Z', end_time: '2025-01-01T09:00:00Z' }] });
beforeEach(() => {
  h.row = { data: { user_id: 'u1', timezone: 'UTC' }, error: null };
  h.upsert.mockReset().mockResolvedValue({ error: null });
  h.recompute.mockReset().mockResolvedValue({ error: null });
});
describe('POST /api/health/webhook', () => {
  it('rejects a missing token with 401', async () => {
    expect((await post(valid, {})).status).toBe(401);
    expect(h.upsert).not.toHaveBeenCalled();
  });
  it('rejects an unknown token with 401', async () => {
    h.row = { data: null, error: null };
    expect((await post(valid)).status).toBe(401);
    expect(h.upsert).not.toHaveBeenCalled();
  });
  it('rejects malformed JSON with 400', async () => {
    expect((await post('{nope')).status).toBe(400);
    expect(h.upsert).not.toHaveBeenCalled();
  });
  it('accepts a valid payload without error', async () => {
    const res = await post(valid);
    expect(res.status).toBe(200);
    expect((await res.json()).success).toBe(true);
  });
});
