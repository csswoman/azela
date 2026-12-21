import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NextResponse } from 'next/server';

const h = vi.hoisted(() => ({
  authCalls: 0,
  auth: { user: { id: 'u1' } } as any,
  gen: vi.fn(),
}));
vi.mock('@/lib/api/requireUser', () => ({
  requireUser: async () => h.auth,
  requireAiUser: async () => {
    h.authCalls += 1;
    return h.auth;
  },
  missingKey: () => NextResponse.json({ error: 'missing' }, { status: 500 }),
}));
vi.mock('@/lib/ai/gemini.server', () => ({ generateJson: h.gen }));
import { POST } from './route';

const post = (body: unknown) =>
  POST(new Request('http://x/api/labs/extract', { method: 'POST', body: JSON.stringify(body) }));

const validPdf = 'data:application/pdf;base64,JVBERi0=';

beforeEach(() => {
  h.authCalls = 0;
  h.auth = { user: { id: 'u1' } };
  h.gen.mockReset().mockResolvedValue('[]');
  process.env.GEMINI_API_KEY = 'k';
});

describe('POST /api/labs/extract', () => {
  it('rejects invalid MIME before consuming AI quota', async () => {
    const res = await post({ media: 'data:text/plain;base64,YQ==' });
    expect(res.status).toBe(400);
    expect(h.authCalls).toBe(0);
    expect(h.gen).not.toHaveBeenCalled();
  });

  it('returns guard response before calling Gemini', async () => {
    h.auth = { response: NextResponse.json({ error: 'x' }, { status: 403 }) };
    expect((await post({ media: validPdf })).status).toBe(403);
    expect(h.gen).not.toHaveBeenCalled();
  });

  it('normalizes extracted lab rows on success', async () => {
    h.gen.mockResolvedValue(JSON.stringify([{ label: 'TSH', value: '2.1', unit: 'mIU/L', date: '2026-11-01' }]));
    const res = await post({ media: validPdf, today: '2026-11-10' });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.rows).toHaveLength(1);
    expect(body.rows[0]).toMatchObject({ marker: 'tsh', value: 2.1, unit: 'mIU/L', date: '2026-11-01' });
  });
});
