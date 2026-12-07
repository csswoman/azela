import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NextResponse } from 'next/server';
const h = vi.hoisted(() => ({ auth: { user: { id: 'u1' } } as any, gen: vi.fn(), save: vi.fn(), titles: vi.fn() }));
vi.mock('@/lib/api/requireUser', () => ({
  requireAiUser: async () => h.auth,
  missingKey: () => NextResponse.json({ error: 'missing' }, { status: 500 }),
}));
vi.mock('@/lib/supabase/admin', () => ({ createAdminClient: () => ({}) }));
vi.mock('@/lib/ai/gemini.server', () => ({ generateJson: h.gen }));
vi.mock('@/lib/recipes/catalog.server', () => ({ listCatalogTitles: h.titles, saveCatalogRecipes: h.save }));
import { POST } from './route';
const post = (body: unknown) => POST(new Request('http://x/api/recipes/generate', { method: 'POST', body: JSON.stringify(body) }));
beforeEach(() => {
  h.auth = { user: { id: 'u1' } };
  h.gen.mockReset().mockResolvedValue('not json');
  h.save.mockReset().mockResolvedValue({ saved: [] });
  h.titles.mockReset().mockResolvedValue([]);
  process.env.GEMINI_API_KEY = 'k';
  process.env.SUPABASE_SERVICE_ROLE_KEY = 's';
});
describe('POST /api/recipes/generate', () => {
  it('returns the guard response before calling the AI', async () => {
    h.auth = { response: NextResponse.json({ error: 'x' }, { status: 401 }) };
    expect((await post({ ingredients: ['egg'] })).status).toBe(401);
    expect(h.gen).not.toHaveBeenCalled();
  });
  it('requires the service key', async () => {
    delete process.env.SUPABASE_SERVICE_ROLE_KEY;
    expect((await post({ ingredients: ['egg'] })).status).toBe(500);
    expect(h.gen).not.toHaveBeenCalled();
  });
  it('rejects empty ingredients with 400', async () => {
    expect((await post({ ingredients: [] })).status).toBe(400);
    expect((await post(null)).status).toBe(400);
    expect(h.gen).not.toHaveBeenCalled();
  });
  it('returns 502 and saves nothing when the AI output is invalid', async () => {
    expect((await post({ ingredients: ['egg'] })).status).toBe(502);
    expect(h.save).not.toHaveBeenCalled();
  });
  it('does not expose provider errors', async () => {
    h.gen.mockRejectedValue(new Error('secret detail'));
    const res = await post({ ingredients: ['egg'] });
    expect(res.status).toBe(502);
    expect(JSON.stringify(await res.json())).not.toContain('secret');
  });
  it('saves the valid recipes and returns the save result', async () => {
    const recipe = { title: 'Omelette', ingredients: ['egg'], steps: ['Cook'] };
    h.gen.mockResolvedValue(JSON.stringify({ recipes: [recipe, { title: 'broken' }] }));
    h.save.mockResolvedValue({ saved: ['r1'] });
    const res = await post({ ingredients: ['egg'], language: 'en' });
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ saved: ['r1'] });
    const [, recipes, source] = h.save.mock.calls[0];
    expect(recipes).toHaveLength(1);
    expect(recipes[0]).toMatchObject({ title: 'Omelette', language: 'en' });
    expect(source).toBe('gemini');
  });

  it('blocks generated recipes containing declared allergens and retries once', async () => {
    const unsafe = { title: 'Quesadilla', ingredients: ['100 g queso', '1 tortilla'], steps: ['Calentar'] };
    const safe = { title: 'Tacos de pollo', ingredients: ['150 g pollo', '2 tortillas de maíz'], steps: ['Cocinar'] };
    h.gen
      .mockResolvedValueOnce(JSON.stringify({ recipes: [unsafe] }))
      .mockResolvedValueOnce(JSON.stringify({ recipes: [safe] }));
    h.save.mockResolvedValue({ saved: [{ id: 'r2', title: 'Tacos de pollo' }], duplicates: [] });

    const res = await post({ ingredients: ['pollo'], allergies: ['lacteos'], language: 'es' });
    expect(res.status).toBe(200);
    expect(h.gen).toHaveBeenCalledTimes(2);
    const [, recipes] = h.save.mock.calls[0];
    expect(recipes).toHaveLength(1);
    expect(recipes[0].title).toBe('Tacos de pollo');
  });

  it('returns 422 and saves nothing if all recipes still contain declared allergens after retry', async () => {
    const unsafe = { title: 'Pan con mantequilla', ingredients: ['2 rebanadas de pan', 'mantequilla'], steps: ['Untar'] };
    h.gen.mockResolvedValue(JSON.stringify({ recipes: [unsafe] }));

    const res = await post({ ingredients: ['pan'], allergies: ['lacteos'], language: 'es' });
    expect(res.status).toBe(422);
    expect(h.save).not.toHaveBeenCalled();
  });
});
