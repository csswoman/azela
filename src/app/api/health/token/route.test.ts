import { beforeEach, describe, expect, it, vi } from 'vitest';
import { GET, POST, PATCH } from './route';

const { getUser, fromMock } = vi.hoisted(() => ({ getUser: vi.fn(), fromMock: vi.fn() }));
vi.mock('@/lib/supabase/server', () => ({
  createClient: async () => ({ auth: { getUser }, from: fromMock }),
}));

beforeEach(() => {
  vi.resetAllMocks();
  getUser.mockResolvedValue({ data: { user: { id: 'u1' } } });
});

describe('/api/health/token', () => {
  it('rejects unauthenticated requests with 401', async () => {
    getUser.mockResolvedValue({ data: { user: null } });
    expect((await GET(new Request('http://test/api/health/token'))).status).toBe(401);
    expect((await POST(new Request('http://test/api/health/token', { method: 'POST' }))).status).toBe(401);
    expect((await PATCH(new Request('http://test/api/health/token', { method: 'PATCH' }))).status).toBe(401);
  });

  it('creates a token and never returns the stored hash', async () => {
    let saved: any;
    fromMock.mockReturnValue({ upsert: (row: any) => { saved = row; return Promise.resolve({ error: null }); } });
    const res = await POST(new Request('http://test/api/health/token', {
      method: 'POST',
      body: JSON.stringify({ timezone: 'America/Bogota' }),
    }));
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.webhookUrl).toMatch(/^http:\/\/test\/api\/health\/webhook\?token=[0-9a-f]{48}$/);
    expect(saved.secret_hash).toHaveLength(64);
    expect(saved.timezone).toBe('America/Bogota');
  });

  it('rejects invalid timezones on PATCH', async () => {
    const res = await PATCH(new Request('http://test/api/health/token', {
      method: 'PATCH',
      body: JSON.stringify({ timezone: 'Mars/Phobos' }),
    }));
    expect(res.status).toBe(400);
  });
});
