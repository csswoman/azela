import { readUserJson, writeUserJson, type KeyStore } from './userStorage';

export type ExportFormat = 'pdf' | 'json' | 'csv';
export type ExportSource = 'report' | 'privacy';

export interface ExportHistoryEntry {
  id: string;
  format: ExportFormat;
  source: ExportSource;
  createdAt: string;
  /** Optional window in days for medical PDF reports. */
  rangeDays?: number;
  /** Optional count of sections or tables included (never raw health values). */
  itemCount?: number;
  /** Optional category label for CSV exports. */
  category?: string;
  /** True if some tables could not be read during JSON/CSV export. */
  incomplete?: boolean;
}

const HISTORY_KEY = 'export_history';
const MAX_HISTORY_ENTRIES = 25;
export const EXPORT_HISTORY_CHANGED_EVENT = 'cycle-sync-export-history-changed';

function isValidEntry(v: unknown): v is ExportHistoryEntry {
  if (!v || typeof v !== 'object') return false;
  const e = v as Partial<ExportHistoryEntry>;
  return (
    typeof e.id === 'string' &&
    (e.format === 'pdf' || e.format === 'json' || e.format === 'csv') &&
    (e.source === 'report' || e.source === 'privacy') &&
    typeof e.createdAt === 'string'
  );
}

export function loadExportHistory(userId: string | null, store?: KeyStore): ExportHistoryEntry[] {
  const raw = readUserJson(userId, HISTORY_KEY, store);
  if (!Array.isArray(raw)) return [];
  return raw.filter(isValidEntry);
}

export function recordExportEntry(
  userId: string | null,
  entry: Omit<ExportHistoryEntry, 'id' | 'createdAt'> & { createdAt?: string },
  store?: KeyStore,
): ExportHistoryEntry {
  const created: ExportHistoryEntry = {
    id: globalThis.crypto?.randomUUID?.() ?? `exp-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    createdAt: entry.createdAt ?? new Date().toISOString(),
    format: entry.format,
    source: entry.source,
    ...(entry.rangeDays !== undefined ? { rangeDays: entry.rangeDays } : {}),
    ...(entry.itemCount !== undefined ? { itemCount: entry.itemCount } : {}),
    ...(entry.category ? { category: entry.category } : {}),
    ...(entry.incomplete ? { incomplete: true } : {}),
  };
  const current = loadExportHistory(userId, store);
  const next = [created, ...current].slice(0, MAX_HISTORY_ENTRIES);
  writeUserJson(userId, HISTORY_KEY, next, store);
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new Event(EXPORT_HISTORY_CHANGED_EVENT));
  }
  return created;
}

export function clearExportHistory(userId: string | null, store?: KeyStore): void {
  writeUserJson(userId, HISTORY_KEY, [], store);
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new Event(EXPORT_HISTORY_CHANGED_EVENT));
  }
}
