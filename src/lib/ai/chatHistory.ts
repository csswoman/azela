import type { ChatMessage } from '@/types';
import { readUserJson, writeUserJson, type KeyStore } from '@/lib/privacy/userStorage';

export type ConversationKind = 'chat' | 'image' | 'video' | 'verified';

export interface SavedConversation {
  id: string;
  kind: ConversationKind;
  title: string;
  createdAt: string;
  updatedAt: string;
  messages: ChatMessage[];
}

export const AI_CONVERSATIONS_KEY = 'ai_conversations';
export const AI_FAVORITES_KEY = 'ai_favorites';
export const AI_VERIFIED_HISTORY_PREF_KEY = 'ai_verified_history_enabled';
export const MAX_CONVERSATIONS = 30;
export const MAX_MESSAGES_PER_CONVERSATION = 80;
export const MAX_FAVORITES = 50;
export const CONVERSATION_RETENTION_DAYS = 90;

/** Drops conversations whose last update is older than `retentionDays`. */
export function pruneExpiredConversations(
  list: SavedConversation[],
  nowMs: number = Date.now(),
  retentionDays: number = CONVERSATION_RETENTION_DAYS,
): SavedConversation[] {
  const cutoffMs = nowMs - retentionDays * 86_400_000;
  return list.filter((c) => {
    const ts = Date.parse(c.updatedAt);
    return Number.isNaN(ts) || ts >= cutoffMs;
  });
}

export interface FavoriteAnswer {
  id: string;
  question: string;
  text: string;
  intent?: string;
  windowLabel?: string;
  /** Whether the text was produced with no-numbers mode active. */
  hideNumbers: boolean;
  createdAt: string;
}

function validFavorite(f: unknown): f is FavoriteAnswer {
  if (!f || typeof f !== 'object') return false;
  const r = f as Record<string, unknown>;
  return (
    typeof r.id === 'string' &&
    typeof r.question === 'string' &&
    typeof r.text === 'string' &&
    typeof r.createdAt === 'string'
  );
}

/** Verified history is opt-in per account & device (defaults to false). */
export function loadVerifiedHistoryEnabled(userId: string | null, store?: KeyStore): boolean {
  const raw = readUserJson(userId, AI_VERIFIED_HISTORY_PREF_KEY, store);
  return raw === true;
}

export function saveVerifiedHistoryEnabled(userId: string | null, enabled: boolean, store?: KeyStore): void {
  writeUserJson(userId, AI_VERIFIED_HISTORY_PREF_KEY, enabled, store);
}

/** Independent saved favorites (never stores raw rows, candidates or preview tokens). */
export function loadFavorites(userId: string | null, store?: KeyStore): FavoriteAnswer[] {
  const raw = readUserJson(userId, AI_FAVORITES_KEY, store);
  if (!Array.isArray(raw)) return [];
  return raw
    .filter(validFavorite)
    .map((f) => ({ ...f, hideNumbers: f.hideNumbers === true }))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .slice(0, MAX_FAVORITES);
}

export function saveFavorites(
  userId: string | null,
  list: FavoriteAnswer[],
  store?: KeyStore,
): FavoriteAnswer[] {
  const trimmed = [...list]
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .slice(0, MAX_FAVORITES);
  writeUserJson(userId, AI_FAVORITES_KEY, trimmed, store);
  return trimmed;
}

export function upsertFavorite(list: FavoriteAnswer[], fav: FavoriteAnswer): FavoriteAnswer[] {
  const next = list.filter((f) => f.id !== fav.id);
  next.unshift(fav);
  return next.sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, MAX_FAVORITES);
}

export function removeFavorite(list: FavoriteAnswer[], id: string): FavoriteAnswer[] {
  return list.filter((f) => f.id !== id);
}

export function clearAllConversations(userId: string | null, store?: KeyStore): void {
  writeUserJson(userId, AI_CONVERSATIONS_KEY, [], store);
}

export function clearAllFavorites(userId: string | null, store?: KeyStore): void {
  writeUserJson(userId, AI_FAVORITES_KEY, [], store);
}

function validMessage(m: unknown): m is ChatMessage {
  if (!m || typeof m !== 'object') return false;
  const r = m as Record<string, unknown>;
  return (
    typeof r.id === 'string' &&
    (r.role === 'user' || r.role === 'model') &&
    typeof r.text === 'string'
  );
}

