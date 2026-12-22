import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NextResponse } from 'next/server';

const h = vi.hoisted(() => ({
  authCalls: 0,
  scopes: [] as any[],
  auth: { user: { id: 'u1' } } as any,
  analyze: vi.fn(),
  genJson: vi.fn(),
}));
vi.mock('@/lib/api/requireUser', () => ({
  requireUser: async () => h.auth,
  requireAiUser: async (scope: any) => {
    h.authCalls += 1;
    h.scopes.push(scope);
    return h.auth;
  },
  missingKey: () => NextResponse.json({ error: 'missing' }, { status: 500 }),
}));
vi.mock('@/lib/ai/gemini.server', () => ({ analyzeMedia: h.analyze, generateJson: h.genJson }));
import { POST } from './route';

const post = (body: unknown) =>
  POST(new Request('http://x/api/ai/analyze', { method: 'POST', body: JSON.stringify(body) }));

const validImage = 'data:image/jpeg;base64,/9j/4AAQ';

beforeEach(() => {
  h.authCalls = 0;
  h.scopes = [];
  h.auth = { user: { id: 'u1' } };
  h.analyze.mockReset().mockResolvedValue('ok');
  h.genJson.mockReset().mockResolvedValue('{"ok":true}');
  process.env.GEMINI_API_KEY = 'k';
});

describe('POST /api/ai/analyze', () => {
  it('rejects invalid media before consuming AI quota', async () => {
    const res = await post({ media: 'https://example.com/img.png' });
    expect(res.status).toBe(400);
    expect(h.authCalls).toBe(0);
    expect(h.analyze).not.toHaveBeenCalled();
  });

  it('returns guard response before calling Gemini', async () => {
    h.auth = { response: NextResponse.json({ error: 'x' }, { status: 401 }) };
    expect((await post({ media: validImage })).status).toBe(401);
    expect(h.analyze).not.toHaveBeenCalled();
  });

  it('routes json format to generateJson with food scope and text to analyzeMedia with media scope', async () => {
    expect((await post({ media: validImage, format: 'json', prompt: 'parse' })).status).toBe(200);
    expect(h.genJson).toHaveBeenCalledWith('parse', validImage);
    expect(h.scopes.at(-1)).toBe('food');
    expect((await post({ media: validImage, prompt: 'describe' })).status).toBe(200);
    expect(h.analyze).toHaveBeenCalledWith(validImage, 'describe');
    expect(h.scopes.at(-1)).toBe('media');
  });

  it('uses server-side prompt and food scope for receipt and kitchen purposes, rejecting video', async () => {
    const bad = await post({ media: 'data:video/mp4;base64,AAAA', kind: 'video', purpose: 'receipt' });
    expect(bad.status).toBe(400);
    expect(h.authCalls).toBe(0);

    const resReceipt = await post({ media: validImage, purpose: 'receipt', language: 'es' });
    expect(resReceipt.status).toBe(200);
    expect(h.scopes.at(-1)).toBe('food');
    expect(h.genJson).toHaveBeenCalled();

    const resKitchen = await post({ media: validImage, purpose: 'kitchen', language: 'en' });
    expect(resKitchen.status).toBe(200);
    expect(h.scopes.at(-1)).toBe('food');
  });
});
