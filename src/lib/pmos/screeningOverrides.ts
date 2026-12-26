import { readUserJson, writeUserJson } from '@/lib/privacy/userStorage';
import type { ScreeningChangeEvent, ScreeningKey, ScreeningOverride } from './screening';

export type ScreeningOverrides = Partial<Record<ScreeningKey, ScreeningOverride>>;

/** Storage name on the device and column name in `cycle_config`. */
export const SCREENING_OVERRIDES_NAME = 'screening_overrides';
const EVENT = 'cycle-sync-screening-overrides';
const VALID_KEYS = new Set<string>(['glucose', 'lipids', 'blood_pressure', 'vitamin_b12']);
const VALID_SOURCES = new Set<string>(['clinician', 'guideline', 'personal']);
const ISO_RE = /^\d{4}-\d{2}-\d{2}$/;

function sanitizeHistory(raw: unknown): ScreeningChangeEvent[] {
  if (!Array.isArray(raw)) return [];
  const out: ScreeningChangeEvent[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object' || Array.isArray(item)) continue;
    const o = item as Record<string, unknown>;
    if (typeof o.date !== 'string' || !ISO_RE.test(o.date.slice(0, 10))) continue;
    if (typeof o.summary !== 'string' || !o.summary.trim()) continue;
    out.push({
      date: o.date.slice(0, 10),
      field: typeof o.field === 'string' ? o.field : 'update',
      summary: o.summary.trim().slice(0, 160),
    });
  }
  return out.slice(0, 20);
}

export function sanitizeScreeningOverrides(raw: unknown): Partial<Record<ScreeningKey, ScreeningOverride>> {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  const out: Partial<Record<ScreeningKey, ScreeningOverride>> = {};
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    if (!VALID_KEYS.has(k) || !v || typeof v !== 'object' || Array.isArray(v)) continue;
    const o = v as Record<string, unknown>;
    const agreedDueDate =
      typeof o.agreedDueDate === 'string' && ISO_RE.test(o.agreedDueDate.slice(0, 10))
        ? o.agreedDueDate.slice(0, 10)
        : null;
    const externalCompletedDate =
      typeof o.externalCompletedDate === 'string' && ISO_RE.test(o.externalCompletedDate.slice(0, 10))
        ? o.externalCompletedDate.slice(0, 10)
        : null;
    const source = VALID_SOURCES.has(String(o.source))
      ? (o.source as ScreeningOverride['source'])
      : undefined;
    out[k as ScreeningKey] = {
      agreedDueDate,
      source,
      pendingReview: typeof o.pendingReview === 'boolean' ? o.pendingReview : false,
      externalCompletedDate,
      note: typeof o.note === 'string' ? o.note.slice(0, 240) : undefined,
      history: sanitizeHistory(o.history),
    };
  }
  return out;
}

export function readScreeningOverrides(userId: string | null): Partial<Record<ScreeningKey, ScreeningOverride>> {
  return sanitizeScreeningOverrides(readUserJson(userId, SCREENING_OVERRIDES_NAME));
}

export function writeScreeningOverrides(userId: string | null, value: ScreeningOverrides): void {
  if (typeof window === 'undefined') return;
  writeUserJson(userId, SCREENING_OVERRIDES_NAME, value);
  window.dispatchEvent(new Event(EVENT));
}

export function subscribeScreeningOverrides(listener: () => void): () => void {
  window.addEventListener(EVENT, listener);
  window.addEventListener('storage', listener);
  return () => {
    window.removeEventListener(EVENT, listener);
    window.removeEventListener('storage', listener);
  };
}

export function saveScreeningOverride(
  userId: string | null,
  key: ScreeningKey,
  patch: Partial<Omit<ScreeningOverride, 'history'>>,
  eventSummary: { date: string; field: string; summary: string },
): Partial<Record<ScreeningKey, ScreeningOverride>> {
  const current = readScreeningOverrides(userId);
  const prev = current[key] ?? {};
  const history: ScreeningChangeEvent[] = [
    { date: eventSummary.date.slice(0, 10), field: eventSummary.field, summary: eventSummary.summary.slice(0, 160) },
    ...(prev.history ?? []),
  ].slice(0, 20);
  const next: Partial<Record<ScreeningKey, ScreeningOverride>> = {
    ...current,
    [key]: { ...prev, ...patch, history },
  };
  writeScreeningOverrides(userId, next);
  return next;
}
