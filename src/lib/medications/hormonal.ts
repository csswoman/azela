/**
 * Hormonal contraception history (Fase 5).
 * Tracks method, start/end dates, mid-history changes, spotting, side effects, reminders, and wellbeing.
 * Used to suspend natural phase estimates wherever a hormonal method is active while preserving history for visits.
 */

export type HormonalMethod =
  | 'combined_pill'
  | 'progestin_pill'
  | 'patch'
  | 'ring'
  | 'implant'
  | 'hormonal_iud'
  | 'injection'
  | 'other';

export const HORMONAL_METHODS: HormonalMethod[] = [
  'combined_pill',
  'progestin_pill',
  'patch',
  'ring',
  'implant',
  'hormonal_iud',
  'injection',
  'other',
];

export const HORMONAL_METHOD_LABELS: Record<HormonalMethod, { es: string; en: string }> = {
  combined_pill: { es: 'Píldora combinada', en: 'Combined pill' },
  progestin_pill: { es: 'Píldora solo gestágeno', en: 'Progestin-only pill' },
  patch: { es: 'Parche', en: 'Patch' },
  ring: { es: 'Anillo vaginal', en: 'Vaginal ring' },
  implant: { es: 'Implante', en: 'Implant' },
  hormonal_iud: { es: 'DIU hormonal', en: 'Hormonal IUD' },
  injection: { es: 'Inyección', en: 'Injection' },
  other: { es: 'Otro método hormonal', en: 'Other hormonal method' },
};

export interface HormonalMethodChange {
  date: string; // YYYY-MM-DD
  fromMethod: HormonalMethod;
  toMethod: HormonalMethod;
  note?: string;
}

export interface HormonalRecord {
  id: string;
  method: HormonalMethod;
  brandOrName?: string;
  startDate: string; // YYYY-MM-DD
  endDate?: string | null; // YYYY-MM-DD (null/undefined means ongoing)
  reminderEnabled: boolean;
  reminderTime?: string | null; // HH:MM
  spottingDates: string[];
  sideEffects: string[];
  wellbeingNote?: string;
  changes: HormonalMethodChange[];
  createdAt: string;
}

const STORAGE_PREFIX = 'azela_hormonal_history_v1:';
const isIsoDate = (v: unknown): v is string => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v);

function storageKey(userId: string | null | undefined): string {
  return `${STORAGE_PREFIX}${userId || 'guest'}`;
}

export function sanitizeHormonalRecords(raw: unknown): HormonalRecord[] {
  if (!Array.isArray(raw)) return [];
  const validMethods = new Set<HormonalMethod>(HORMONAL_METHODS);
  const out: HormonalRecord[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const r = item as Record<string, unknown>;
    if (typeof r.id !== 'string' || !r.id.trim()) continue;
    if (!validMethods.has(r.method as HormonalMethod)) continue;
    if (!isIsoDate(r.startDate)) continue;
    const endDate = isIsoDate(r.endDate) && r.endDate >= r.startDate ? r.endDate : null;
    const spottingDates = Array.isArray(r.spottingDates)
      ? Array.from(new Set(r.spottingDates.filter(isIsoDate))).sort()
      : [];
    const sideEffects = Array.isArray(r.sideEffects)
      ? r.sideEffects.filter((s): s is string => typeof s === 'string' && s.trim().length > 0).map((s) => s.trim().slice(0, 80))
      : [];
    const changes: HormonalMethodChange[] = Array.isArray(r.changes)
      ? r.changes
          .filter((c): c is Record<string, unknown> => !!c && typeof c === 'object')
          .filter((c) => isIsoDate(c.date) && validMethods.has(c.fromMethod as HormonalMethod) && validMethods.has(c.toMethod as HormonalMethod))
          .map((c) => ({
            date: c.date as string,
            fromMethod: c.fromMethod as HormonalMethod,
            toMethod: c.toMethod as HormonalMethod,
            note: typeof c.note === 'string' && c.note.trim() ? c.note.trim().slice(0, 140) : undefined,
          }))
      : [];

    out.push({
      id: r.id.trim(),
      method: r.method as HormonalMethod,
      brandOrName: typeof r.brandOrName === 'string' && r.brandOrName.trim() ? r.brandOrName.trim().slice(0, 80) : undefined,
      startDate: r.startDate,
      endDate,
      reminderEnabled: Boolean(r.reminderEnabled),
      reminderTime: typeof r.reminderTime === 'string' && /^\d{2}:\d{2}$/.test(r.reminderTime) ? r.reminderTime : null,
      spottingDates,
      sideEffects,
      wellbeingNote: typeof r.wellbeingNote === 'string' && r.wellbeingNote.trim() ? r.wellbeingNote.trim().slice(0, 200) : undefined,
      changes,
      createdAt: typeof r.createdAt === 'string' ? r.createdAt : new Date().toISOString(),
    });
  }
  return out.sort((a, b) => b.startDate.localeCompare(a.startDate));
}

