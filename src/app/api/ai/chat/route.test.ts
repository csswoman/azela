import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NextResponse } from 'next/server';

const h = vi.hoisted(() => ({
  tables: [] as string[],
  auth: { user: { id: 'u1' } } as any,
  chat: vi.fn(),
  generateJson: vi.fn(),
  scopes: [] as any[],
  rowsByTable: {} as Record<string, any>,
}));
vi.mock('@/lib/api/requireUser', () => ({
  requireUser: async () => h.auth,
  requireAiUser: async (scope: any) => { h.scopes.push(scope); return h.auth; },
  missingKey: () => NextResponse.json({ error: 'missing' }, { status: 500 }),
}));
vi.mock('@/lib/ai/gemini.server', () => ({ chat: h.chat, generateJson: h.generateJson }));
vi.mock('@/lib/supabase/server', () => ({
  createClient: async () => ({
    from: (table: string) => {
      h.tables.push(table);
      const result = table in h.rowsByTable ? h.rowsByTable[table] : { data: null, error: null };
      const q: any = new Proxy(() => q, {
        get: (_t, prop) => (prop === 'then' ? (res: (v: unknown) => void) => res(result) : q),
        apply: () => q,
      });
      return q;
    },
  }),
}));
import { POST } from './route';
import { POST as previewPost } from '../context-preview/route';

const post = (body: unknown) => POST(new Request('http://x/api/ai/chat', { method: 'POST', body: JSON.stringify(body) }));

beforeEach(() => {
  h.tables = [];
  h.scopes = [];
  h.rowsByTable = {};
  h.auth = { user: { id: 'u1' } };
  h.chat.mockReset().mockResolvedValue('ok');
  h.generateJson.mockReset().mockResolvedValue('{"orderedFactIds":["f1"],"noteKey":"none"}');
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
  it('strips leading model messages after slicing long histories', async () => {
    const longHistory = Array.from({ length: 41 }, (_, i) => ({
      role: i % 2 === 0 ? 'user' : 'model',
      parts: [{ text: `msg-${i}` }],
    }));
    // 41 alternating items: slice(-40) starts at index 1 (role: 'model'), so the first item must be dropped.
    const res = await post({ message: 'hi', history: longHistory });
    expect(res.status).toBe(200);
    const sentHistory = h.chat.mock.calls.at(-1)![1];
    expect(sentHistory[0].role).toBe('user');
    expect(sentHistory.length).toBe(39);
  });

  it('returns 409 preview_stale when evidence changes between preview and verified send', async () => {
    const reqBody = {
      intent: 'symptom_frequency',
      symptomKey: 'fatigue',
      startDate: '2026-12-14',
      endDate: '2026-12-20',
      contextCategories: ['symptoms'],
      language: 'es',
    };
    h.rowsByTable = {
      cycle_config: { data: { display_prefs: { hideNumbers: false } }, error: null },
      pcos_symptoms: { data: [{ id: '1', date: '2026-12-20', fatigue: 1 }], error: null },
    };
    const pRes = await previewPost(new Request('http://x/api/ai/context-preview', { method: 'POST', body: JSON.stringify(reqBody) }));
    const preview = await pRes.json();

    // Mutate underlying data before calling /api/ai/chat
    h.rowsByTable.pcos_symptoms = { data: [{ id: '1', date: '2026-12-20', fatigue: 3 }], error: null };
    const cRes = await post({ ...reqBody, mode: 'verified', message: '¿Cómo voy?', previewToken: preview.previewToken });
    expect(cRes.status).toBe(409);
    expect(h.generateJson).not.toHaveBeenCalled();
  });

  it('uses direct fallback without leaking raw dates when Gemini returns invalid JSON', async () => {
    const reqBody = {
      intent: 'symptom_frequency',
      symptomKey: 'fatigue',
      startDate: '2026-12-14',
      endDate: '2026-12-20',
      contextCategories: ['symptoms'],
      language: 'es',
    };
    h.rowsByTable = {
      cycle_config: { data: { display_prefs: { hideNumbers: false } }, error: null },
      pcos_symptoms: { data: [{ id: '1', date: '2026-12-20', fatigue: 2 }], error: null },
    };
    const pRes = await previewPost(new Request('http://x/api/ai/context-preview', { method: 'POST', body: JSON.stringify(reqBody) }));
    const preview = await pRes.json();

    h.generateJson.mockResolvedValue('{"orderedFactIds":["invented_id"],"noteKey":"none"}');
    const cRes = await post({ ...reqBody, mode: 'verified', message: '¿Cómo voy?', previewToken: preview.previewToken });
    expect(cRes.status).toBe(200);
    const data = await cRes.json();
    expect(data.explanationStatus).toBe('fallback');
    expect(h.generateJson).toHaveBeenCalledTimes(1);
    const sentPrompt = String(h.generateJson.mock.calls[0][0]);
    expect(sentPrompt).not.toContain('2026-12-20');
  });
});
