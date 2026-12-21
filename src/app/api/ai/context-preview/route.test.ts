import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NextResponse } from 'next/server';

const h = vi.hoisted(() => ({
  tables: [] as string[],
  auth: { user: { id: 'u1' } } as any,
}));

vi.mock('@/lib/api/requireUser', () => ({
  requireUser: async () => h.auth,
}));
vi.mock('@/lib/supabase/server', () => ({
  createClient: async () => ({
    from: (table: string) => {
      h.tables.push(table);
      const q: any = new Proxy(() => q, {
        get: (_t, prop) =>
          prop === 'then'
            ? (res: (v: unknown) => void) => res({ data: null, error: null })
            : q,
        apply: () => q,
      });
      return q;
    },
  }),
}));

import { POST } from './route';

const post = (body: unknown) =>
  POST(new Request('http://x/api/ai/context-preview', { method: 'POST', body: JSON.stringify(body) }));

beforeEach(() => {
  h.tables = [];
  h.auth = { user: { id: 'u1' } };
  delete process.env.GEMINI_API_KEY;
});

describe('POST /api/ai/context-preview', () => {
  it('returns 401 when unauthenticated without reading tables', async () => {
    h.auth = { response: NextResponse.json({ error: 'Unauthorized' }, { status: 401 }) };
    const res = await post({
      intent: 'symptom_frequency',
      startDate: '2026-12-14',
      endDate: '2026-12-20',
      contextCategories: ['symptoms'],
    });
    expect(res.status).toBe(401);
    expect(h.tables).toEqual([]);
  });

  it('works without GEMINI_API_KEY, sets no-store, and reads only cycle_config when categories are empty', async () => {
    const res = await post({
      intent: 'symptom_frequency',
      startDate: '2026-12-14',
      endDate: '2026-12-20',
      contextCategories: [],
    });
    expect(res.status).toBe(200);
    expect(res.headers.get('Cache-Control')).toBe('private, no-store');
    expect(h.tables).toEqual(['cycle_config']);
    const data = await res.json();
    expect(data.previewToken).toBeTruthy();
    expect(data.explanationStatus).toBe('direct');
  });

  it('rejects unknown categories with 400 before reading tables', async () => {
    const res = await post({
      intent: 'symptom_frequency',
      startDate: '2026-12-14',
      endDate: '2026-12-20',
      contextCategories: ['secret_table'],
    });
    expect(res.status).toBe(400);
    expect(h.tables).toEqual([]);
  });
});
