import { addDays, parseLocalDate, toISODate } from './cycleEngine';

/** Days before a period that count as the premenstrual window. */
export const PREMENSTRUAL_DAYS = 7;
/** A symptom is a pattern when it shows up in this many of the cycles checked. */
export const PATTERN_MIN_CYCLES = 2;
/** Moods logged as low count as a premenstrual mood change. */
export const LOW_MOODS = ['Rough', 'Down'];
export const LOW_MOOD_KEY = 'Low mood';

export interface SymptomDay {
  date: string;
  symptoms?: string[] | null;
  mood?: string | null;
}

export interface PremenstrualPattern {
  /** Symptoms seen in the window of at least PATTERN_MIN_CYCLES cycles, most frequent first. */
  symptoms: { key: string; cycles: number }[];
  /** Cycles whose premenstrual window had at least one log. */
  cyclesChecked: number;
}

/**
 * Looks at the PREMENSTRUAL_DAYS before each of the last `recent` period starts and returns the
 * symptoms that repeat. A window with no logs is skipped, so missing data never counts as "no symptoms".
 */
export function premenstrualPattern(logs: SymptomDay[], periodStarts: string[], recent = 3): PremenstrualPattern {
  const starts = Array.from(new Set(periodStarts.map((s) => s.slice(0, 10)))).sort().slice(-recent);
  const byDate = new Map(logs.map((l) => [l.date.slice(0, 10), l]));
  const counts = new Map<string, number>();
  let cyclesChecked = 0;
  for (const start of starts) {
    const first = parseLocalDate(start);
    const seen = new Set<string>();
    let logged = false;
    for (let i = 1; i <= PREMENSTRUAL_DAYS; i++) {
      const log = byDate.get(toISODate(addDays(first, -i)));
      if (!log) continue;
      logged = true;
      for (const s of log.symptoms ?? []) seen.add(s);
      if (log.mood && LOW_MOODS.includes(log.mood)) seen.add(LOW_MOOD_KEY);
    }
    if (!logged) continue;
    cyclesChecked++;
    for (const s of seen) counts.set(s, (counts.get(s) ?? 0) + 1);
  }
  const symptoms = [...counts]
    .filter(([, n]) => n >= PATTERN_MIN_CYCLES)
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .map(([key, cycles]) => ({ key, cycles }));
  return { symptoms, cyclesChecked };
}

export type CycleWindowKey = 'menstrual' | 'follicular' | 'midcycle' | 'premenstrual';

export const CYCLE_WINDOW_LABELS: Record<CycleWindowKey, { es: string; en: string }> = {
  menstrual: { es: 'Durante la regla', en: 'During period' },
  follicular: { es: 'Días posteriores a la regla', en: 'Post-period days' },
  midcycle: { es: 'Mitad del ciclo', en: 'Mid-cycle' },
  premenstrual: { es: 'Antes de la regla', en: 'Before period' },
};

/** Minimum evaluable cycles required before surfacing a recurring symptom anticipation. */
export const MIN_OBSERVATIONS_BY_WINDOW: Record<CycleWindowKey, number> = {
  menstrual: 2,
  follicular: 2,
  midcycle: 2,
  premenstrual: PATTERN_MIN_CYCLES,
};

export interface RecurringSymptomItem {
  key: string;
  window: CycleWindowKey;
  /** Cycles where this symptom appeared inside the window. */
  cycles: number;
  /** Evaluable cycles that had at least one log inside the window. */
  cyclesChecked: number;
  /** Minimum cycles required for this window. */
  minCycles: number;
  /** True when the user marked "Esta vez no me ocurrió" for the current cycle. */
  skippedThisCycle: boolean;
  /** True when explicitly dismissed by the user. */
  dismissed: boolean;
  /** True when still backed by observations and not dismissed. */
  active: boolean;
}

export interface AnticipationFeedbackEntry {
  key: string;
  window: CycleWindowKey;
  status: 'not_this_time' | 'dismissed';
  /** Optional cycle anchor (YYYY-MM-DD) for "not_this_time" so future cycles can re-evaluate. */
  cycleStart?: string | null;
  updatedAt: string;
}

