import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { GET } from './route';

const { requireUser } = vi.hoisted(() => ({ requireUser: vi.fn() }));
vi.mock('@/lib/api/requireUser', () => ({ requireUser }));

beforeEach(() => {
  vi.resetAllMocks();
  requireUser.mockResolvedValue({ user: { id: 'u1' } });
});

afterEach(() => vi.unstubAllGlobals());

describe('GET /api/food/barcode', () => {
  it('rejects unauthenticated requests', async () => {
    requireUser.mockResolvedValue({ response: new Response(null, { status: 401 }) });
    const res = await GET(new Request('http://test/api/food/barcode?code=12345678'));
    expect(res.status).toBe(401);
  });

  it('validates barcode format', async () => {
    const res = await GET(new Request('http://test/api/food/barcode?code=abc'));
    expect(res.status).toBe(400);
  });

  it('returns 404 when Open Food Facts reports product not found', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(JSON.stringify({ status: 0 }), { status: 200 })));
    const res = await GET(new Request('http://test/api/food/barcode?code=12345678'));
    expect(res.status).toBe(404);
  });
});
