import { describe, it, expect } from 'vitest';
import {
  clearAllConversations,
  clearAllFavorites,
  exportFilename,
  formatConversationMarkdown,
  loadConversations,
  loadFavorites,
  loadVerifiedHistoryEnabled,
  makeConversationTitle,
  removeConversation,
  removeFavorite,
  saveConversations,
  saveFavorites,
  saveVerifiedHistoryEnabled,
  upsertConversation,
  upsertFavorite,
  type SavedConversation,
} from './chatHistory';
import type { KeyStore } from '@/lib/privacy/userStorage';

function memStore(): KeyStore {
  const m = new Map<string, string>();
  return {
    get length() { return m.size; },
    key: (i) => Array.from(m.keys())[i] ?? null,
    getItem: (k) => m.get(k) ?? null,
    setItem: (k, v) => { m.set(k, v); },
    removeItem: (k) => { m.delete(k); },
  };
}

describe('chatHistory', () => {
  it('saves, loads and isolates conversations per account', () => {
    const store = memStore();
    const conv: SavedConversation = {
      id: 'c1',
      kind: 'chat',
      title: 'Dolor de cabeza hoy',
      createdAt: '2026-12-01T10:00:00.000Z',
      updatedAt: '2026-12-01T10:05:00.000Z',
      messages: [
        { id: 'u1', role: 'user', text: '¿Por qué me duele tanto la cabeza hoy?' },
        { id: 'm1', role: 'model', text: 'Veo que registraste dolor 8/10.' },
      ],
    };
    saveConversations('user-a', [conv], store);
    expect(loadConversations('user-a', store)).toHaveLength(1);
    expect(loadConversations('user-b', store)).toEqual([]);
  });

  it('upserts and removes conversations keeping newest first', () => {
    const older: SavedConversation = {
      id: 'old',
      kind: 'chat',
      title: 'Hace una semana',
      createdAt: '2026-11-28T10:00:00.000Z',
      updatedAt: '2026-11-28T10:00:00.000Z',
      messages: [{ id: '1', role: 'user', text: 'Hola' }],
    };
    const newer: SavedConversation = {
      id: 'new',
      kind: 'image',
      title: 'Plato de almuerzo',
      createdAt: '2026-12-06T12:00:00.000Z',
      updatedAt: '2026-12-06T12:00:00.000Z',
      messages: [{ id: '2', role: 'model', text: 'Buen aporte de proteína.' }],
    };
    const merged = upsertConversation([older], newer);
    expect(merged.map((c) => c.id)).toEqual(['new', 'old']);
    expect(removeConversation(merged, 'old').map((c) => c.id)).toEqual(['new']);
  });

  it('formats markdown export without the synthetic initial greeting', () => {
    const conv: SavedConversation = {
      id: 'c1',
      kind: 'chat',
      title: makeConversationTitle('¿Qué ceno hoy con espinacas?', 'chat', 'es'),
      createdAt: '2026-12-06T20:00:00.000Z',
      updatedAt: '2026-12-06T20:05:00.000Z',
      messages: [
        { id: '1', role: 'model', text: 'Saludo inicial' },
        { id: 'u1', role: 'user', text: '¿Qué ceno hoy con espinacas?' },
        { id: 'm1', role: 'model', text: 'Tortilla de espinacas con queso fresco.' },
      ],
    };
    const md = formatConversationMarkdown(conv, 'es');
    expect(md).toContain('# ¿Qué ceno hoy con espinacas?');
    expect(md).toContain('### Tú');
    expect(md).toContain('### Luna');
    expect(md).not.toContain('Saludo inicial');
    expect(exportFilename(conv)).toBe('azela-luna-2026-12-06.md');
  });

  it('stores optional verified history pref and independent favorites per account', () => {
    const store = memStore();
    expect(loadVerifiedHistoryEnabled('user-a', store)).toBe(false);
    saveVerifiedHistoryEnabled('user-a', true, store);
    expect(loadVerifiedHistoryEnabled('user-a', store)).toBe(true);
    expect(loadVerifiedHistoryEnabled('user-b', store)).toBe(false);

    const fav = {
      id: 'fav-1',
      question: '¿Cómo ha evolucionado mi fatiga?',
      text: 'Registraste fatiga en 2 de 7 días evaluados.',
      hideNumbers: false,
      createdAt: '2026-12-20T10:00:00.000Z',
    };
    const next = upsertFavorite([], fav);
    saveFavorites('user-a', next, store);
    expect(loadFavorites('user-a', store)).toHaveLength(1);
    expect(loadFavorites('user-b', store)).toEqual([]);

    expect(removeFavorite(next, 'fav-1')).toEqual([]);
    clearAllFavorites('user-a', store);
    expect(loadFavorites('user-a', store)).toEqual([]);

    clearAllConversations('user-a', store);
    expect(loadConversations('user-a', store)).toEqual([]);
  });
});
