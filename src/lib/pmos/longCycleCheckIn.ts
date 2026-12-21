import { readUserJson, writeUserJson } from '@/lib/privacy/userStorage';

export type LongCycleCheckInKind = 'not_yet' | 'spotting' | 'forgot_notice';

export interface LongCycleConfirmation {
  id: string;
  date: string;
  kind: LongCycleCheckInKind;
  cycleStart: string;
  daysWithoutPeriod: number;
  createdAt: string;
}

const STORAGE_KEY = 'long_cycle_confirmations';
const ISO_RE = /^\d{4}-\d{2}-\d{2}$/;

/** Validates stored confirmations and drops malformed entries. */
export function sanitizeLongCycleConfirmations(raw: unknown): LongCycleConfirmation[] {
  if (!Array.isArray(raw)) return [];
  const validKinds = new Set<string>(['not_yet', 'spotting', 'forgot_notice']);
  const out: LongCycleConfirmation[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object' || Array.isArray(item)) continue;
    const o = item as Record<string, unknown>;
    if (typeof o.id !== 'string' || !o.id) continue;
    if (typeof o.date !== 'string' || !ISO_RE.test(o.date)) continue;
    if (typeof o.cycleStart !== 'string' || !ISO_RE.test(o.cycleStart)) continue;
    if (!validKinds.has(String(o.kind))) continue;
    const days = typeof o.daysWithoutPeriod === 'number' && Number.isFinite(o.daysWithoutPeriod)
      ? Math.max(0, Math.round(o.daysWithoutPeriod))
      : 0;
    out.push({
      id: o.id,
      date: o.date,
      kind: o.kind as LongCycleCheckInKind,
      cycleStart: o.cycleStart,
      daysWithoutPeriod: days,
      createdAt: typeof o.createdAt === 'string' ? o.createdAt : new Date().toISOString(),
    });
  }
  return out.sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt));
}

export function readLongCycleConfirmations(userId: string | null): LongCycleConfirmation[] {
  return sanitizeLongCycleConfirmations(readUserJson(userId, STORAGE_KEY));
}

/**
 * Stores a dated confirmation (e.g. "my period hasn't arrived yet") without creating
 * a menstruation record in period history.
 */
export function saveLongCycleConfirmation(
  userId: string | null,
  input: { date: string; kind: LongCycleCheckInKind; cycleStart: string; daysWithoutPeriod: number },
): LongCycleConfirmation[] {
  const current = readLongCycleConfirmations(userId);
  const nextItem: LongCycleConfirmation = {
    id: `${input.date}-${input.kind}-${Date.now()}`,
    date: input.date.slice(0, 10),
    kind: input.kind,
    cycleStart: input.cycleStart.slice(0, 10),
    daysWithoutPeriod: Math.max(0, Math.round(input.daysWithoutPeriod)),
    createdAt: new Date().toISOString(),
  };
  const next = [nextItem, ...current].slice(0, 40);
  writeUserJson(userId, STORAGE_KEY, next);
  return next;
}

export function longCycleDoctorQuestion(days: number, lastStart: string, lang: 'es' | 'en'): string {
  if (lang === 'es') {
    return `Llevo ${days} días desde mi última regla registrada (${lastStart}). ¿Qué señales o pruebas conviene revisar en consulta y cuándo debería volver si sigue sin llegar?`;
  }
  return `It has been ${days} days since my last logged period (${lastStart}). What signs or tests should we review and when should I follow up if it still has not arrived?`;
}

export function longCycleCorrectionNote(lang: 'es' | 'en'): string {
  if (lang === 'es') {
    return 'Si añades o corriges una fecha anterior, Azela recalculará la duración de ese ciclo, el promedio y los patrones asociados. Los avisos activos se ajustarán automáticamente a la nueva fecha.';
  }
  return 'If you add or edit a past date, Azela will recalculate that cycle length, your average, and related patterns. Active alerts will adjust automatically to the new date.';
}
