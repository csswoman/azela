import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { GET } from './route';

const { requireUser } = vi.hoisted(() => ({ requireUser: vi.fn() }));
vi.mock('@/lib/api/requireUser', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/api/requireUser')>();
  return { ...actual, requireUser };
});

beforeEach(() => {
  vi.resetAllMocks();
  vi.stubEnv('NEWSAPI_KEY', 'test-key');
  requireUser.mockResolvedValue({ user: { id: 'u1' } });
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe('GET /api/articles', () => {
  it('rejects unauthenticated requests', async () => {
    requireUser.mockResolvedValue({ response: new Response(null, { status: 401 }) });
    const res = await GET(new Request('http://test/api/articles?q=pcos'));
    expect(res.status).toBe(401);
  });

  it('requires query parameter q within 120 chars', async () => {
    expect((await GET(new Request('http://test/api/articles'))).status).toBe(400);
    expect((await GET(new Request(`http://test/api/articles?q=${'a'.repeat(121)}`))).status).toBe(400);
  });

  it('returns 502 without leaking provider errors when NewsAPI fails', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(JSON.stringify({ message: 'secret key invalid' }), { status: 401 })));
    const res = await GET(new Request('http://test/api/articles?q=pcos&language=es'));
    expect(res.status).toBe(502);
    expect(await res.json()).toEqual({ status: 'error', message: 'Failed to contact news service' });
  });
});