function validConversation(c: unknown): c is SavedConversation {
  if (!c || typeof c !== 'object') return false;
  const r = c as Record<string, unknown>;
  return (
    typeof r.id === 'string' &&
    (r.kind === 'chat' || r.kind === 'image' || r.kind === 'video' || r.kind === 'verified') &&
    typeof r.title === 'string' &&
    typeof r.createdAt === 'string' &&
    typeof r.updatedAt === 'string' &&
    Array.isArray(r.messages) &&
    r.messages.some(validMessage)
  );
}

export function loadConversations(
  userId: string | null,
  store?: KeyStore,
  nowMs: number = Date.now(),
): SavedConversation[] {
  const raw = readUserJson(userId, AI_CONVERSATIONS_KEY, store);
  if (!Array.isArray(raw)) return [];
  const parsed = raw
    .filter(validConversation)
    .map((c): SavedConversation => ({
      ...c,
      // Older releases stored direct summaries as ordinary chat turns.
      kind: c.id.startsWith('verified-') ? 'verified' : c.kind,
      messages: c.messages.filter(validMessage).slice(-MAX_MESSAGES_PER_CONVERSATION),
    }))
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  return pruneExpiredConversations(parsed, nowMs).slice(0, MAX_CONVERSATIONS);
}

export function saveConversations(
  userId: string | null,
  list: SavedConversation[],
  store?: KeyStore,
): SavedConversation[] {
  const trimmed = [...list]
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
    .slice(0, MAX_CONVERSATIONS)
    .map((c) => ({
      ...c,
      messages: c.messages.slice(-MAX_MESSAGES_PER_CONVERSATION),
    }));
  writeUserJson(userId, AI_CONVERSATIONS_KEY, trimmed, store);
  return trimmed;
}

export function upsertConversation(
  list: SavedConversation[],
  conv: SavedConversation,
): SavedConversation[] {
  const next = list.filter((c) => c.id !== conv.id);
  next.unshift({
    ...conv,
    messages: conv.messages.slice(-MAX_MESSAGES_PER_CONVERSATION),
  });
  return next
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
    .slice(0, MAX_CONVERSATIONS);
}

export function removeConversation(list: SavedConversation[], id: string): SavedConversation[] {
  return list.filter((c) => c.id !== id);
}

export function makeConversationTitle(
  text: string,
  kind: ConversationKind,
  lang: 'es' | 'en',
): string {
  const clean = text.trim().replace(/\s+/g, ' ');
  if (clean) return clean.length > 60 ? `${clean.slice(0, 57)}…` : clean;
  if (kind === 'image') return lang === 'es' ? 'Análisis de imagen' : 'Image analysis';
  if (kind === 'video') return lang === 'es' ? 'Análisis de video' : 'Video analysis';
  return lang === 'es' ? 'Nueva conversación' : 'New conversation';
}

export function formatConversationMarkdown(
  conv: SavedConversation,
  lang: 'es' | 'en',
): string {
  const es = lang === 'es';
  const kindLabel =
    conv.kind === 'verified' ? (es ? 'Resumen de datos' : 'Data summary') :
    conv.kind === 'image'
      ? (es ? 'Análisis de imagen' : 'Image analysis')
      : conv.kind === 'video'
        ? (es ? 'Análisis de video' : 'Video analysis')
        : (es ? 'Chat con Luna' : 'Chat with Luna');
  const lines = [
    `# ${conv.title}`,
    '',
    `- **Azela** · ${kindLabel}`,
    `- ${es ? 'Fecha' : 'Date'}: ${conv.updatedAt.slice(0, 16).replace('T', ' ')}`,
    '',
    '---',
    '',
  ];
  for (const m of conv.messages) {
    if (m.id === '1' && m.role === 'model') continue;
    const speaker = m.role === 'user' ? (es ? 'Tú' : 'You') : 'Luna';
    lines.push(`### ${speaker}`);
    lines.push('');
    lines.push(m.text);
    lines.push('');
  }
  return lines.join('\n').trimEnd() + '\n';
}

export function exportFilename(conv: SavedConversation): string {
  return `azela-luna-${conv.updatedAt.slice(0, 10)}.md`;
}
