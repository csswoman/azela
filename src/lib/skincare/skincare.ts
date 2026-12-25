/** Skincare products, routines and zones. Pure helpers shared by the skincare view. */
import { daysBetweenISO } from '@/lib/cycle/cycleEngine';
import type { Habit, HabitLog, HabitLogStatus, HabitStepDetail } from '@/types';

export { daysBetweenISO as daysBetween };

export type RoutineTime = 'morning' | 'evening';
export type SkinZone = 'face' | 'neck' | 'armpits' | 'folds' | 'chest' | 'back' | 'scalp' | 'other';
export type ProductCategory = 'cleanser' | 'treatment' | 'exfoliant' | 'hydration' | 'sunscreen' | 'night' | 'other';
export type RemainingAmount = '' | 'full' | 'medium' | 'low' | 'empty';
export type ProductFrequency = '' | 'daily' | 'twice_daily' | 'alternate' | 'weekly' | 'as_needed';
type Label = { es: string; en: string };

export const PERSONAL_CARE_DEPARTMENT = 'Cuidado personal';

export const REMAINING_LEVELS: Record<Exclude<RemainingAmount, ''>, Label> = {
  full: { es: 'Lleno', en: 'Full' },
  medium: { es: 'A mitad', en: 'Halfway' },
  low: { es: 'Queda poco', en: 'Running low' },
  empty: { es: 'Agotado', en: 'Empty' },
};
export const REMAINING_KEYS = Object.keys(REMAINING_LEVELS) as Exclude<RemainingAmount, ''>[];

export const PRODUCT_FREQUENCIES: Record<Exclude<ProductFrequency, ''>, Label> = {
  daily: { es: 'Diario', en: 'Daily' },
  twice_daily: { es: '2 veces al día', en: 'Twice daily' },
  alternate: { es: 'Días alternos', en: 'Every other day' },
  weekly: { es: 'Semanal', en: 'Weekly' },
  as_needed: { es: 'Según necesidad', en: 'As needed' },
};
export const FREQUENCY_KEYS = Object.keys(PRODUCT_FREQUENCIES) as Exclude<ProductFrequency, ''>[];

export const PRODUCT_ICONS = [
  'hand_soap',
  'water_drop',
  'science',
  'drop_half',
  'wb_sunny',
  'nightlight',
  'spa',
  'clean_hands',
  'sanitizer',
  'sparkle',
] as const;

export const SKIN_ZONES: Record<SkinZone, Label & { icon: string }> = {
  face: { es: 'Cara', en: 'Face', icon: 'face' },
  neck: { es: 'Cuello', en: 'Neck', icon: 'neck' },
  armpits: { es: 'Axilas', en: 'Armpits', icon: 'hand_palm' },
  folds: { es: 'Pliegues', en: 'Skin folds', icon: 'person_simple' },
  chest: { es: 'Pecho', en: 'Chest', icon: 'heart' },
  back: { es: 'Espalda', en: 'Back', icon: 'person' },
  scalp: { es: 'Cuero cabelludo', en: 'Scalp', icon: 'face' },
  other: { es: 'Otra zona', en: 'Other area', icon: 'more_horiz' },
};
export const ZONE_KEYS = Object.keys(SKIN_ZONES) as SkinZone[];

export const PRODUCT_CATEGORIES: Record<ProductCategory, Label & { icon: string; tone: string }> = {
  cleanser: { es: 'Limpiador', en: 'Cleanser', icon: 'hand_soap', tone: 'bg-verde-soft text-verde-ink' },
  treatment: { es: 'Sérum o tratamiento', en: 'Serum or treatment', icon: 'water_drop', tone: 'bg-verde-soft text-verde-ink' },
  exfoliant: { es: 'Ácido o exfoliante', en: 'Acid or exfoliant', icon: 'science', tone: 'bg-rosa-soft text-vino' },
  hydration: { es: 'Hidratante', en: 'Moisturizer', icon: 'drop_half', tone: 'bg-verde-soft text-verde-ink' },
  sunscreen: { es: 'Protector solar', en: 'Sunscreen', icon: 'wb_sunny', tone: 'bg-rosa-soft text-vino' },
  night: { es: 'Retinoide o de noche', en: 'Retinoid or night', icon: 'nightlight', tone: 'bg-muted text-muted-foreground' },
  other: { es: 'Otro', en: 'Other', icon: 'sparkle', tone: 'bg-muted text-muted-foreground' },
};
export const CATEGORY_KEYS = Object.keys(PRODUCT_CATEGORIES) as ProductCategory[];

