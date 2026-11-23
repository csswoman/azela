import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { POST } from './route';

const { guard, generate } = vi.hoisted(() => ({ guard: vi.fn(), generate: vi.fn() }));
vi.mock('@/lib/api/requireUser', () => ({ requireAiUser: guard }));
vi.mock('@/lib/ai/gemini.server', () => ({ generateJson: generate }));

const post = (body: unknown) => POST(new Request('http://test/api/food/text-analyze', {
  method: 'POST',
  body: JSON.stringify(body),
}));

beforeEach(() => {
  vi.resetAllMocks();
  vi.stubEnv('GEMINI_API_KEY', 'test');
  guard.mockResolvedValue({ user: { id: 'test-user' } });
});

afterEach(() => vi.unstubAllEnvs());

describe('text meal analysis', () => {
  it('checks input and consent before calling Gemini', async () => {
    expect((await post({ description: 'a'.repeat(601) })).status).toBe(400);
    expect(guard).not.toHaveBeenCalled();
    guard.mockResolvedValue({ response: new Response(null, { status: 403 }) });
    expect((await post({ description: '1 huevo' })).status).toBe(403);
    expect(generate).not.toHaveBeenCalled();
  });

  it('returns normalized meal data and honors no-numbers mode', async () => {
    generate.mockResolvedValue(JSON.stringify({
      foods: [{ name: 'Huevo', kcal: { min: 70 } }],
      ingredients: ['Huevo'],
      calories: { min: 70 },
    }));
    const response = await post({ description: '1 huevo', language: 'es', hideNumbers: true });
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({ result: { foods: [{ name: 'Huevo' }], ingredients: ['Huevo'], calories: null } });
    expect(generate).toHaveBeenCalledWith(expect.stringContaining('Meal description (JSON string): "1 huevo"'));
  });

  it('rejects replies with no identified food', async () => {
    generate.mockResolvedValue('{}');
    expect((await post({ description: 'Hola' })).status).toBe(422);
  });
});