const ANTICIPATION_STORAGE_PREFIX = 'azela_anticipation_feedback_v1:';
const isIsoDate = (v: unknown): v is string => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v);

function anticipationKey(userId: string | null | undefined): string {
  return `${ANTICIPATION_STORAGE_PREFIX}${userId || 'guest'}`;
}

export function sanitizeAnticipationFeedback(raw: unknown): AnticipationFeedbackEntry[] {
  if (!Array.isArray(raw)) return [];
  const windows = new Set<CycleWindowKey>(['menstrual', 'follicular', 'midcycle', 'premenstrual']);
  const out: AnticipationFeedbackEntry[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const r = item as Record<string, unknown>;
    if (typeof r.key !== 'string' || !r.key.trim()) continue;
    if (!windows.has(r.window as CycleWindowKey)) continue;
    if (r.status !== 'not_this_time' && r.status !== 'dismissed') continue;
    out.push({
      key: r.key.trim(),
      window: r.window as CycleWindowKey,
      status: r.status,
      cycleStart: isIsoDate(r.cycleStart) ? r.cycleStart : null,
      updatedAt: typeof r.updatedAt === 'string' ? r.updatedAt : new Date().toISOString(),
    });
  }
  return out;
}

export function readAnticipationFeedback(userId: string | null | undefined): AnticipationFeedbackEntry[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(anticipationKey(userId));
    return raw ? sanitizeAnticipationFeedback(JSON.parse(raw)) : [];
  } catch {
    return [];
  }
}

export function saveAnticipationFeedback(
  userId: string | null | undefined,
  entry: Omit<AnticipationFeedbackEntry, 'updatedAt'>,
): AnticipationFeedbackEntry[] {
  const current = readAnticipationFeedback(userId);
  const filtered = current.filter((e) => !(e.key === entry.key && e.window === entry.window));
  const next = [...filtered, { ...entry, updatedAt: new Date().toISOString() }];
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(anticipationKey(userId), JSON.stringify(next));
    } catch {
      // Ignore storage quota errors
    }
  }
  return next;
}

function collectDayKeys(log: SymptomDay | undefined): string[] {
  if (!log) return [];
  const out: string[] = [...(log.symptoms ?? [])];
  if (log.mood && LOW_MOODS.includes(log.mood)) out.push(LOW_MOOD_KEY);
  return out;
}

/**
 * Analyzes recurring symptoms across 4 cycle windows, enforcing per-window minimum observation counts.
 * Missing days are skipped and never treated as symptom-free.
 */