/** Photo areas (see lib/photos/progress) that belong to skin care, in display order. */
export const SKIN_PHOTO_AREAS = ['face', 'chin', 'neck', 'armpits', 'scalp', 'chest', 'back', 'other'] as const;

/** Habit names that mark a skincare routine as done, in both languages. */
export const ROUTINE_HABITS: Record<RoutineTime, Label> = {
  morning: { es: 'Rutina de piel de mañana', en: 'Morning skincare' },
  evening: { es: 'Rutina de piel de noche', en: 'Evening skincare' },
};
export function routineHabitTime(name: string): RoutineTime | null {
  const n = name.trim().toLowerCase();
  for (const time of ['morning', 'evening'] as const) {
    if (n === ROUTINE_HABITS[time].es.toLowerCase() || n === ROUTINE_HABITS[time].en.toLowerCase()) return time;
  }
  return null;
}

export interface SkinProduct {
  id: string;
  title: string;
  details: string;
  category: ProductCategory;
  concentration: string;
  routine_times: RoutineTime[];
  zones: SkinZone[];
  entry_date: string | null;
  end_date: string | null;
  paused_at: string | null;
  morning_position: number | null;
  evening_position: number | null;
  brand?: string;
  opened_at?: string | null;
  expires_at?: string | null;
  frequency?: string;
  remaining_amount?: RemainingAmount;
  rating?: number | null;
  custom_icon?: string;
}

const isTime = (v: unknown): v is RoutineTime => v === 'morning' || v === 'evening';
const isZone = (v: unknown): v is SkinZone => typeof v === 'string' && Object.hasOwn(SKIN_ZONES, v);
const isRemaining = (v: unknown): v is RemainingAmount =>
  v === '' || v === 'full' || v === 'medium' || v === 'low' || v === 'empty';

/** Turns a raw `self_care_entries` row into a product, dropping unknown values. */
export function parseProduct(row: Record<string, unknown>): SkinProduct {
  const category = typeof row.category === 'string' && Object.hasOwn(PRODUCT_CATEGORIES, row.category) ? row.category as ProductCategory : 'other';
  const date = (v: unknown) => (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : null);
  const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : null);
  const rawRating = num(row.rating);
  const rating = rawRating !== null && rawRating >= 1 && rawRating <= 5 ? Math.round(rawRating) : null;
  return {
    id: String(row.id),
    title: String(row.title ?? ''),
    details: typeof row.details === 'string' ? row.details : '',
    category,
    concentration: typeof row.concentration === 'string' ? row.concentration : '',
    routine_times: Array.isArray(row.routine_times) ? [...new Set(row.routine_times.filter(isTime))] : [],
    zones: Array.isArray(row.zones) ? [...new Set(row.zones.filter(isZone))] : [],
    entry_date: date(row.entry_date),
    end_date: date(row.end_date),
    paused_at: date(row.paused_at),
    morning_position: num(row.morning_position),
    evening_position: num(row.evening_position),
    brand: typeof row.brand === 'string' ? row.brand : '',
    opened_at: date(row.opened_at),
    expires_at: date(row.expires_at),
    frequency: typeof row.frequency === 'string' ? row.frequency : '',
    remaining_amount: isRemaining(row.remaining_amount) ? row.remaining_amount : '',
    rating,
    custom_icon: typeof row.custom_icon === 'string' ? row.custom_icon : '',
  };
}

/** Whole days between two ISO dates (b − a). */
export type ProductStatus = 'active' | 'paused' | 'ended' | 'upcoming';
export function productStatus(p: SkinProduct, today: string): ProductStatus {
  if (p.end_date && p.end_date < today) return 'ended';
  if (p.paused_at) return 'paused';
  if (p.entry_date && p.entry_date > today) return 'upcoming';
  return 'active';
}

/** Day of use on `date`, counting the start date as day 1. Null without a start date or before it. */
export function dayOfUse(p: SkinProduct, date: string): number | null {
  if (!p.entry_date || p.entry_date > date) return null;
  return daysBetweenISO(p.entry_date, date) + 1;
}

/** Products in use on a given date: started by then, not yet ended and not in a pause that began by then. */
export function productsOnDate(products: SkinProduct[], date: string): SkinProduct[] {
  return products.filter((p) => p.entry_date && p.entry_date <= date && (!p.end_date || p.end_date >= date) && !(p.paused_at && p.paused_at <= date));
}

