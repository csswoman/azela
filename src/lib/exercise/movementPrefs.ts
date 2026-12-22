/**
 * Lightweight per-account movement preferences (location, equipment, usual duration,
 * rest days, and excluded exercise keywords). Stored locally per account to avoid
 * blocking on schema migrations while keeping accounts isolated.
 */

export type TrainingLocation = 'home' | 'gym' | 'both';

export interface MovementPrefs {
  location: TrainingLocation;
  equipment: string[];
  preferredMinutes: number;
  /** 0 = Monday .. 6 = Sunday */
  restDays: number[];
  excludedKeywords: string[];
}

export const DEFAULT_MOVEMENT_PREFS: MovementPrefs = {
  location: 'home',
  equipment: [],
  preferredMinutes: 30,
  restDays: [],
  excludedKeywords: [],
};

export const EQUIPMENT_OPTIONS: { id: string; es: string; en: string }[] = [
  { id: 'none', es: 'Sin equipo', en: 'No equipment' },
  { id: 'mat', es: 'Esterilla', en: 'Mat' },
  { id: 'bands', es: 'Bandas', en: 'Bands' },
  { id: 'dumbbells', es: 'Mancuernas', en: 'Dumbbells' },
  { id: 'barbell', es: 'Barra', en: 'Barbell' },
  { id: 'machines', es: 'Máquinas', en: 'Machines' },
];

const storageKey = (userId: string) => `azela:movement-prefs:v1:${userId}`;

export function readMovementPrefs(userId: string | null | undefined): MovementPrefs {
  if (!userId || typeof window === 'undefined') return { ...DEFAULT_MOVEMENT_PREFS };
  try {
    const raw = window.localStorage.getItem(storageKey(userId));
    if (!raw) return { ...DEFAULT_MOVEMENT_PREFS };
    const parsed = JSON.parse(raw) as Partial<MovementPrefs>;
    const location: TrainingLocation =
      parsed.location === 'gym' || parsed.location === 'both' ? parsed.location : 'home';
    const equipment = Array.isArray(parsed.equipment)
      ? parsed.equipment.filter((x): x is string => typeof x === 'string')
      : [];
    const preferredMinutes =
      typeof parsed.preferredMinutes === 'number' && Number.isFinite(parsed.preferredMinutes)
        ? Math.min(120, Math.max(10, Math.round(parsed.preferredMinutes)))
        : DEFAULT_MOVEMENT_PREFS.preferredMinutes;
    const restDays = Array.isArray(parsed.restDays)
      ? Array.from(new Set(parsed.restDays.filter((d): d is number => typeof d === 'number' && d >= 0 && d <= 6))).sort((a, b) => a - b)
      : [];
    const excludedKeywords = Array.isArray(parsed.excludedKeywords)
      ? parsed.excludedKeywords.map((x) => String(x).trim()).filter(Boolean)
      : [];
    return { location, equipment, preferredMinutes, restDays, excludedKeywords };
  } catch {
    return { ...DEFAULT_MOVEMENT_PREFS };
  }
}

export function saveMovementPrefs(userId: string | null | undefined, prefs: MovementPrefs): void {
  if (!userId || typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(storageKey(userId), JSON.stringify(prefs));
  } catch {
    // ignore storage quota errors
  }
}

/** Returns true if an exercise name matches any user-excluded keyword. */
export function isExerciseExcluded(name: string, excludedKeywords: string[]): boolean {
  if (!excludedKeywords.length) return false;
  const lower = name.trim().toLowerCase();
  return excludedKeywords.some((kw) => {
    const needle = kw.trim().toLowerCase();
    return needle.length > 0 && lower.includes(needle);
  });
}
