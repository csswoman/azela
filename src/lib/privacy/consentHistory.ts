import { readUserJson, writeUserJson, type KeyStore } from './userStorage';

export type ConsentAction = 'granted' | 'revoked';

export interface ConsentHistoryEntry {
  id: string;
  scope: string;
  labelEs: string;
  labelEn: string;
  action: ConsentAction;
  createdAt: string;
}

export const CONSENT_HISTORY_KEY = 'privacy_consent_history';
export const MAX_CONSENT_HISTORY = 100;
export const CONSENT_HISTORY_CHANGED_EVENT = 'azela-consent-history-changed';

function isValidEntry(v: unknown): v is ConsentHistoryEntry {
  if (!v || typeof v !== 'object') return false;
  const r = v as Record<string, unknown>;
  return (
    typeof r.id === 'string' &&
    typeof r.scope === 'string' &&
    typeof r.labelEs === 'string' &&
    typeof r.labelEn === 'string' &&
    (r.action === 'granted' || r.action === 'revoked') &&
    typeof r.createdAt === 'string'
  );
}

export function loadConsentHistory(userId: string | null, store?: KeyStore): ConsentHistoryEntry[] {
  const raw = readUserJson(userId, CONSENT_HISTORY_KEY, store);
  if (!Array.isArray(raw)) return [];
  return raw
    .filter(isValidEntry)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .slice(0, MAX_CONSENT_HISTORY);
}

export function recordConsentEvent(
  userId: string | null,
  input: {
    scope: string;
    labelEs: string;
    labelEn: string;
    action: ConsentAction;
  },
  nowIso: string = new Date().toISOString(),
  store?: KeyStore,
): ConsentHistoryEntry {
  const entry: ConsentHistoryEntry = {
    id: `ch-${nowIso}-${Math.random().toString(36).slice(2, 7)}`,
    scope: input.scope,
    labelEs: input.labelEs,
    labelEn: input.labelEn,
    action: input.action,
    createdAt: nowIso,
  };
  const next = [entry, ...loadConsentHistory(userId, store)].slice(0, MAX_CONSENT_HISTORY);
  writeUserJson(userId, CONSENT_HISTORY_KEY, next, store);
  if (typeof window !== 'undefined' && !store) {
    window.dispatchEvent(new Event(CONSENT_HISTORY_CHANGED_EVENT));
  }
  return entry;
}

export function clearConsentHistory(userId: string | null, store?: KeyStore): void {
  writeUserJson(userId, CONSENT_HISTORY_KEY, [], store);
  if (typeof window !== 'undefined' && !store) {
    window.dispatchEvent(new Event(CONSENT_HISTORY_CHANGED_EVENT));
  }
}
