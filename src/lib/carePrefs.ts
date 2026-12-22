import { readUserJson, writeUserJson } from '@/lib/privacy/userStorage';

export const CARE_PREFS_VERSION = 1;
export const CARE_PREFS_STORAGE_NAME = 'care_prefs';
const EVENT = 'cycle-sync-care-prefs';

export type CareModuleId = 'nutrition' | 'movement' | 'skin' | 'habits';
export type DayOfWeek = 0 | 1 | 2 | 3 | 4 | 5 | 6; // 0 = Sun ... 6 = Sat
export type DaySlot = 'morning' | 'afternoon' | 'evening' | 'anytime';
export type SuggestionFallback = 'energy' | 'schedule' | 'manual';
export type SuggestionMode = 'phase' | SuggestionFallback;

export type QuickAccessId =
  | 'nutrition'
  | 'kitchen'
  | 'recipes'
  | 'planner'
  | 'shopping'
  | 'movement'
  | 'skin'
  | 'habits'
  | 'progress'
  | 'trends'
  | 'log';

export const ALL_CARE_MODULES: readonly CareModuleId[] = [
  'nutrition',
  'movement',
  'skin',
  'habits',
] as const;

export const ALL_DAYS: readonly DayOfWeek[] = [1, 2, 3, 4, 5, 6, 0] as const; // Mon..Sun

export const ALL_DAY_SLOTS: readonly DaySlot[] = [
  'morning',
  'afternoon',
  'evening',
  'anytime',
] as const;

export const ALL_QUICK_ACCESS: readonly QuickAccessId[] = [
  'nutrition',
  'kitchen',
  'recipes',
  'planner',
  'shopping',
  'movement',
  'skin',
  'habits',
  'progress',
  'trends',
  'log',
] as const;

export const DEFAULT_QUICK_ACCESS: QuickAccessId[] = [
  'nutrition',
  'movement',
  'skin',
  'habits',
  'progress',
];

export const DEFAULT_PROGRESS_INDICATORS: CareModuleId[] = [
  'nutrition',
  'movement',
  'skin',
  'habits',
];

export interface CareModulePrefs {
  enabled: boolean;
  days: DayOfWeek[];
  slot: DaySlot;
  pausedUntil: string | null;
  reminderEnabled: boolean;
  reminderTime: string;
}

/**
 * Flat care customization preferences kept per account and mirrored in `cycle_config.care_prefs`.
 * Flat fields (and a comma-separated `moduleOrder`) allow `createConfigSync`'s `mergeFlat` to
 * merge simultaneous edits from two devices cleanly without silently losing reordering.
 *
 * Source-of-truth rule: food likes/allergies stay in `useFoodPreferences`, household servings in
 * `nutrition_household_settings`, meal times in `useBodyProfile`, habit goals in `habits`, and
 * `hideNumbers`/`hidePredictions` in `useDisplayPrefs`.
 */
export interface CarePrefs {
  version: number;
  moduleOrder: string;

  nutritionEnabled: boolean;
  movementEnabled: boolean;
  skinEnabled: boolean;
  habitsEnabled: boolean;

  nutritionDays: DayOfWeek[];
  movementDays: DayOfWeek[];
  skinDays: DayOfWeek[];
  habitsDays: DayOfWeek[];

  nutritionSlot: DaySlot;
  movementSlot: DaySlot;
  skinSlot: DaySlot;
  habitsSlot: DaySlot;

  nutritionPausedUntil: string | null;
  movementPausedUntil: string | null;
  skinPausedUntil: string | null;
  habitsPausedUntil: string | null;

  nutritionReminderEnabled: boolean;
  movementReminderEnabled: boolean;
  skinReminderEnabled: boolean;
  habitsReminderEnabled: boolean;

  nutritionReminderTime: string;
  movementReminderTime: string;
  skinReminderTime: string;
  habitsReminderTime: string;

