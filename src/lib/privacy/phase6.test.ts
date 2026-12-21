import { describe, expect, it } from 'vitest';
import {
  hasAnyFeedback,
  loadMealFeedback,
  saveMealFeedbackEntry,
  toggleDiscomfort,
} from '@/lib/nutrition/mealFeedback';
import { recommendSessionVersion } from '@/lib/exercise/adaptiveMovement';
import {
  CONVERSATION_RETENTION_DAYS,
  loadConversations,
  pruneExpiredConversations,
  type SavedConversation,
} from '@/lib/ai/chatHistory';
import {
  clearConsentHistory,
  loadConsentHistory,
  recordConsentEvent,
} from '@/lib/privacy/consentHistory';
import { writeUserJson, type KeyStore } from '@/lib/privacy/userStorage';

function memoryStore(): KeyStore {
  const data = new Map<string, string>();
  return {
    get length() { return data.size; },
    key: (i: number) => Array.from(data.keys())[i] ?? null,
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => { data.set(k, v); },
    removeItem: (k: string) => { data.delete(k); },
  };
}

describe('Phase 6 · Nutrición: feedback opcional sin números', () => {
  it('mantiene "none" exclusivo frente a otras molestias', () => {
    expect(toggleDiscomfort(['bloating'], 'none')).toEqual(['none']);
    expect(toggleDiscomfort(['none'], 'bloating')).toEqual(['bloating']);
    expect(toggleDiscomfort(['bloating'], 'heaviness')).toEqual(['bloating', 'heaviness']);
    expect(toggleDiscomfort(['bloating', 'heaviness'], 'bloating')).toEqual(['heaviness']);
  });

  it('guarda y aísla por cuenta sin exigir cifras', () => {
    const store = memoryStore();
    expect(hasAnyFeedback({ satiety: null, satisfaction: null, discomforts: [] })).toBe(false);
    expect(saveMealFeedbackEntry('u1', { mealTitle: 'Bowl', satiety: null, satisfaction: null, discomforts: [] }, '2026-12-01T12:00:00Z', store)).toBeNull();

    const saved = saveMealFeedbackEntry(
      'u1',
      { mealTitle: 'Ensalada tibia', satiety: 'comfortable', satisfaction: 'high', discomforts: ['none'] },
      '2026-12-01T12:00:00Z',
      store,
    );
    expect(saved).not.toBeNull();
    expect(loadMealFeedback('u1', store)).toHaveLength(1);
    expect(loadMealFeedback('u2', store)).toHaveLength(0);
  });
});

describe('Phase 6 · Movimiento: recomendación según experiencia del día', () => {
  it('prioriza descanso con dolor intenso o baja energía tras mal descanso', () => {
    expect(recommendSessionVersion({ energy: 'high', pain: 'high', rested: true, availableMinutes: 45 }).version).toBe('rest');
    expect(recommendSessionVersion({ energy: 'low', pain: 'none', rested: false, availableMinutes: 45 }).version).toBe('rest');
  });

  it('sugiere versión suave con dolor leve, baja energía o poco descanso', () => {
    expect(recommendSessionVersion({ energy: 'medium', pain: 'mild', rested: true, availableMinutes: 40 }).version).toBe('gentle');
    expect(recommendSessionVersion({ energy: 'low', pain: 'none', rested: true, availableMinutes: 40 }).version).toBe('gentle');
    expect(recommendSessionVersion({ energy: 'medium', pain: 'none', rested: false, availableMinutes: 40 }).version).toBe('gentle');
  });

  it('sugiere versión corta cuando solo hay poco tiempo y completa en caso contrario', () => {
    expect(recommendSessionVersion({ energy: 'high', pain: 'none', rested: true, availableMinutes: 15 }).version).toBe('short');
    expect(recommendSessionVersion({ energy: 'high', pain: 'none', rested: true, availableMinutes: 40 }).version).toBe('full');
  });
});

describe('Phase 6 · Asistente: retención explícita de conversaciones', () => {
  const mkConv = (id: string, updatedAt: string): SavedConversation => ({
    id,
    kind: 'chat',
    title: id,
    createdAt: updatedAt,
    updatedAt,
    messages: [{ id: 'm1', role: 'user', text: 'hola' }],
  });

  it('descarta conversaciones más antiguas que CONVERSATION_RETENTION_DAYS', () => {
    const now = Date.parse('2026-12-21T12:00:00Z');
    const oldDate = new Date(now - (CONVERSATION_RETENTION_DAYS + 5) * 86_400_000).toISOString();
    const freshDate = new Date(now - 5 * 86_400_000).toISOString();
    const pruned = pruneExpiredConversations([mkConv('old', oldDate), mkConv('fresh', freshDate)], now);
    expect(pruned.map((c) => c.id)).toEqual(['fresh']);
  });

  it('aplica la retención al cargar desde almacenamiento', () => {
    const store = memoryStore();
    const now = Date.parse('2026-12-21T12:00:00Z');
    const oldDate = new Date(now - 120 * 86_400_000).toISOString();
    const freshDate = new Date(now - 2 * 86_400_000).toISOString();
    writeUserJson('u1', 'ai_conversations', [mkConv('old', oldDate), mkConv('fresh', freshDate)], store);
    expect(loadConversations('u1', store, now).map((c) => c.id)).toEqual(['fresh']);
  });
});

describe('Phase 6 · Privacidad: historial de consentimientos y revocaciones', () => {
  it('registra activaciones y revocaciones por cuenta y permite limpiar', () => {
    const store = memoryStore();
    recordConsentEvent('u1', { scope: 'ai:chat', labelEs: 'IA · Chat', labelEn: 'AI · Chat', action: 'granted' }, '2026-12-20T10:00:00Z', store);
    recordConsentEvent('u1', { scope: 'ai:chat', labelEs: 'IA · Chat', labelEn: 'AI · Chat', action: 'revoked' }, '2026-12-21T10:00:00Z', store);

    const list = loadConsentHistory('u1', store);
    expect(list).toHaveLength(2);
    expect(list[0].action).toBe('revoked');
    expect(list[1].action).toBe('granted');
    expect(loadConsentHistory('u2', store)).toHaveLength(0);

    clearConsentHistory('u1', store);
    expect(loadConsentHistory('u1', store)).toHaveLength(0);
  });
});
