import type { Metric } from '@/lib/cycle/patterns';
import { SYMPTOM_KEYS, symptomLabel, type SymptomKey } from '@/lib/pmos/symptomCatalog';
import { SYMPTOMS } from '@/features/cycle/components/SymptomGrid';
import type { Lang, PatternsText } from './patternsText';

const formatters = new Map<string, Intl.NumberFormat>();

/** Locale number with at most `digits` decimals (6,2 in Spanish, 6.2 in English). */
export function fmtNumber(value: number, lang: Lang, digits = 1): string {
  const id = `${lang}-${digits}`;
  let f = formatters.get(id);
  if (!f) { f = new Intl.NumberFormat(lang, { maximumFractionDigits: digits }); formatters.set(id, f); }
  return f.format(value);
}

/** Highest value on each metric's scale. */
export const METRIC_MAX: Record<Metric, number> = { energy: 10, sleep: 12, mood: 5 };

/** Short value with its unit, e.g. "6,5", "7,1 h", "4 / 5". */
export function fmtMetric(metric: Metric, value: number, lang: Lang): string {
  if (metric === 'sleep') return `${fmtNumber(value, lang)} h`;
  if (metric === 'mood') return `${fmtNumber(value, lang)} / 5`;
  return fmtNumber(value, lang);
}

/** Value for the selected-day row, e.g. "Energía 6 de 10", "Sueño 7,5 h", "Ánimo: Bien". */
export function fmtDayValue(metric: Metric, value: number, lang: Lang, tx: PatternsText): string {
  if (metric === 'energy') return `${tx.metrics.energy} ${fmtNumber(value, lang)} ${tx.of(10)}`;
  if (metric === 'sleep') return `${tx.metrics.sleep} ${fmtNumber(value, lang)} h`;
  return `${tx.metrics.mood}: ${tx.moodNames[Math.round(value) - 1] ?? value}`;
}

/** Catalog label, or the old quick-log label for symptoms without a catalog equivalent. */
export function symptomName(key: string, lang: Lang): string {
  if (SYMPTOM_KEYS.includes(key as SymptomKey)) return symptomLabel(key, lang);
  return lang === 'es' ? SYMPTOMS.find((s) => s.key === key)?.es ?? key : key;
}