  quickAccess: QuickAccessId[];
  progressIndicators: CareModuleId[];
  cycleSuggestions: boolean;
  suggestionFallback: SuggestionFallback;
  timezone: string | null;
}

const DEFAULT_MODULE_ORDER_STR = ALL_CARE_MODULES.join(',');
const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const TIME_RE = /^\d{2}:\d{2}$/;

export const DEFAULT_CARE_PREFS: CarePrefs = {
  version: CARE_PREFS_VERSION,
  moduleOrder: DEFAULT_MODULE_ORDER_STR,

  nutritionEnabled: true,
  movementEnabled: true,
  skinEnabled: true,
  habitsEnabled: true,

  nutritionDays: [...ALL_DAYS],
  movementDays: [...ALL_DAYS],
  skinDays: [...ALL_DAYS],
  habitsDays: [...ALL_DAYS],

  nutritionSlot: 'anytime',
  movementSlot: 'morning',
  skinSlot: 'evening',
  habitsSlot: 'anytime',

  nutritionPausedUntil: null,
  movementPausedUntil: null,
  skinPausedUntil: null,
  habitsPausedUntil: null,

  nutritionReminderEnabled: false,
  movementReminderEnabled: false,
  skinReminderEnabled: false,
  habitsReminderEnabled: false,

  nutritionReminderTime: '13:00',
  movementReminderTime: '08:00',
  skinReminderTime: '21:00',
  habitsReminderTime: '20:00',

  quickAccess: [...DEFAULT_QUICK_ACCESS],
  progressIndicators: [...DEFAULT_PROGRESS_INDICATORS],
  cycleSuggestions: true,
  suggestionFallback: 'energy',
  timezone: null,
};

export function getBrowserTimezone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
  } catch {
    return 'UTC';
  }
}

export function isCareModuleId(v: unknown): v is CareModuleId {
  return typeof v === 'string' && (ALL_CARE_MODULES as readonly string[]).includes(v);
}

function isQuickAccessId(v: unknown): v is QuickAccessId {
  return typeof v === 'string' && (ALL_QUICK_ACCESS as readonly string[]).includes(v);
}

function isDaySlot(v: unknown): v is DaySlot {
  return typeof v === 'string' && (ALL_DAY_SLOTS as readonly string[]).includes(v);
}

function isSuggestionFallback(v: unknown): v is SuggestionFallback {
  return v === 'energy' || v === 'schedule' || v === 'manual';
}

function parseDays(raw: unknown, fallback: DayOfWeek[]): DayOfWeek[] {
  if (!Array.isArray(raw)) return [...fallback];
  const seen = new Set<DayOfWeek>();
  for (const item of raw) {
    const n = Number(item);
    if (Number.isInteger(n) && n >= 0 && n <= 6) {
      seen.add(n as DayOfWeek);
    }
  }
  return seen.size > 0 ? Array.from(seen) : [...fallback];
}

function parseDateOrNull(raw: unknown): string | null {
  return typeof raw === 'string' && ISO_DATE_RE.test(raw) ? raw : null;
}

function parseTime(raw: unknown, fallback: string): string {
  return typeof raw === 'string' && TIME_RE.test(raw) ? raw : fallback;
}

/** Ensures all 4 canonical care modules appear exactly once, preserving valid order. */
export function parseModuleOrder(raw: unknown): CareModuleId[] {
  const parts = typeof raw === 'string'
    ? raw.split(',').map((s) => s.trim())
    : Array.isArray(raw)
      ? raw
      : [];
  const out: CareModuleId[] = [];
  for (const item of parts) {
    if (isCareModuleId(item) && !out.includes(item)) out.push(item);
  }
  for (const mod of ALL_CARE_MODULES) {
    if (!out.includes(mod)) out.push(mod);
  }
  return out;
}

export function serializeModuleOrder(order: CareModuleId[]): string {
  return parseModuleOrder(order).join(',');
}

