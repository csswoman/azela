import type { PMOSSymptomEntry } from '@/types';
import {
  SYMPTOM_KEYS,
  scoresFromEntry,
  symptomLabel,
  type Severity,
  type SymptomKey,
} from './symptomCatalog';

export type SymptomChangeStatus = 'resolved' | 'improved' | 'same' | 'worsened';
export type InterferenceLevel = 0 | 1 | 2 | 3;

export interface SymptomDayDetail {
  status?: SymptomChangeStatus;
  interference?: InterferenceLevel;
}

export type SymptomDetailsByDate = Record<string, Partial<Record<SymptomKey, SymptomDayDetail>>>;

export type FocusDurationWeeks = 2 | 4 | 8 | null;

export interface SymptomFocusConfig {
  keys: SymptomKey[];
  durationWeeks: FocusDurationWeeks;
  /** ISO YYYY-MM-DD when the monitoring window started. */
  startedAt: string;
}

export const SYMPTOM_STATUS_OPTIONS: {
  value: SymptomChangeStatus;
  es: string;
  en: string;
}[] = [
  { value: 'resolved', es: 'Desapareció', en: 'Resolved' },
  { value: 'improved', es: 'Mejoró', en: 'Improved' },
  { value: 'same', es: 'Sigue igual', en: 'Same' },
  { value: 'worsened', es: 'Empeoró', en: 'Worsened' },
];

export const INTERFERENCE_OPTIONS: {
  value: InterferenceLevel;
  es: string;
  en: string;
}[] = [
  { value: 0, es: 'Nada', en: 'None' },
  { value: 1, es: 'Un poco', en: 'A little' },
  { value: 2, es: 'Bastante', en: 'Quite a bit' },
  { value: 3, es: 'Mucha', en: 'A lot' },
];

export function statusLabel(status: SymptomChangeStatus, lang: 'es' | 'en'): string {
  const item = SYMPTOM_STATUS_OPTIONS.find((opt) => opt.value === status);
  return item ? item[lang] : status;
}

export function interferenceLabel(level: InterferenceLevel, lang: 'es' | 'en'): string {
  const item = INTERFERENCE_OPTIONS.find((opt) => opt.value === level);
  return item ? item[lang] : String(level);
}

/**
 * Given yesterday's severity (1..3) and the user's chosen change status,
 * returns the new severity for today (0..3).
 *
 * - resolved -> 0 (explicitly absent, distinct from unrated/undefined)
 * - improved -> lowers severity by 1, floored at 1 (still present, distinct from absent)
 * - same -> preserves previous severity (at least 1)
 * - worsened -> raises severity by 1, capped at 3
 */
export function resolveSeverityFromStatus(
  previousSeverity: Severity | undefined,
  status: SymptomChangeStatus,
): Severity {
  const base = previousSeverity && previousSeverity > 0 ? previousSeverity : 1;
  switch (status) {
    case 'resolved':
      return 0;
    case 'improved':
      return Math.max(1, base - 1) as Severity;
    case 'same':
      return base as Severity;
    case 'worsened':
      return Math.min(3, base + 1) as Severity;
  }
}

export interface PreviousDaySymptom {
  key: SymptomKey;
  previousSeverity: Severity;
  label: string;
}

/**
 * Extracts active symptoms (score > 0) from the previous day's entry, ordered by severity descending.
 */
export function getPreviousDayActiveSymptoms(
  previousEntry: Partial<PMOSSymptomEntry> | null | undefined,
  lang: 'es' | 'en',
): PreviousDaySymptom[] {
  if (!previousEntry) return [];
  const scores = scoresFromEntry(previousEntry);
  return Object.entries(scores)
    .filter((pair): pair is [SymptomKey, Severity] => {
      const [key, score] = pair;
      return SYMPTOM_KEYS.includes(key as SymptomKey) && typeof score === 'number' && score > 0;
    })
    .sort(
      (a, b) =>
        b[1] - a[1] ||
        SYMPTOM_KEYS.indexOf(a[0]) - SYMPTOM_KEYS.indexOf(b[0]),
    )
    .map(([key, previousSeverity]) => ({
      key,
      previousSeverity,
      label: symptomLabel(key, lang),
    }));
}

