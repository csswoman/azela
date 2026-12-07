import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NextResponse } from 'next/server';

const h = vi.hoisted(() => ({ tables: [] as string[], auth: { user: { id: 'u1' } } as any, chat: vi.fn(), scopes: [] as any[] }));
vi.mock('@/lib/api/requireUser', () => ({
  requireAiUser: async (scope: any) => { h.scopes.push(scope); return h.auth; },
  missingKey: () => NextResponse.json({ error: 'missing' }, { status: 500 }),
}));
vi.mock('@/lib/ai/gemini.server', () => ({ chat: h.chat }));
vi.mock('@/lib/supabase/server', () => ({
  createClient: async () => ({
    from: (table: string) => {
      h.tables.push(table);
      const q: any = new Proxy(() => q, {
        get: (_t, prop) => (prop === 'then' ? (res: (v: unknown) => void) => res({ data: null, error: null }) : q),
        apply: () => q,
      });
      return q;
    },
  }),
}));
import { POST } from './route';

const post = (body: unknown) => POST(new Request('http://x/api/ai/chat', { method: 'POST', body: JSON.stringify(body) }));

beforeEach(() => {
  h.tables = [];
  h.scopes = [];
  h.auth = { user: { id: 'u1' } };
  h.chat.mockReset().mockResolvedValue('ok');
  process.env.GEMINI_API_KEY = 'k';
});

describe('POST /api/ai/chat', () => {
  it('returns the guard response without calling Google or reading records', async () => {
    h.auth = { response: NextResponse.json({ error: 'x' }, { status: 403 }) };
    expect((await post({ message: 'hi', contextCategories: ['labs'] })).status).toBe(403);
    expect(h.chat).not.toHaveBeenCalled();
    expect(h.tables).toEqual([]);
  });
  it('reads no health records when the selection is missing (old clients) or empty', async () => {
    for (const body of [{ message: 'hi' }, { message: 'hi', contextCategories: [] }]) {
      h.tables = [];
      expect((await post(body)).status).toBe(200);
      expect(h.tables).toEqual(['cycle_config']); // display_prefs only
      expect(h.chat.mock.calls.at(-1)![3]).toContain('No health records attached');
    }
  });
  it('rejects invalid or unknown selections with 400 before any read', async () => {
    for (const contextCategories of ['labs', [1], ['users'], null]) {
      expect((await post({ message: 'hi', contextCategories })).status).toBe(400);
    }
    expect(h.chat).not.toHaveBeenCalled();
    expect(h.tables).toEqual([]);
  });
  it('reads only the selected categories and requires wellbeing consent when wellbeing is attached', async () => {
    expect((await post({ message: 'hi', contextCategories: ['labs'] })).status).toBe(200);
    expect(h.tables.sort()).toEqual(['cycle_config', 'lab_results']);
    expect(h.scopes.at(-1)).toEqual(['chat']);

    expect((await post({ message: 'hi', contextCategories: ['wellbeing'] })).status).toBe(200);
    expect(h.scopes.at(-1)).toEqual(['chat', 'wellbeing']);
  });
  it('does not expose provider errors', async () => {
    h.chat.mockRejectedValue(new Error('secret detail'));
    const res = await post({ message: 'hi' });
    expect(res.status).toBe(502);
    expect(JSON.stringify(await res.json())).not.toContain('secret');
  });
  it('filters malformed history entries before calling Gemini', async () => {
    const res = await post({
      message: 'hi',
      history: [null, { role: 'user' }, { role: 'system', parts: [{ text: 'x' }] }, { role: 'user', parts: [{ text: 'hola' }] }],
    });
    expect(res.status).toBe(200);
    expect(h.chat.mock.calls.at(-1)![1]).toEqual([{ role: 'user', parts: [{ text: 'hola' }] }]);
  });
});