export function moveModule(order: CareModuleId[], id: CareModuleId, direction: 'up' | 'down'): CareModuleId[] {
  const list = parseModuleOrder(order);
  const idx = list.indexOf(id);
  if (idx === -1) return list;
  const target = direction === 'up' ? idx - 1 : idx + 1;
  if (target < 0 || target >= list.length) return list;
  const next = [...list];
  [next[idx], next[target]] = [next[target], next[idx]];
  return next;
}

/** Reads whatever shape came from storage or Supabase and returns a safe `CarePrefs` object. */
export function parseCarePrefs(raw: unknown): CarePrefs {
  const o = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  const d = DEFAULT_CARE_PREFS;
  const bool = (key: keyof CarePrefs, fallback: boolean) =>
    typeof o[key] === 'boolean' ? (o[key] as boolean) : fallback;

  const quickRaw = Array.isArray(o.quickAccess)
    ? Array.from(new Set(o.quickAccess.filter(isQuickAccessId)))
    : [...d.quickAccess];
  const progressRaw = Array.isArray(o.progressIndicators)
    ? Array.from(new Set(o.progressIndicators.filter(isCareModuleId)))
    : [...d.progressIndicators];

  return {
    version: typeof o.version === 'number' && Number.isFinite(o.version) ? o.version : CARE_PREFS_VERSION,
    moduleOrder: serializeModuleOrder(parseModuleOrder(o.moduleOrder)),

    nutritionEnabled: bool('nutritionEnabled', d.nutritionEnabled),
    movementEnabled: bool('movementEnabled', d.movementEnabled),
    skinEnabled: bool('skinEnabled', d.skinEnabled),
    habitsEnabled: bool('habitsEnabled', d.habitsEnabled),

    nutritionDays: parseDays(o.nutritionDays, d.nutritionDays),
    movementDays: parseDays(o.movementDays, d.movementDays),
    skinDays: parseDays(o.skinDays, d.skinDays),
    habitsDays: parseDays(o.habitsDays, d.habitsDays),

    nutritionSlot: isDaySlot(o.nutritionSlot) ? o.nutritionSlot : d.nutritionSlot,
    movementSlot: isDaySlot(o.movementSlot) ? o.movementSlot : d.movementSlot,
    skinSlot: isDaySlot(o.skinSlot) ? o.skinSlot : d.skinSlot,
    habitsSlot: isDaySlot(o.habitsSlot) ? o.habitsSlot : d.habitsSlot,

    nutritionPausedUntil: parseDateOrNull(o.nutritionPausedUntil),
    movementPausedUntil: parseDateOrNull(o.movementPausedUntil),
    skinPausedUntil: parseDateOrNull(o.skinPausedUntil),
    habitsPausedUntil: parseDateOrNull(o.habitsPausedUntil),

    nutritionReminderEnabled: bool('nutritionReminderEnabled', d.nutritionReminderEnabled),
    movementReminderEnabled: bool('movementReminderEnabled', d.movementReminderEnabled),
    skinReminderEnabled: bool('skinReminderEnabled', d.skinReminderEnabled),
    habitsReminderEnabled: bool('habitsReminderEnabled', d.habitsReminderEnabled),

    nutritionReminderTime: parseTime(o.nutritionReminderTime, d.nutritionReminderTime),
    movementReminderTime: parseTime(o.movementReminderTime, d.movementReminderTime),
    skinReminderTime: parseTime(o.skinReminderTime, d.skinReminderTime),
    habitsReminderTime: parseTime(o.habitsReminderTime, d.habitsReminderTime),

    quickAccess: quickRaw,
    progressIndicators: progressRaw,
    cycleSuggestions: bool('cycleSuggestions', d.cycleSuggestions),
    suggestionFallback: isSuggestionFallback(o.suggestionFallback) ? o.suggestionFallback : d.suggestionFallback,
    timezone: typeof o.timezone === 'string' && o.timezone.trim() ? o.timezone.trim() : null,
  };
}