export function resolveRecurringSymptoms(params: {
  logs: SymptomDay[];
  periodStarts: string[];
  recent?: number;
  feedback?: AnticipationFeedbackEntry[];
  currentCycleStart?: string | null;
  includeInactive?: boolean;
}): {
  items: RecurringSymptomItem[];
  byWindow: Record<CycleWindowKey, { cyclesChecked: number; items: RecurringSymptomItem[] }>;
} {
  const {
    logs,
    periodStarts,
    recent = 4,
    feedback = [],
    currentCycleStart = null,
    includeInactive = false,
  } = params;

  const starts = Array.from(new Set(periodStarts.map((s) => s.slice(0, 10)))).sort().slice(-recent);
  const byDate = new Map(logs.map((l) => [l.date.slice(0, 10), l]));
  const feedbackMap = new Map(feedback.map((f) => [`${f.window}::${f.key}`, f]));

  const windowCounts: Record<CycleWindowKey, Map<string, number>> = {
    menstrual: new Map(),
    follicular: new Map(),
    midcycle: new Map(),
    premenstrual: new Map(),
  };
  const windowChecked: Record<CycleWindowKey, number> = {
    menstrual: 0,
    follicular: 0,
    midcycle: 0,
    premenstrual: 0,
  };

  for (const start of starts) {
    const first = parseLocalDate(start);

    // 1. Premenstrual: 7 days before this period start
    let preLogged = false;
    const preSeen = new Set<string>();
    for (let i = 1; i <= PREMENSTRUAL_DAYS; i++) {
      const log = byDate.get(toISODate(addDays(first, -i)));
      if (!log) continue;
      preLogged = true;
      for (const k of collectDayKeys(log)) preSeen.add(k);
    }
    if (preLogged) {
      windowChecked.premenstrual++;
      for (const k of preSeen) windowCounts.premenstrual.set(k, (windowCounts.premenstrual.get(k) ?? 0) + 1);
    }

    // 2. Menstrual: days 1..5 from start
    let menLogged = false;
    const menSeen = new Set<string>();
    for (let i = 0; i < 5; i++) {
      const log = byDate.get(toISODate(addDays(first, i)));
      if (!log) continue;
      menLogged = true;
      for (const k of collectDayKeys(log)) menSeen.add(k);
    }
    if (menLogged) {
      windowChecked.menstrual++;
      for (const k of menSeen) windowCounts.menstrual.set(k, (windowCounts.menstrual.get(k) ?? 0) + 1);
    }

    // 3. Post-period / Follicular: days 6..12 from start
    let folLogged = false;
    const folSeen = new Set<string>();
    for (let i = 5; i < 12; i++) {
      const log = byDate.get(toISODate(addDays(first, i)));
      if (!log) continue;
      folLogged = true;
      for (const k of collectDayKeys(log)) folSeen.add(k);
    }
    if (folLogged) {
      windowChecked.follicular++;
      for (const k of folSeen) windowCounts.follicular.set(k, (windowCounts.follicular.get(k) ?? 0) + 1);
    }

    // 4. Mid-cycle: days 13..17 from start
    let midLogged = false;
    const midSeen = new Set<string>();
    for (let i = 12; i < 17; i++) {
      const log = byDate.get(toISODate(addDays(first, i)));
      if (!log) continue;
      midLogged = true;
      for (const k of collectDayKeys(log)) midSeen.add(k);
    }
    if (midLogged) {
      windowChecked.midcycle++;
      for (const k of midSeen) windowCounts.midcycle.set(k, (windowCounts.midcycle.get(k) ?? 0) + 1);
    }
  }

  const byWindow: Record<CycleWindowKey, { cyclesChecked: number; items: RecurringSymptomItem[] }> = {
    menstrual: { cyclesChecked: windowChecked.menstrual, items: [] },
    follicular: { cyclesChecked: windowChecked.follicular, items: [] },
    midcycle: { cyclesChecked: windowChecked.midcycle, items: [] },
    premenstrual: { cyclesChecked: windowChecked.premenstrual, items: [] },
  };
  const allItems: RecurringSymptomItem[] = [];

  (Object.keys(MIN_OBSERVATIONS_BY_WINDOW) as CycleWindowKey[]).forEach((win) => {
    const minCycles = MIN_OBSERVATIONS_BY_WINDOW[win];
    const checked = windowChecked[win];
    const entries = [...windowCounts[win].entries()]
      .filter(([, count]) => count >= minCycles)
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));

    for (const [key, cycles] of entries) {
      const fb = feedbackMap.get(`${win}::${key}`);
      const dismissed = fb?.status === 'dismissed';
      const skippedThisCycle =
        fb?.status === 'not_this_time' &&
        (!fb.cycleStart || !currentCycleStart || fb.cycleStart === currentCycleStart);
      // If she reported "not this time", only withdraw the anticipation if remaining backing drops below threshold.
      const effectiveBacking = skippedThisCycle ? Math.max(0, cycles - 1) : cycles;
      const backed = checked >= minCycles && effectiveBacking >= minCycles;
      const active = !dismissed && backed;
      const item: RecurringSymptomItem = {
        key,
        window: win,
        cycles,
        cyclesChecked: checked,
        minCycles,
        skippedThisCycle,
        dismissed,
        active,
      };
      if (active || includeInactive) {
        byWindow[win].items.push(item);
        allItems.push(item);
      }
    }
  });

  return { items: allItems, byWindow };
}