/** Formats a list of symptom names naturally in Spanish or English. */
export function formatSymptomList(labels: string[], lang: 'es' | 'en'): string {
  const lowered = labels.map((l, idx) =>
    idx === 0 ? l.toLowerCase() : l.toLowerCase(),
  );
  if (lowered.length === 0) return '';
  if (lowered.length === 1) return lowered[0];
  if (lowered.length === 2) {
    const first = lowered[0];
    const second = lowered[1];
    const conj =
      lang === 'es'
        ? /^[ií]/i.test(second) && !/^hi[aeiouáéó]/i.test(second)
          ? ' e '
          : ' y '
        : ' and ';
    // Also handle "hinchazón" -> starts with 'hi' + consonant 'n' => "e hinchazón" in Spanish
    if (lang === 'es' && /^hi[^aeiouáéíóú]/i.test(second)) {
      return `${first} e ${second}`;
    }
    return `${first}${conj}${second}`;
  }
  const last = lowered[lowered.length - 1];
  const rest = lowered.slice(0, -1).join(', ');
  if (lang === 'es') {
    const useE = /^i|^hi[^aeiouáéíóú]/i.test(last);
    return `${rest}${useE ? ' e ' : ' y '}${last}`;
  }
  return `${rest}, and ${last}`;
}

/** Computes remaining days/weeks for a monitoring window, or null when open-ended. */
export function focusRemainingLabel(
  focus: SymptomFocusConfig,
  todayIso: string,
  lang: 'es' | 'en',
): string | null {
  if (!focus.durationWeeks || !focus.startedAt) return null;
  const start = new Date(`${focus.startedAt}T00:00:00`);
  const today = new Date(`${todayIso}T00:00:00`);
  if (Number.isNaN(start.getTime()) || Number.isNaN(today.getTime())) return null;
  const elapsedDays = Math.max(0, Math.floor((today.getTime() - start.getTime()) / 86_400_000));
  const totalDays = focus.durationWeeks * 7;
  const remainingDays = totalDays - elapsedDays;
  if (remainingDays <= 0) {
    return lang === 'es' ? 'Periodo finalizado' : 'Period completed';
  }
  if (remainingDays <= 6) {
    return lang === 'es'
      ? `${remainingDays} ${remainingDays === 1 ? 'día restante' : 'días restantes'}`
      : `${remainingDays} ${remainingDays === 1 ? 'day left' : 'days left'}`;
  }
  const weeks = Math.ceil(remainingDays / 7);
  return lang === 'es'
    ? `${weeks} ${weeks === 1 ? 'semana restante' : 'semanas restantes'}`
    : `${weeks} ${weeks === 1 ? 'week left' : 'weeks left'}`;
}

export function sanitizeFocusConfig(raw: unknown): SymptomFocusConfig | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const obj = raw as Record<string, unknown>;
  const keys = Array.isArray(obj.keys)
    ? obj.keys.filter((k): k is SymptomKey => typeof k === 'string' && SYMPTOM_KEYS.includes(k as SymptomKey))
    : [];
  const durationWeeks =
    obj.durationWeeks === 2 || obj.durationWeeks === 4 || obj.durationWeeks === 8
      ? obj.durationWeeks
      : null;
  const startedAt =
    typeof obj.startedAt === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(obj.startedAt)
      ? obj.startedAt
      : '';
  return { keys: Array.from(new Set(keys)), durationWeeks, startedAt };
}

