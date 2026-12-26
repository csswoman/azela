import type { MealSlot } from '@/lib/planner/week';
import type { GlucoseContext } from '@/lib/pmos/metrics';
import type { NewMetricEntry } from '@/hooks/usePMOSMetrics';

export interface MealColumns {
  meal_slot: MealSlot | null;
  meal_label: string | null;
  minutes_after_meal: 60 | 120 | null;
}

export type MealSelection =
  | { kind: 'planner'; slot: MealSlot; title: string }
  | { kind: 'free'; text: string; slot: MealSlot | null };

export type BuildMealColumnsResult =
  | { ok: true; columns: MealColumns }
  | { ok: false; error: 'slot_required' };

const EMPTY: MealColumns = { meal_slot: null, meal_label: null, minutes_after_meal: null };

/** Maps the glucose form state to the three meal columns. */
export function buildMealColumns(input: {
  context: GlucoseContext;
  selection: MealSelection | null;
  interval: 1 | 2 | null;
}): BuildMealColumnsResult {
  if (input.context !== 'post_meal') return { ok: true, columns: { ...EMPTY } };

  const minutes = input.interval === 1 ? 60 : input.interval === 2 ? 120 : null;
  const sel = input.selection;

  if (!sel) return { ok: true, columns: { ...EMPTY, minutes_after_meal: minutes } };

  if (sel.kind === 'planner') {
    return {
      ok: true,
      columns: { meal_slot: sel.slot, meal_label: sel.title.trim() || null, minutes_after_meal: minutes },
    };
  }

  const text = sel.text.trim();
  if (!text) return { ok: true, columns: { ...EMPTY, minutes_after_meal: minutes } };
  if (!sel.slot) return { ok: false, error: 'slot_required' };
  return { ok: true, columns: { meal_slot: sel.slot, meal_label: text, minutes_after_meal: minutes } };
}

/** Readings outside this are typing mistakes, or mmol/L written as mg/dL. */
export const GLUCOSE_RANGE = { min: 20, max: 600 };

export function parseGlucose(text: string): number | null {
  const t = text.trim();
  if (!/^\d+([.,]\d+)?$/.test(t)) return null;
  const value = Number(t.replace(',', '.'));
  return value >= GLUCOSE_RANGE.min && value <= GLUCOSE_RANGE.max ? value : null;
}

/** A post-meal reading ready to save. The meal is kept even when it has no name. */
export function postMealEntry(input: { date: string; glucose: number; slot: MealSlot | null; label: string; interval: 1 | 2; mealColumns: boolean }): NewMetricEntry {
  const entry: NewMetricEntry = { date: input.date, glucose_mg_dl: input.glucose, glucose_context: 'post_meal' };
  if (!input.mealColumns) return entry;
  const meal = buildMealColumns({
    context: 'post_meal', interval: input.interval,
    selection: input.slot ? { kind: 'planner', slot: input.slot, title: input.label } : null,
  });
  return meal.ok ? { ...entry, ...meal.columns } : entry;
}

export interface GlucoseDraft {
  value: string;
  slot: MealSlot | null;
  label: string;
  interval: 1 | 2;
}
export const EMPTY_GLUCOSE_DRAFT: GlucoseDraft = { value: '', slot: null, label: '', interval: 2 };

/** Latest day, other than `date`, with a reading typed but not saved. */
export function pendingGlucoseDate(drafts: Record<string, GlucoseDraft>, date: string): string | null {
  return Object.keys(drafts).filter((d) => d !== date && drafts[d].value.trim()).sort().at(-1) ?? null;
}

/** "Añadir glucosa" shows only for done meals and only when the columns exist. */
export function canAddGlucoseFromMeal(done: boolean, mealColumnsAvailable: boolean): boolean {
  return done && mealColumnsAvailable;
}