export function getModulePrefs(prefs: CarePrefs, id: CareModuleId): CareModulePrefs {
  switch (id) {
    case 'nutrition':
      return {
        enabled: prefs.nutritionEnabled,
        days: prefs.nutritionDays,
        slot: prefs.nutritionSlot,
        pausedUntil: prefs.nutritionPausedUntil,
        reminderEnabled: prefs.nutritionReminderEnabled,
        reminderTime: prefs.nutritionReminderTime,
      };
    case 'movement':
      return {
        enabled: prefs.movementEnabled,
        days: prefs.movementDays,
        slot: prefs.movementSlot,
        pausedUntil: prefs.movementPausedUntil,
        reminderEnabled: prefs.movementReminderEnabled,
        reminderTime: prefs.movementReminderTime,
      };
    case 'skin':
      return {
        enabled: prefs.skinEnabled,
        days: prefs.skinDays,
        slot: prefs.skinSlot,
        pausedUntil: prefs.skinPausedUntil,
        reminderEnabled: prefs.skinReminderEnabled,
        reminderTime: prefs.skinReminderTime,
      };
    case 'habits':
      return {
        enabled: prefs.habitsEnabled,
        days: prefs.habitsDays,
        slot: prefs.habitsSlot,
        pausedUntil: prefs.habitsPausedUntil,
        reminderEnabled: prefs.habitsReminderEnabled,
        reminderTime: prefs.habitsReminderTime,
      };
  }
}

export function patchModulePrefs(id: CareModuleId, patch: Partial<CareModulePrefs>): Partial<CarePrefs> {
  const out: Partial<CarePrefs> = {};
  if (id === 'nutrition') {
    if (patch.enabled !== undefined) out.nutritionEnabled = patch.enabled;
    if (patch.days !== undefined) out.nutritionDays = patch.days;
    if (patch.slot !== undefined) out.nutritionSlot = patch.slot;
    if (patch.pausedUntil !== undefined) out.nutritionPausedUntil = patch.pausedUntil;
    if (patch.reminderEnabled !== undefined) out.nutritionReminderEnabled = patch.reminderEnabled;
    if (patch.reminderTime !== undefined) out.nutritionReminderTime = patch.reminderTime;
  } else if (id === 'movement') {
    if (patch.enabled !== undefined) out.movementEnabled = patch.enabled;
    if (patch.days !== undefined) out.movementDays = patch.days;
    if (patch.slot !== undefined) out.movementSlot = patch.slot;
    if (patch.pausedUntil !== undefined) out.movementPausedUntil = patch.pausedUntil;
    if (patch.reminderEnabled !== undefined) out.movementReminderEnabled = patch.reminderEnabled;
    if (patch.reminderTime !== undefined) out.movementReminderTime = patch.reminderTime;
  } else if (id === 'skin') {
    if (patch.enabled !== undefined) out.skinEnabled = patch.enabled;
    if (patch.days !== undefined) out.skinDays = patch.days;
    if (patch.slot !== undefined) out.skinSlot = patch.slot;
    if (patch.pausedUntil !== undefined) out.skinPausedUntil = patch.pausedUntil;
    if (patch.reminderEnabled !== undefined) out.skinReminderEnabled = patch.reminderEnabled;
    if (patch.reminderTime !== undefined) out.skinReminderTime = patch.reminderTime;
  } else {
    if (patch.enabled !== undefined) out.habitsEnabled = patch.enabled;
    if (patch.days !== undefined) out.habitsDays = patch.days;
    if (patch.slot !== undefined) out.habitsSlot = patch.slot;
    if (patch.pausedUntil !== undefined) out.habitsPausedUntil = patch.pausedUntil;
    if (patch.reminderEnabled !== undefined) out.habitsReminderEnabled = patch.reminderEnabled;
    if (patch.reminderTime !== undefined) out.habitsReminderTime = patch.reminderTime;
  }
  return out;
}

