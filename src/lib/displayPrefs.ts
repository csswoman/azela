import { readUserJson, writeUserJson } from '@/lib/privacy/userStorage';

/** Display preferences kept in localStorage and mirrored in `cycle_config.display_prefs`. */
export interface DisplayPrefs {
  /** Hides calories, macros, weight, waist and glucose, blood pressure and lab values everywhere in the app and in the report. */
  hideNumbers: boolean;
  /** Disables cycle predictions (next period, ovulation, fertile window) while keeping all tracking. */
  hidePredictions: boolean;
}

export const DEFAULT_DISPLAY_PREFS: DisplayPrefs = { hideNumbers: false, hidePredictions: false };
const NAME = 'display_prefs';
const EVENT = 'cycle-sync-display-prefs';

/** Reads whatever shape came from storage or the database and returns a safe object. */
export function parseDisplayPrefs(raw: unknown): DisplayPrefs {
  const o = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  return {
    hideNumbers: o.hideNumbers === true,
    hidePredictions: o.hidePredictions === true,
  };
}

/** `userId` null is the guest. Each account reads and writes only its own key. */
export function loadDisplayPrefs(userId: string | null): DisplayPrefs {
  if (typeof window === 'undefined') return DEFAULT_DISPLAY_PREFS;
  return parseDisplayPrefs(readUserJson(userId, NAME));
}
export function saveDisplayPrefs(userId: string | null, prefs: DisplayPrefs): void {
  if (typeof window === 'undefined') return;
  writeUserJson(userId, NAME, prefs);
  window.dispatchEvent(new Event(EVENT));
}

export function subscribeDisplayPrefs(listener: () => void): () => void {
  window.addEventListener(EVENT, listener);
  window.addEventListener('storage', listener);
  return () => {
    window.removeEventListener(EVENT, listener);
    window.removeEventListener('storage', listener);
  };
}
