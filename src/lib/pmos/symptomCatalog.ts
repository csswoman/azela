import type { PMOSSymptomEntry } from '@/types';
import { SKIN_ZONES, ZONE_KEYS, type SkinZone } from '@/lib/skincare/skincare';

export const LEGACY_SYMPTOM_KEYS = ['acne', 'fatigue', 'hirsutism', 'hair_loss', 'mood_swings', 'bloating'] as const;
export const SYMPTOM_GROUPS = {
  skin: { es: 'Piel y cabello', en: 'Skin & hair' },
  wellbeing: { es: 'Energía, ánimo y sueño', en: 'Energy, mood & sleep' },
  digestion: { es: 'Digestión y apetito', en: 'Digestion & appetite' },
  body: { es: 'Dolor y otras molestias', en: 'Pain & other discomfort' },
};
export type SymptomGroup = keyof typeof SYMPTOM_GROUPS;
export const SYMPTOM_CATALOG = [
  ['acne', 'skin', 'Acné', 'Acne'],
  ['hirsutism', 'skin', 'Vello no deseado', 'Unwanted hair'],
  ['hair_loss', 'skin', 'Caída del cabello', 'Hair loss'],
  ['acanthosis', 'skin', 'Oscurecimiento y engrosamiento (acantosis)', 'Darkening and thickening (acanthosis)'],
  ['oily_skin', 'skin', 'Piel grasa', 'Oily skin'],
  ['dry_skin', 'skin', 'Resequedad', 'Dry skin'],
  ['skin_irritation', 'skin', 'Irritación o ardor', 'Irritation or burning'],
  ['post_acne_marks', 'skin', 'Marcas después del acné', 'Post-acne marks'],
  ['itching', 'skin', 'Picazón', 'Itching'],
  ['fatigue', 'wellbeing', 'Cansancio', 'Fatigue'],
  ['mood_swings', 'wellbeing', 'Cambios de ánimo', 'Mood changes'],
  ['anxiety', 'wellbeing', 'Sensación de ansiedad', 'Feeling anxious'],
  ['low_mood', 'wellbeing', 'Ánimo bajo', 'Low mood'],
  ['sleep_difficulty', 'wellbeing', 'Dificultad para dormir', 'Difficulty sleeping'],
  ['brain_fog', 'wellbeing', 'Dificultad para concentrarme', 'Difficulty concentrating'],
  ['bloating', 'digestion', 'Hinchazón abdominal', 'Bloating'],
  ['cravings', 'digestion', 'Antojos', 'Cravings'],
  ['constipation', 'digestion', 'Estreñimiento', 'Constipation'],
  ['diarrhea', 'digestion', 'Diarrea', 'Diarrhea'],
  ['headache', 'body', 'Dolor de cabeza', 'Headache'],
  ['cramps', 'body', 'Cólicos', 'Cramps'],
  ['pelvic_pain', 'body', 'Molestia pélvica', 'Pelvic discomfort'],
  ['breast_tenderness', 'body', 'Sensibilidad en los senos', 'Breast tenderness'],
  ['hot_flushes', 'body', 'Sofocos', 'Hot flushes'],
] as const;
export type SymptomKey = typeof SYMPTOM_CATALOG[number][0];
export type Severity = 0 | 1 | 2 | 3;
export type SymptomScores = Partial<Record<SymptomKey, Severity>>;
export const SYMPTOM_KEYS = SYMPTOM_CATALOG.map(([key]) => key);
/** Skin areas for the daily log: the same list (keys and labels) as the skincare zones. */
export const SKIN_AREAS: Record<SkinZone, { es: string; en: string }> = Object.fromEntries(
  ZONE_KEYS.map((zone) => [zone, { es: SKIN_ZONES[zone].es, en: SKIN_ZONES[zone].en }]),
) as Record<SkinZone, { es: string; en: string }>;
export function symptomLabel(key: string, lang: 'es' | 'en'): string {
  const item = SYMPTOM_CATALOG.find(([k]) => k === key);
  return item ? item[lang === 'es' ? 2 : 3] : key;
}
export function validScores(value: unknown): SymptomScores {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return {};
  return Object.fromEntries(Object.entries(value).filter(([key, score]) =>
    SYMPTOM_KEYS.includes(key as SymptomKey) && typeof score === 'number' && Number.isInteger(score) && score >= 0 && score <= 3,
  )) as SymptomScores;
}
/** null means a legacy row: only the six original columns were recorded. {} means nothing rated. */
export function scoresFromEntry(entry: Partial<PMOSSymptomEntry>): SymptomScores {
  if (entry.symptom_scores != null) return validScores(entry.symptom_scores);
  return validScores(Object.fromEntries(LEGACY_SYMPTOM_KEYS.flatMap((key) => entry[key] == null ? [] : [[key, entry[key]]])));
}