export function sanitizeDetailsByDate(raw: unknown): SymptomDetailsByDate {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  const result: SymptomDetailsByDate = {};
  for (const [date, entry] of Object.entries(raw as Record<string, unknown>)) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !entry || typeof entry !== 'object' || Array.isArray(entry)) continue;
    const dayDetails: Partial<Record<SymptomKey, SymptomDayDetail>> = {};
    for (const [key, detail] of Object.entries(entry as Record<string, unknown>)) {
      if (!SYMPTOM_KEYS.includes(key as SymptomKey) || !detail || typeof detail !== 'object' || Array.isArray(detail)) continue;
      const d = detail as Record<string, unknown>;
      const clean: SymptomDayDetail = {};
      if (d.status === 'resolved' || d.status === 'improved' || d.status === 'same' || d.status === 'worsened') {
        clean.status = d.status;
      }
      if (d.interference === 0 || d.interference === 1 || d.interference === 2 || d.interference === 3) {
        clean.interference = d.interference;
      }
      if (clean.status !== undefined || clean.interference !== undefined) {
        dayDetails[key as SymptomKey] = clean;
      }
    }
    if (Object.keys(dayDetails).length > 0) {
      result[date] = dayDetails;
    }
  }
  return result;
}

/** Selective copy fields for "Igual que ayer". */
export type CopyableYesterdayField =
  | 'symptoms'
  | 'cravings'
  | 'energyLevel'
  | 'motivation'
  | 'sleepHours'
  | 'mood';

export interface YesterdaySnapshot {
  mood: string | null;
  energyLevel: number | null;
  sleepHours: number | null;
  symptoms: string[];
  cravings?: string[];
  cravingIntensity?: number | null;
  motivation?: number | null;
}

/**
 * Fields available to copy from yesterday, with safe defaults:
 * only symptoms and cravings are preselected; sleep, energy, mood, and motivation
 * default to unchecked to prevent inadvertently inaccurate logs.
 */
export function getAvailableCopyFields(yesterday: YesterdaySnapshot): {
  field: CopyableYesterdayField;
  defaultSelected: boolean;
}[] {
  const fields: { field: CopyableYesterdayField; defaultSelected: boolean }[] = [];
  if (yesterday.symptoms && yesterday.symptoms.length > 0) {
    fields.push({ field: 'symptoms', defaultSelected: true });
  }
  if (yesterday.cravings && yesterday.cravings.length > 0) {
    fields.push({ field: 'cravings', defaultSelected: true });
  }
  if (yesterday.energyLevel != null) {
    fields.push({ field: 'energyLevel', defaultSelected: false });
  }
  if (yesterday.motivation != null) {
    fields.push({ field: 'motivation', defaultSelected: false });
  }
  if (yesterday.sleepHours != null) {
    fields.push({ field: 'sleepHours', defaultSelected: false });
  }
  if (yesterday.mood != null) {
    fields.push({ field: 'mood', defaultSelected: false });
  }
  return fields;
}

export function buildYesterdayPatch<T extends YesterdaySnapshot>(
  yesterday: T,
  selected: readonly CopyableYesterdayField[],
): Partial<T> {
  const patch: Partial<T> = {};
  if (selected.includes('symptoms')) {
    patch.symptoms = [...yesterday.symptoms] as T['symptoms'];
  }
  if (selected.includes('cravings') && yesterday.cravings) {
    patch.cravings = [...yesterday.cravings] as T['cravings'];
    patch.cravingIntensity = yesterday.cravingIntensity ?? null;
  }
  if (selected.includes('energyLevel') && yesterday.energyLevel != null) {
    patch.energyLevel = yesterday.energyLevel;
  }
  if (selected.includes('motivation') && yesterday.motivation != null) {
    patch.motivation = yesterday.motivation;
  }
  if (selected.includes('sleepHours') && yesterday.sleepHours != null) {
    patch.sleepHours = yesterday.sleepHours;
  }
  if (selected.includes('mood') && yesterday.mood != null) {
    patch.mood = yesterday.mood;
  }
  return patch;
}
