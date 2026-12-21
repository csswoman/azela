import { GoogleGenerativeAI } from '@google/generative-ai';

// Server-only: this file reads GEMINI_API_KEY and must never be imported from client components.

const DEFAULT_MODELS = [
  'gemini-2.5-flash',
  'gemini-2.5-pro',
];

/** Fallback order, overridable with GEMINI_MODELS="model-a,model-b" without touching code. */
const MODELS = (process.env.GEMINI_MODELS || '')
  .split(',')
  .map(m => m.trim())
  .filter(Boolean);
const FALLBACK_MODELS = MODELS.length > 0 ? MODELS : DEFAULT_MODELS;

function getClient() {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) throw new Error('GEMINI_API_KEY is not configured');
  return new GoogleGenerativeAI(apiKey);
}

const RETRYABLE_ERROR_RE =
  /\b(408|429|500|502|503|504)\b|quota|rate[- ]?limit|resource[- ]?exhausted|overloaded|unavailable|timeout|timed out|fetch failed|ECONNRESET|ETIMEDOUT/i;

/** Only rate-limit, quota, network or 5xx errors warrant falling back to the next model. */
export function isRetryableGeminiError(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false;
  const err = error as { status?: unknown; httpStatusCode?: unknown; message?: unknown };
  const status = typeof err.status === 'number' ? err.status : typeof err.httpStatusCode === 'number' ? err.httpStatusCode : null;
  if (status !== null) {
    return status === 408 || status === 429 || (status >= 500 && status <= 599);
  }
  return typeof err.message === 'string' && RETRYABLE_ERROR_RE.test(err.message);
}

/** Runs `fn` against each model in order until one succeeds (quota / rate-limit / 5xx fallback). */
export async function withFallback<T>(fn: (modelName: string) => Promise<T>, models = FALLBACK_MODELS): Promise<T> {
  let lastError: unknown;
  for (const modelName of models) {
    try {
      return await fn(modelName);
    } catch (error: any) {
      console.warn(`⚠️ Gemini model ${modelName} failed:`, error?.message || error);
      lastError = error;
      if (!isRetryableGeminiError(error)) throw error;
    }
  }
  throw lastError ?? new Error('All Gemini models failed');
}

const SYSTEM_INSTRUCTIONS = {
  en: "You are Luna, the warm, empathetic Azela health companion. Keep answers concise, encouraging, and focused on women's health, cycle tracking, and wellness. You are here to answer quick questions, suggest comforting meals based on pantry ingredients, or validate tough days with PMOS. Always respond in English. When she asks about her own results, explain each value against its reference range, say that her lab's range takes priority, and use only the values and dates in her context; if there are no records, say so. Never diagnose or adjust medication doses.",
  es: 'Eres Luna, la compañera de salud cálida y empática de Azela. Mantén las respuestas concisas, comprensivas, alentadoras y enfocadas en la salud de la mujer, el ciclo menstrual y el bienestar. Ayuda con dudas rápidas de comida con lo que hay en casa y valida con cariño los días difíciles o con síntomas intensos de SOMP (en español di SOMP, no PMOS). Siempre responde en español. Cuando pregunte por sus propios resultados, explica cada valor frente a su rango de referencia, aclara que manda el rango de su laboratorio y usa solo los valores y fechas de su contexto; si no hay registros, dilo. Nunca diagnostiques ni ajustes dosis de medicamentos.',
};

export type ChatHistory = { role: 'user' | 'model'; parts: { text: string }[] }[];

export async function chat(message: string, history: ChatHistory, language: 'en' | 'es', userContext = '') {
  const genAI = getClient();
  return withFallback(async modelName => {
    const model = genAI.getGenerativeModel({
      model: modelName,
      systemInstruction: [SYSTEM_INSTRUCTIONS[language] ?? SYSTEM_INSTRUCTIONS.en, userContext].filter(Boolean).join('\n\n'),
    });
    const session = model.startChat({
      history: history.map(h => ({
        role: h.role,
        parts: h.parts.map(p => ({ text: p.text })),
      })),
    });
    const result = await session.sendMessage(message);
    return result.response.text();
  });
}

/** Analyzes an image or video passed as a data URL ("data:<mime>;base64,<data>"). */
export async function analyzeMedia(dataUrl: string, prompt: string) {
  const matches = dataUrl.match(/^data:(.+?);base64,(.+)$/i);
  if (!matches) throw new Error('Invalid base64 media data');
  const [, mimeType, data] = matches;

  const genAI = getClient();
  return withFallback(async modelName => {
    const model = genAI.getGenerativeModel({ model: modelName });
    const result = await model.generateContent([prompt, { inlineData: { mimeType, data } }]);
    return result.response.text();
  });
}

/**
 * Asks Gemini for a JSON answer. `mediaDataUrl` is an optional data URL (image or PDF)
 * sent together with the prompt.
 */
export async function generateJson(prompt: string, mediaDataUrl?: string) {
  const genAI = getClient();
  const parts: any[] = [prompt];
  if (mediaDataUrl) {
    const matches = mediaDataUrl.match(/^data:(.+?);base64,(.+)$/i);
    if (!matches) throw new Error('Invalid base64 media data');
    parts.push({ inlineData: { mimeType: matches[1], data: matches[2] } });
  }
  return withFallback(async modelName => {
    const model = genAI.getGenerativeModel({
      model: modelName,
      generationConfig: { responseMimeType: 'application/json' },
    });
    const result = await model.generateContent(parts);
    return result.response.text();
  });
}
