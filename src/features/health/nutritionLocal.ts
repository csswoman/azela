import { readUserJson, userKey, writeUserJson } from '@/lib/privacy/userStorage';

/**
 * Height and meal settings kept on this device for one signed-in account. Weight is
 * not here: it always comes from the readings (see useBodyData).
 * Guests (userId null) read and store nothing. Values are validated on the way in.
 */
export interface NutritionLocal {
  heightCm?: number;
  mealsPerDay?: 3 | 4;
  firstMealTime?: string;
}
const NAMES = { heightCm: 'user_height_cm', mealsPerDay: 'meals_per_day', firstMealTime: 'first_meal_time' } as const;

export function readNutritionLocal(userId: string | null): NutritionLocal {
  if (!userId) return {};
  const num = (n: string) => { const v = Number(readUserJson(userId, n)); return Number.isFinite(v) ? v : NaN; };
  const out: NutritionLocal = {};
  const h = num(NAMES.heightCm); if (h >= 120 && h <= 220) out.heightCm = h;
  const m = num(NAMES.mealsPerDay); if (m === 3 || m === 4) out.mealsPerDay = m;
  const t = readUserJson(userId, NAMES.firstMealTime); if (typeof t === 'string' && /^\d{2}:\d{2}$/.test(t)) out.firstMealTime = t;
  return out;
}

export function writeNutritionLocal<K extends keyof NutritionLocal>(userId: string | null, key: K, value: NutritionLocal[K] | null): void {
  if (!userId) return;
  if (value === null || value === undefined) {
    try { localStorage.removeItem(userKey(userId, NAMES[key])); } catch { /* storage blocked */ }
  } else {
    writeUserJson(userId, NAMES[key], value);
  }
}