export function isModulePausedOnDate(prefs: CarePrefs, id: CareModuleId, isoDate: string): boolean {
  const pausedUntil = getModulePrefs(prefs, id).pausedUntil;
  return !!pausedUntil && isoDate <= pausedUntil;
}

export function isModuleScheduledOnDate(prefs: CarePrefs, id: CareModuleId, isoDate: string): boolean {
  const mod = getModulePrefs(prefs, id);
  if (!mod.enabled) return false;
  if (mod.pausedUntil && isoDate <= mod.pausedUntil) return false;
  if (mod.days.length === 0 || mod.days.length >= 7) return true;
  const [y, m, d] = isoDate.split('-').map(Number);
  if (!y || !m || !d) return true;
  const day = new Date(y, m - 1, d).getDay() as DayOfWeek;
  return mod.days.includes(day);
}

/** True when the user has not customized care layout at all. */
export function isDefaultCarePrefs(prefs: CarePrefs): boolean {
  const def = DEFAULT_CARE_PREFS;
  return (
    prefs.moduleOrder === def.moduleOrder &&
    prefs.nutritionEnabled &&
    prefs.movementEnabled &&
    prefs.skinEnabled &&
    prefs.habitsEnabled &&
    !prefs.nutritionPausedUntil &&
    !prefs.movementPausedUntil &&
    !prefs.skinPausedUntil &&
    !prefs.habitsPausedUntil &&
    prefs.cycleSuggestions === def.cycleSuggestions &&
    prefs.suggestionFallback === def.suggestionFallback
  );
}

/**
 * Resolves whether suggestions should use the cycle phase or fall back to energy, schedule or
 * manual choice. Cycle phase suggestions require explicit preference AND a reliable phase.
 */
export function resolveSuggestionMode(input: {
  carePrefs: CarePrefs;
  phaseReliable: boolean;
  predictionsDisabled: boolean;
  paused: boolean;
  hormonalSuppressed: boolean;
}): SuggestionMode {
  if (
    input.carePrefs.cycleSuggestions &&
    input.phaseReliable &&
    !input.predictionsDisabled &&
    !input.paused &&
    !input.hormonalSuppressed
  ) {
    return 'phase';
  }
  return input.carePrefs.suggestionFallback;
}

/** Returns a fresh default layout without touching any user records or history. */
export function buildCarePrefsReset(currentTimezone?: string | null): CarePrefs {
  return {
    ...DEFAULT_CARE_PREFS,
    nutritionDays: [...DEFAULT_CARE_PREFS.nutritionDays],
    movementDays: [...DEFAULT_CARE_PREFS.movementDays],
    skinDays: [...DEFAULT_CARE_PREFS.skinDays],
    habitsDays: [...DEFAULT_CARE_PREFS.habitsDays],
    quickAccess: [...DEFAULT_CARE_PREFS.quickAccess],
    progressIndicators: [...DEFAULT_CARE_PREFS.progressIndicators],
    timezone: currentTimezone ?? null,
  };
}

/** `userId` null is the guest. Each account reads and writes only its own key. */
export function loadCarePrefs(userId: string | null): CarePrefs {
  if (typeof window === 'undefined') return DEFAULT_CARE_PREFS;
  return parseCarePrefs(readUserJson(userId, CARE_PREFS_STORAGE_NAME));
}

export function saveCarePrefs(userId: string | null, prefs: CarePrefs): void {
  if (typeof window === 'undefined') return;
  writeUserJson(userId, CARE_PREFS_STORAGE_NAME, prefs);
  window.dispatchEvent(new Event(EVENT));
}

export function subscribeCarePrefs(listener: () => void): () => void {
  window.addEventListener(EVENT, listener);
  window.addEventListener('storage', listener);
  return () => {
    window.removeEventListener(EVENT, listener);
    window.removeEventListener('storage', listener);
  };
}
