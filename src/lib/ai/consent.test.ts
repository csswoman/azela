import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AI_CONSENTS_KEY, AI_CONSENT_KEY } from './consentKey';

const h = vi.hoisted(() => ({
  meta: {} as Record<string, unknown>,
  updateUser: vi.fn(),
  refreshSession: vi.fn(),
  fetchMock: vi.fn(),
}));

vi.mock('@/lib/supabase', () => ({
  supabase: {
    auth: {
      getSession: async () => ({ data: { session: { user: { user_metadata: h.meta } } } }),
      updateUser: h.updateUser,
      refreshSession: h.refreshSession,
    },
  },
}));

import {
  AI_CONSENT_EVENT,
  AI_CONSENT_REVOKED_EVENT,
  AiConsentDeclinedError,
  aiFetch,
  answerAiConsent,
  updateAiConsents,
} from './consent';

let bus: EventTarget;

beforeEach(() => {
  h.meta = {};
  h.updateUser.mockReset().mockImplementation(async ({ data }: { data: Record<string, unknown> }) => {
    h.meta = { ...h.meta, ...data };
    return { error: null };
  });
  h.refreshSession.mockReset().mockResolvedValue({ data: { session: null }, error: null });
  h.fetchMock.mockReset();

  bus = new EventTarget();
  vi.stubGlobal('window', {
    dispatchEvent: bus.dispatchEvent.bind(bus),
    addEventListener: bus.addEventListener.bind(bus),
    removeEventListener: bus.removeEventListener.bind(bus),
    localStorage: { getItem: () => 'en' },
  });
  vi.stubGlobal('fetch', h.fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('aiFetch and consent queue', () => {
  it('batches concurrent consent requests and proceeds once accepted', async () => {
    const prompts: string[][] = [];
    bus.addEventListener(AI_CONSENT_EVENT, (ev) => {
      prompts.push((ev as CustomEvent<{ scopes: string[] }>).detail.scopes);
    });
    h.fetchMock.mockResolvedValue(new Response(JSON.stringify({ ok: true }), { status: 200 }));

    const p1 = aiFetch('/api/ai/chat', { method: 'POST' }, 'chat');
    const p2 = aiFetch('/api/recipes/generate', { method: 'POST' }, 'food');
    await Promise.resolve();
    await Promise.resolve();

    expect(prompts[prompts.length - 1]).toEqual(['food', 'chat']);

    await answerAiConsent(true);
    const [r1, r2] = await Promise.all([p1, p2]);
    expect(r1.status).toBe(200);
    expect(r2.status).toBe(200);
    expect(h.updateUser).toHaveBeenCalledTimes(1);
    expect(h.fetchMock).toHaveBeenCalledTimes(2);
  });

  it('rejects waiting callers with AiConsentDeclinedError when declined', async () => {
    const req = aiFetch('/api/ai/chat', { method: 'POST' }, 'chat');
    await Promise.resolve();
    await Promise.resolve();

    await answerAiConsent(false);
    await expect(req).rejects.toBeInstanceOf(AiConsentDeclinedError);
    expect(h.fetchMock).not.toHaveBeenCalled();
  });

  it('prompts again and retries once when the server returns 403 ai_consent_required', async () => {
    h.meta = {
      [AI_CONSENT_KEY]: '2026-12-01T00:00:00.000Z',
      [AI_CONSENTS_KEY]: { chat: '2026-12-01T00:00:00.000Z', wellbeing: '2026-12-01T00:00:00.000Z' },
    };
    let revokedCount = 0;
    bus.addEventListener(AI_CONSENT_REVOKED_EVENT, () => { revokedCount++; });

    h.refreshSession.mockImplementation(async () => {
      h.meta = {
        [AI_CONSENT_KEY]: '2026-12-01T00:00:00.000Z',
        [AI_CONSENTS_KEY]: { chat: '2026-12-01T00:00:00.000Z', wellbeing: null },
      };
      return { data: { session: null }, error: null };
    });

    h.fetchMock
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ code: 'ai_consent_required', missingScopes: ['wellbeing'] }), { status: 403 }),
      )
      .mockResolvedValueOnce(new Response(JSON.stringify({ text: 'ok' }), { status: 200 }));

    bus.addEventListener(AI_CONSENT_EVENT, () => {
      void answerAiConsent(true, { wellbeing: true });
    });

    const res = await aiFetch('/api/ai/chat', { method: 'POST' }, ['chat', 'wellbeing']);
    expect(res.status).toBe(200);
    expect(revokedCount).toBe(1);
    expect(h.fetchMock).toHaveBeenCalledTimes(2);
  });

  it('emits AI_CONSENT_REVOKED_EVENT when chat or wellbeing consent is turned off', async () => {
    h.meta = {
      [AI_CONSENT_KEY]: '2026-12-01T00:00:00.000Z',
      [AI_CONSENTS_KEY]: { chat: '2026-12-01T00:00:00.000Z', food: '2026-12-01T00:00:00.000Z' },
    };
    let revokedCount = 0;
    bus.addEventListener(AI_CONSENT_REVOKED_EVENT, () => { revokedCount++; });

    expect(await updateAiConsents({ food: false })).toBe(true);
    expect(revokedCount).toBe(0);

    expect(await updateAiConsents({ chat: false })).toBe(true);
    expect(revokedCount).toBe(1);
  });
});
