import { readUserJson, writeUserJson, type KeyStore } from '@/lib/privacy/userStorage';

export type SatietyLevel = 'hungry' | 'comfortable' | 'very_full';
export type SatisfactionLevel = 'low' | 'neutral' | 'high';
export type DigestiveDiscomfort = 'none' | 'bloating' | 'gas' | 'heaviness' | 'reflux' | 'nausea';

export interface MealFeedbackEntry {
  id: string;
  mealTitle: string;
  satiety: SatietyLevel | null;
  satisfaction: SatisfactionLevel | null;
  discomforts: DigestiveDiscomfort[];
  notes?: string;
  createdAt: string;
}

export const MEAL_FEEDBACK_KEY = 'nutrition_meal_feedback';
export const MAX_MEAL_FEEDBACK = 120;

export const SATIETY_OPTIONS: { id: SatietyLevel; es: string; en: string }[] = [
  { id: 'hungry', es: 'Con hambre', en: 'Still hungry' },
  { id: 'comfortable', es: 'Saciada', en: 'Satisfied' },
  { id: 'very_full', es: 'Muy llena', en: 'Very full' },
];

export const SATISFACTION_OPTIONS: { id: SatisfactionLevel; es: string; en: string }[] = [
  { id: 'low', es: 'Poca', en: 'Low' },
  { id: 'neutral', es: 'Normal', en: 'Okay' },
  { id: 'high', es: 'Mucha', en: 'High' },
];

export const DISCOMFORT_OPTIONS: { id: DigestiveDiscomfort; es: string; en: string }[] = [
  { id: 'none', es: 'Ninguna', en: 'None' },
  { id: 'bloating', es: 'Hinchazón', en: 'Bloating' },
  { id: 'heaviness', es: 'Pesadez', en: 'Heaviness' },
  { id: 'gas', es: 'Gases', en: 'Gas' },
  { id: 'reflux', es: 'Acidez', en: 'Reflux' },
  { id: 'nausea', es: 'Náuseas', en: 'Nausea' },
];

function isValidEntry(v: unknown): v is MealFeedbackEntry {
  if (!v || typeof v !== 'object') return false;
  const r = v as Record<string, unknown>;
  return (
    typeof r.id === 'string' &&
    typeof r.mealTitle === 'string' &&
    Array.isArray(r.discomforts) &&
    typeof r.createdAt === 'string'
  );
}

/** Toggles a digestive discomfort chip while keeping 'none' mutually exclusive. */
export function toggleDiscomfort(
  current: DigestiveDiscomfort[],
  target: DigestiveDiscomfort,
): DigestiveDiscomfort[] {
  if (target === 'none') {
    return current.includes('none') ? [] : ['none'];
  }
  const withoutNone = current.filter((d) => d !== 'none');
  return withoutNone.includes(target)
    ? withoutNone.filter((d) => d !== target)
    : [...withoutNone, target];
}

export function hasAnyFeedback(draft: {
  satiety: SatietyLevel | null;
  satisfaction: SatisfactionLevel | null;
  discomforts: DigestiveDiscomfort[];
}): boolean {
  return draft.satiety !== null || draft.satisfaction !== null || draft.discomforts.length > 0;
}

export function loadMealFeedback(userId: string | null, store?: KeyStore): MealFeedbackEntry[] {
  const raw = readUserJson(userId, MEAL_FEEDBACK_KEY, store);
  if (!Array.isArray(raw)) return [];
  return raw
    .filter(isValidEntry)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .slice(0, MAX_MEAL_FEEDBACK);
}

export function saveMealFeedbackEntry(
  userId: string | null,
  input: {
    mealTitle: string;
    satiety: SatietyLevel | null;
    satisfaction: SatisfactionLevel | null;
    discomforts: DigestiveDiscomfort[];
    notes?: string;
  },
  nowIso: string = new Date().toISOString(),
  store?: KeyStore,
): MealFeedbackEntry | null {
  if (!hasAnyFeedback(input)) return null;
  const entry: MealFeedbackEntry = {
    id: `mf-${nowIso}-${Math.random().toString(36).slice(2, 7)}`,
    mealTitle: input.mealTitle.trim().slice(0, 120) || 'Comida',
    satiety: input.satiety,
    satisfaction: input.satisfaction,
    discomforts: input.discomforts,
    notes: input.notes?.trim() ? input.notes.trim().slice(0, 240) : undefined,
    createdAt: nowIso,
  };
  const next = [entry, ...loadMealFeedback(userId, store)].slice(0, MAX_MEAL_FEEDBACK);
  writeUserJson(userId, MEAL_FEEDBACK_KEY, next, store);
  return entry;
}