const positionOf = (p: SkinProduct, time: RoutineTime) => (time === 'morning' ? p.morning_position : p.evening_position);

/** Active products that are a step of the routine, in step order (unpositioned ones last, by name). */
export function routineSteps(products: SkinProduct[], time: RoutineTime, today: string): SkinProduct[] {
  return products
    .filter((p) => p.routine_times.includes(time) && productStatus(p, today) === 'active')
    .sort((a, b) => (positionOf(a, time) ?? 1e6) - (positionOf(b, time) ?? 1e6) || a.title.localeCompare(b.title));
}

/** Active products that could be added to the routine. */
export function routineCandidates(products: SkinProduct[], time: RoutineTime, today: string): SkinProduct[] {
  return products.filter((p) => !p.routine_times.includes(time) && productStatus(p, today) === 'active');
}

/** New positions (index-based) after moving step `index` by `delta`. Only changed rows are returned. */
export function moveStep(steps: SkinProduct[], index: number, delta: -1 | 1, time: RoutineTime): { id: string; position: number }[] {
  const target = index + delta;
  if (index < 0 || index >= steps.length || target < 0 || target >= steps.length) return [];
  const order = [...steps];
  [order[index], order[target]] = [order[target], order[index]];
  return order.flatMap((p, i) => (positionOf(p, time) === i ? [] : [{ id: p.id, position: i }]));
}

export function zoneCounts(products: SkinProduct[], today: string): Record<SkinZone, number> {
  const counts = Object.fromEntries(ZONE_KEYS.map((z) => [z, 0])) as Record<SkinZone, number>;
  for (const p of products) if (productStatus(p, today) !== 'ended') for (const z of p.zones) counts[z]++;
  return counts;
}

/** "Limpiador 10 %" style label. */
export function productLabel(p: Pick<SkinProduct, 'title' | 'concentration'>): string {
  return p.concentration ? `${p.title} ${p.concentration}` : p.title;
}

/** Monday-first dates (ISO) of the week containing `today`. */
export function weekDates(today: string): string[] {
  const d = new Date(`${today}T12:00:00Z`);
  const monday = new Date(d);
  monday.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7));
  return Array.from({ length: 7 }, (_, i) => {
    const x = new Date(monday);
    x.setUTCDate(monday.getUTCDate() + i);
    return x.toISOString().slice(0, 10);
  });
}

/* ------------------------------------------- Persistent habit linking */

export interface RoutineHabitResolution {
  /** Resolved habit when unambiguous (either persistently linked or unique legacy match). */
  habit: Habit | null;
  /** Multiple legacy name matches that require the user to pick one without losing either history. */
  ambiguousCandidates: Habit[];
  /** True when the resolved habit came from a unique legacy name match and should be linked persistently. */
  needsLinkMigration: boolean;
}

/**
 * Resolves the habit for morning/evening skincare preferring the persistent
 * `linked_activity_type === 'skincare' && linked_activity_id === time` link.
 * Falls back to legacy name matching only when unambiguous; returns candidates if 2+ match.
 */
export function resolveRoutineHabit(habits: Habit[], time: RoutineTime): RoutineHabitResolution {
  const active = habits.filter((h) => !h.archived_at && h.active !== false);
  const linked = active.find((h) => h.linked_activity_type === 'skincare' && h.linked_activity_id === time);
  if (linked) {
    return { habit: linked, ambiguousCandidates: [], needsLinkMigration: false };
  }
  const legacyMatches = active.filter((h) => !h.linked_activity_type && routineHabitTime(h.name) === time);
  if (legacyMatches.length === 1) {
    return { habit: legacyMatches[0], ambiguousCandidates: [], needsLinkMigration: true };
  }
  if (legacyMatches.length > 1) {
    return { habit: null, ambiguousCandidates: legacyMatches, needsLinkMigration: false };
  }
  return { habit: null, ambiguousCandidates: [], needsLinkMigration: false };
}

/* ---------------------------------------- Immutable daily step snapshots */

/**
 * Builds the step snapshot for a date from active `routineSteps`.
 * If `existing` already has recorded steps for that day, keeps those entries intact
 * so reordering, pausing or ending a product later never rewrites the past.
 */
