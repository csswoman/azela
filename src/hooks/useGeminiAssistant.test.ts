import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const h = vi.hoisted(() => ({
  sessionUserId: null as string | null,
  authListeners: new Set<(event: string, session: { user: { id: string } } | null) => void>(),
  sendChatMessage: vi.fn(),
}));

vi.mock('react', async () => (await import('../test/hookHarness')).reactModule);
vi.mock('@/lib/supabase', () => ({
  supabase: {
    auth: {
      getSession: async () => ({
        data: { session: h.sessionUserId ? { user: { id: h.sessionUserId } } : null },
      }),
      onAuthStateChange: (cb: (event: string, session: { user: { id: string } } | null) => void) => {
        h.authListeners.add(cb);
        return { data: { subscription: { unsubscribe: () => h.authListeners.delete(cb) } } };
      },
    },
  },
}));
vi.mock('@/hooks/useCycleInfo', () => ({ useCycleInfo: () => ({ cycleInfo: null }) }));
vi.mock('@/services/geminiService', () => ({
  sendChatMessage: h.sendChatMessage,
  analyzeImage: vi.fn(),
  analyzeVideo: vi.fn(),
}));

import { cleanupHooks, flush, installBrowser, renderHook } from '../test/hookHarness';
import { AI_CONSENT_REVOKED_EVENT } from '@/lib/ai/consent';
import { AI_CONVERSATIONS_KEY, loadConversations, saveConversations } from '@/lib/ai/chatHistory';
import { useGeminiAssistant } from './useGeminiAssistant';

const emitAuth = (event: string, userId: string | null) => {
  h.sessionUserId = userId;
  const session = userId ? { user: { id: userId } } : null;
  h.authListeners.forEach((cb) => cb(event, session));
};

const initial = [{ id: '1', role: 'model' as const, text: 'Hola', createdAt: '2026-01-01T00:00:00.000Z' }];

let storage: ReturnType<typeof installBrowser>;

beforeEach(() => {
  storage = installBrowser();
  h.sessionUserId = null;
  h.authListeners.clear();
  h.sendChatMessage.mockReset().mockResolvedValue('Respuesta de prueba');
  (window as any).confirm = vi.fn(() => true);
});

afterEach(() => {
  cleanupHooks();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('useGeminiAssistant', () => {
  it('isolates direct summaries including those saved as chat by older clients', async () => {
    h.sessionUserId = 'owner';
    const hook = renderHook(() => useGeminiAssistant(initial, 'es'));
    await flush();
    hook.result.current.toggleVerifiedHistory(true);
    await flush();
    hook.result.current.saveVerifiedToHistory('Sin IA', 'SOLO_LOCAL');
    await flush();
    const [summary] = loadConversations('owner', storage);
    expect(summary.kind).toBe('verified');
    saveConversations('owner', [{ ...summary, kind: 'chat' }], storage);
    const restored = renderHook(() => useGeminiAssistant(initial, 'es'));
    await flush();
    expect(restored.result.current.selectConversation(summary.id)?.kind).toBe('verified');
    await flush();
    expect(restored.result.current.activeConversationId).toBeNull();
    await restored.result.current.handleSendMessage('Hola');
    expect(h.sendChatMessage.mock.calls[0][1]).toEqual([]);
    expect(JSON.stringify(h.sendChatMessage.mock.calls)).not.toContain('SOLO_LOCAL');
  });

  it('loads the signed-in account history when signing in from guest mode', async () => {
    saveConversations(
      'user-1',
      [
        {
          id: 'c-user-1',
          kind: 'chat',
          title: 'Pregunta previa',
          createdAt: '2026-01-02T00:00:00.000Z',
          updatedAt: '2026-01-02T00:00:00.000Z',
          messages: [
            ...initial,
            { id: 'u-1', role: 'user', text: 'Mi pregunta', createdAt: '2026-01-02T00:00:00.000Z' },
          ],
        },
      ],
      storage,
    );

    const hook = renderHook(() => useGeminiAssistant(initial, 'es'));
    await flush();
    expect(hook.result.current.conversations).toHaveLength(0);

    // Supabase emits INITIAL_SESSION(null) in guest mode, then SIGNED_IN(user-1) on login.
    emitAuth('INITIAL_SESSION', null);
    emitAuth('SIGNED_IN', 'user-1');
    await flush();

    expect(hook.result.current.conversations).toHaveLength(1);
    expect(hook.result.current.activeConversationId).toBe('c-user-1');

    await hook.result.current.handleSendMessage('Nueva duda');
    expect(loadConversations('user-1', storage)[0].messages.some((m) => m.text === 'Nueva duda')).toBe(true);
    expect(loadConversations(null, storage)).toHaveLength(0);
  });

  it('drops active conversation and context categories when AI consent is revoked', async () => {
    h.sessionUserId = 'user-1';
    const hook = renderHook(() => useGeminiAssistant(initial, 'es'));
    await flush();

    expect(hook.result.current.changeContextCategories(['cycle'])).toBe(true);
    await hook.result.current.handleSendMessage('Hola Luna');
    expect(hook.result.current.messages.length).toBeGreaterThan(1);
    expect(hook.result.current.contextCategories).toEqual(['cycle']);

    window.dispatchEvent(new Event(AI_CONSENT_REVOKED_EVENT));
    await flush();

    expect(hook.result.current.messages).toEqual(initial);
    expect(hook.result.current.activeConversationId).toBeNull();
    expect(hook.result.current.contextCategories).toEqual([]);
    expect(storage.getItem(`cs:u:user-1:${AI_CONVERSATIONS_KEY}`)).not.toBeNull();
  });
});