export function readHormonalHistory(userId: string | null | undefined): HormonalRecord[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(storageKey(userId));
    return raw ? sanitizeHormonalRecords(JSON.parse(raw)) : [];
  } catch {
    return [];
  }
}

export function saveHormonalRecord(userId: string | null | undefined, record: HormonalRecord): HormonalRecord[] {
  const current = readHormonalHistory(userId);
  const next = sanitizeHormonalRecords([record, ...current.filter((r) => r.id !== record.id)]);
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(storageKey(userId), JSON.stringify(next));
    } catch {
      // Ignore storage quota errors
    }
  }
  return next;
}

export function deleteHormonalRecord(userId: string | null | undefined, id: string): HormonalRecord[] {
  const next = readHormonalHistory(userId).filter((r) => r.id !== id);
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(storageKey(userId), JSON.stringify(next));
    } catch {
      // Ignore storage quota errors
    }
  }
  return next;
}

/**
 * Transitions from an active hormonal method to a new one on `changeDate`.
 * Closes the prior record (preserving full history for visits) and opens a new record linked via `changes`.
 */
export function changeHormonalMethod(
  records: readonly HormonalRecord[],
  activeId: string,
  newMethod: HormonalMethod,
  changeDate: string,
  options?: { brandOrName?: string; note?: string; reminderEnabled?: boolean; reminderTime?: string | null; newId?: string },
): HormonalRecord[] {
  const target = records.find((r) => r.id === activeId);
  if (!target) return [...records];
  const dayBefore = shiftIsoDate(changeDate, -1);
  const closed: HormonalRecord = {
    ...target,
    endDate: dayBefore >= target.startDate ? dayBefore : target.startDate,
  };
  const nextRecord: HormonalRecord = {
    id: options?.newId ?? `hc_${Date.now()}`,
    method: newMethod,
    brandOrName: options?.brandOrName,
    startDate: changeDate.slice(0, 10),
    endDate: null,
    reminderEnabled: options?.reminderEnabled ?? target.reminderEnabled,
    reminderTime: options?.reminderTime ?? target.reminderTime ?? null,
    spottingDates: [],
    sideEffects: [],
    wellbeingNote: undefined,
    changes: [
      {
        date: changeDate.slice(0, 10),
        fromMethod: target.method,
        toMethod: newMethod,
        note: options?.note,
      },
    ],
    createdAt: new Date().toISOString(),
  };
  return sanitizeHormonalRecords([
    nextRecord,
    closed,
    ...records.filter((r) => r.id !== activeId),
  ]);
}

function shiftIsoDate(iso: string, deltaDays: number): string {
  const [y, m, d] = iso.slice(0, 10).split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + deltaDays));
  const mm = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(dt.getUTCDate()).padStart(2, '0');
  return `${dt.getUTCFullYear()}-${mm}-${dd}`;
}

/**
 * Determines whether natural cycle phase estimates should be suspended on `targetDateIso`.
 * Returns the covering record if active on that date (or ongoing with no endDate).
 */
export function shouldSuppressPhaseEstimates(
  records: readonly HormonalRecord[],
  targetDateIso: string,
  onboardingSaysHormonal = false,
): { suppressed: boolean; activeRecord: HormonalRecord | null; reason: 'active_record' | 'onboarding' | null } {
  const day = targetDateIso.slice(0, 10);
  const covering = records.find((r) => r.startDate <= day && (!r.endDate || r.endDate >= day)) ?? null;
  if (covering) {
    return { suppressed: true, activeRecord: covering, reason: 'active_record' };
  }
  if (onboardingSaysHormonal) {
    return { suppressed: true, activeRecord: null, reason: 'onboarding' };
  }
  return { suppressed: false, activeRecord: null, reason: null };
}