export function buildRoutineStepSnapshot(
  activeSteps: SkinProduct[],
  existing?: HabitStepDetail[] | null,
): HabitStepDetail[] {
  if (Array.isArray(existing) && existing.length > 0) {
    return existing.map((step) => ({ id: step.id, label: step.label, done: Boolean(step.done) }));
  }
  return activeSteps.map((p) => ({
    id: p.id,
    label: productLabel(p),
    done: false,
  }));
}

/**
 * Today's snapshot, which still follows the routine: products added today join as undone and undone
 * ones that left the routine drop out. Steps already done stay, even if their product was removed.
 */
export function todayRoutineSnapshot(activeSteps: SkinProduct[], existing?: HabitStepDetail[] | null): HabitStepDetail[] {
  const before = buildRoutineStepSnapshot(activeSteps, existing);
  const current = activeSteps.map((p) => ({ id: p.id, label: productLabel(p), done: before.some((s) => s.id === p.id && s.done) }));
  const removedButDone = before.filter((s) => s.done && !activeSteps.some((p) => p.id === s.id));
  return [...current, ...removedButDone];
}

export interface RoutineStepOutcome {
  steps: HabitStepDetail[];
  doneCount: number;
  totalCount: number;
  completed: boolean;
  status: HabitLogStatus;
}

export function evaluateRoutineSteps(steps: HabitStepDetail[]): RoutineStepOutcome {
  const totalCount = steps.length;
  const doneCount = steps.filter((s) => s.done).length;
  if (totalCount === 0) {
    return { steps, doneCount: 0, totalCount: 0, completed: false, status: 'pending' };
  }
  const completed = doneCount === totalCount;
  const status: HabitLogStatus = completed ? 'done' : doneCount > 0 ? 'partial' : 'pending';
  return { steps, doneCount, totalCount, completed, status };
}

export function toggleRoutineStepSnapshot(
  steps: HabitStepDetail[],
  stepId: string,
): RoutineStepOutcome {
  const next = steps.map((s) => (s.id === stepId ? { ...s, done: !s.done } : s));
  return evaluateRoutineSteps(next);
}

export function completeAllRoutineStepsSnapshot(steps: HabitStepDetail[]): RoutineStepOutcome {
  const next = steps.map((s) => ({ ...s, done: true }));
  return evaluateRoutineSteps(next);
}

export type RoutineLogMode = 'detailed' | 'legacy' | 'empty';

/**
 * Summarizes a routine log without ever converting old `completed: true` rows
 * without `step_details` into claims that every individual product was used.
 */
export function summarizeRoutineLog(log?: HabitLog | null): {
  mode: RoutineLogMode;
  doneCount: number;
  totalCount: number;
  completed: boolean;
  status: HabitLogStatus;
} {
  if (!log) {
    return { mode: 'empty', doneCount: 0, totalCount: 0, completed: false, status: 'pending' };
  }
  if (Array.isArray(log.step_details) && log.step_details.length > 0) {
    const out = evaluateRoutineSteps(log.step_details);
    return {
      mode: 'detailed',
      doneCount: out.doneCount,
      totalCount: out.totalCount,
      completed: out.completed,
      status: log.status ?? out.status,
    };
  }
  if (log.completed) {
    return { mode: 'legacy', doneCount: 0, totalCount: 0, completed: true, status: log.status ?? 'done' };
  }
  return { mode: 'empty', doneCount: 0, totalCount: 0, completed: false, status: log.status ?? 'pending' };
}

/* ------------------------------------------- Expiry & private restocking */

export type ProductExpiryState = 'none' | 'ok' | 'soon' | 'expired';

/** Checks declared expiry date relative to `today` (soon = 0..30 days). */
export function productExpiryState(expiresAt: string | null | undefined, today: string): ProductExpiryState {
  if (!expiresAt) return 'none';
  if (expiresAt < today) return 'expired';
  if (daysBetweenISO(today, expiresAt) <= 30) return 'soon';
  return 'ok';
}

/** Builds a private personal-care restock line for the shared shopping list. */
export function buildRestockShoppingInput(product: Pick<SkinProduct, 'id' | 'title' | 'brand' | 'concentration'>, weekStart: string) {
  const parts = [product.brand?.trim(), productLabel(product)].filter(Boolean);
  return {
    weekStart,
    label: parts.join(' ').slice(0, 80),
    source: 'restock' as const,
    quantity: 1,
    unit: 'unit',
    department: PERSONAL_CARE_DEPARTMENT,
    isPrivate: true,
    extraPurchase: true,
    recipeRef: `skincare:${product.id}`,
  };
}
