import { describe, expect, it, vi } from 'vitest';
import { analyzeMedia, generateJson, isRetryableGeminiError, withFallback } from './gemini.server';

const generateContent = vi.fn(async () => ({ response: { text: () => 'ok' } }));
vi.mock('@google/generative-ai', () => ({
  GoogleGenerativeAI: class {
    getGenerativeModel() {
      return { generateContent };
    }
  },
}));

describe('gemini fallback', () => {
  it('retries transient quota/5xx errors on the fallback model', async () => {
    const calls: string[] = [];
    const res = await withFallback(async (model) => {
      calls.push(model);
      if (model === 'flash') {
        const err: any = new Error('Resource exhausted');
        err.status = 429;
        throw err;
      }
      return 'ok';
    }, ['flash', 'pro']);

    expect(res).toBe('ok');
    expect(calls).toEqual(['flash', 'pro']);
  });

  it('does not fall back on permanent 4xx errors', async () => {
    const fn = vi.fn(async () => {
      const err: any = new Error('Invalid image');
      err.status = 400;
      throw err;
    });

    await expect(withFallback(fn, ['flash', 'pro'])).rejects.toThrow('Invalid image');
    expect(fn).toHaveBeenCalledTimes(1);
    expect(isRetryableGeminiError({ status: 400, message: '429 in message' })).toBe(false);
    expect(isRetryableGeminiError({ message: '503 Service Unavailable' })).toBe(true);
  });

  it('accepts uppercase data URL prefixes in analyzeMedia and generateJson', async () => {
    process.env.GEMINI_API_KEY = 'test-key';
    generateContent.mockClear();

    await expect(analyzeMedia('DATA:image/jpeg;BASE64,YWJj', 'describe')).resolves.toBe('ok');
    await expect(generateJson('extract', 'DATA:image/png;BASE64,YWJj')).resolves.toBe('ok');
    expect(generateContent).toHaveBeenCalledTimes(2);
  });
});
