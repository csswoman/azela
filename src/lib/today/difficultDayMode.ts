/**
 * Difficult day mode (Fase 5).
 * Can be enabled manually or suggested gently during high discomfort.
 * Reduces UI noise, hides non-essential goals, keeps minimal logging & essential notices,
 * and can be exited at any moment. It lasts for the day it was turned on.
 */

export interface DifficultDayState {
  active: boolean;
  source: 'manual' | 'suggested' | null;
  updatedAt: string;
}

export const DEFAULT_DIFFICULT_DAY_STATE: DifficultDayState = {
  active: false,
  source: null,
  updatedAt: '',
};

const STORAGE_PREFIX = 'azela_difficult_day_mode_v1:';
export const DIFFICULT_DAY_EVENT = 'azela:difficult-day-changed';

function storageKey(userId: string | null | undefined): string {
  return `${STORAGE_PREFIX}${userId || 'guest'}`;
}

function isSameLocalDay(iso: string, now: Date): boolean {
  const date = new Date(iso);
  return date.getFullYear() === now.getFullYear() && date.getMonth() === now.getMonth() && date.getDate() === now.getDate();
}

/** The mode ends with the local day it was turned on, so it never hides content on a later day. */
export function expireDifficultDay(state: DifficultDayState, now: Date = new Date()): DifficultDayState {
  return state.active && !isSameLocalDay(state.updatedAt, now) ? { ...DEFAULT_DIFFICULT_DAY_STATE } : state;
}

export function readDifficultDayState(userId: string | null | undefined): DifficultDayState {
  if (typeof window === 'undefined') return { ...DEFAULT_DIFFICULT_DAY_STATE };
  try {
    const raw = window.localStorage.getItem(storageKey(userId));
    if (!raw) return { ...DEFAULT_DIFFICULT_DAY_STATE };
    const parsed = JSON.parse(raw) as Partial<DifficultDayState>;
    return expireDifficultDay({
      active: parsed.active === true,
      source: parsed.source === 'manual' || parsed.source === 'suggested' ? parsed.source : null,
      updatedAt: typeof parsed.updatedAt === 'string' ? parsed.updatedAt : '',
    });
  } catch {
    return { ...DEFAULT_DIFFICULT_DAY_STATE };
  }
}

export function setDifficultDayMode(
  userId: string | null | undefined,
  active: boolean,
  source: 'manual' | 'suggested' = 'manual',
): DifficultDayState {
  const next: DifficultDayState = {
    active,
    source: active ? source : null,
    updatedAt: new Date().toISOString(),
  };
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(storageKey(userId), JSON.stringify(next));
      window.dispatchEvent(new CustomEvent(DIFFICULT_DAY_EVENT, { detail: next }));
    } catch {
      // Ignore storage quota errors
    }
  }
  return next;
}

/**
 * Pure heuristic that gently suggests activating Difficult Day Mode when logs show high discomfort.
 * Never activates automatically — only returns a suggestion.
 */
export function shouldSuggestDifficultDay(signals: {
  pain?: number | null;
  energy?: number | null;
  mood?: string | null;
  interference?: number | null;
}): boolean {
  if (signals.pain != null && signals.pain >= 6) return true;
  if (signals.energy != null && signals.energy <= 2 && (signals.mood === 'Rough' || signals.mood === 'Down')) return true;
  if (signals.interference != null && signals.interference >= 3) return true;
  return false;
}
