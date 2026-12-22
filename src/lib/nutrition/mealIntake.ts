import { mealTitle, parseMealAnalysis, type MealAnalysis, type Range } from '@/lib/nutrition/mealAnalysis';
import type { SatietyLevel } from '@/lib/nutrition/mealFeedback';
import type { ProteinMealPlan } from '@/lib/nutrition/targets';
import type { MealSlot } from '@/lib/planner/week';

export type MealIntakeStatus = 'legacy' | 'preliminary' | 'confirmed';
export type MealIntakeSource =
  | 'legacy'
  | 'photo'
  | 'text'
  | 'barcode'
  | 'plate'
  | 'frequent'
  | 'plan'
  | 'repeat'
  | 'manual';

export interface MealIntakeRecord {
  id: string;
  created_at: string;
  thumbnail: string | null;
  result: MealAnalysis | null;
  raw: string | null;
  status?: MealIntakeStatus;
  consumed_date?: string | null;
  consumed_time?: string | null;
  slot?: MealSlot | null;
  source?: MealIntakeSource;
  title?: string | null;
  servings?: number | null;
  plan_entry_id?: string | null;
  operation_key?: string | null;
  feeling?: SatietyLevel | null;
  notes?: string | null;
}

export interface IntakeNutrients {
  protein: number | null;
  fat: number | null;
  carbs: number | null;
  calories: number | null;
}

export interface IntakeDaySummary {
  /** Summed known values (used by existing progress bars). */
  protein: number;
  fat: number;
  carbs: number;
  calories: number;
  /** How many counted records actually carried each nutrient (unknowns are never estimated). */
  knownProteinCount: number;
  knownFatCount: number;
  knownCarbsCount: number;
  knownCaloriesCount: number;
  /** Total counted records (confirmed + legacy). */
  count: number;
  confirmedCount: number;
  legacyCount: number;
  preliminaryCount: number;
}

export interface IntakeRangeSummary {
  total: IntakeDaySummary;
  byDate: Record<string, IntakeDaySummary>;
}

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;

/** Local YYYY-MM-DD derived from an ISO timestamp. */
export function localDateFromIso(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso.slice(0, 10);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/** Local HH:MM derived from an ISO timestamp. */
export function localTimeFromIso(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '12:00';
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

export function effectiveStatus(row: Pick<MealIntakeRecord, 'status'>): MealIntakeStatus {
  if (row.status === 'preliminary' || row.status === 'confirmed' || row.status === 'legacy') {
    return row.status;
  }
  return 'legacy';
}

export function effectiveDate(row: Pick<MealIntakeRecord, 'consumed_date' | 'created_at'>): string {
  if (row.consumed_date && DATE_RE.test(row.consumed_date)) return row.consumed_date;
  return localDateFromIso(row.created_at);
}

export function effectiveTime(row: Pick<MealIntakeRecord, 'consumed_time' | 'created_at'>): string {
  if (row.consumed_time && TIME_RE.test(row.consumed_time)) return row.consumed_time;
  return localTimeFromIso(row.created_at);
}

export function effectiveServings(row: Pick<MealIntakeRecord, 'servings'>): number {
  const n = Number(row.servings);
  return Number.isFinite(n) && n > 0 ? Math.min(50, Math.round(n * 100) / 100) : 1;
}

/** Only confirmed intakes and preserved legacy records count toward daily totals. Preliminary analyses do not. */
export function isCountedAsIntake(row: Pick<MealIntakeRecord, 'status'>): boolean {
  const st = effectiveStatus(row);
  return st === 'confirmed' || st === 'legacy';
}

function rangeMidpoint(r: Range | null | undefined): number | null {
  if (!r) return null;
  const lo = Number(r.min);
  const hi = Number(r.max);
  if (!Number.isFinite(lo) || !Number.isFinite(hi)) return null;
  return (lo + hi) / 2;
}

export function resolvedAnalysis(row: Pick<MealIntakeRecord, 'result' | 'raw'>): MealAnalysis | null {
  return row.result ?? (row.raw ? parseMealAnalysis(row.raw) : null);
}

/** Scaled nutrients for one record. Unknown nutrients stay null (never estimated or coerced to 0). */
export function mealIntakeNutrients(row: MealIntakeRecord): IntakeNutrients {
  const r = resolvedAnalysis(row);
  if (!r) return { protein: null, fat: null, carbs: null, calories: null };
  const s = effectiveServings(row);
  const scale = (v: number | null) => (v === null ? null : v * s);
  return {
    protein: scale(rangeMidpoint(r.macros?.protein)),
    fat: scale(rangeMidpoint(r.macros?.fat)),
    carbs: scale(rangeMidpoint(r.macros?.carbs)),
    calories: scale(rangeMidpoint(r.calories)),
  };
}

export function hasAnyKnownNutrient(n: IntakeNutrients): boolean {
  return n.protein !== null || n.fat !== null || n.carbs !== null || n.calories !== null;
}

function emptyDaySummary(): IntakeDaySummary {
  return {
    protein: 0,
    fat: 0,
    carbs: 0,
    calories: 0,
    knownProteinCount: 0,
    knownFatCount: 0,
    knownCarbsCount: 0,
    knownCaloriesCount: 0,
    count: 0,
    confirmedCount: 0,
    legacyCount: 0,
    preliminaryCount: 0,
  };
}

function addToSummary(target: IntakeDaySummary, row: MealIntakeRecord): void {
  const st = effectiveStatus(row);
  if (st === 'preliminary') {
    target.preliminaryCount += 1;
    return;
  }
  target.count += 1;
  if (st === 'legacy') target.legacyCount += 1;
  else target.confirmedCount += 1;

  const n = mealIntakeNutrients(row);
  if (n.protein !== null) {
    target.protein += n.protein;
    target.knownProteinCount += 1;
  }
  if (n.fat !== null) {
    target.fat += n.fat;
    target.knownFatCount += 1;
  }
  if (n.carbs !== null) {
    target.carbs += n.carbs;
    target.knownCarbsCount += 1;
  }
  if (n.calories !== null) {
    target.calories += n.calories;
    target.knownCaloriesCount += 1;
  }
}

/** Unified range aggregator for Hoy, Nutrition targets, summary and progress. */
export function aggregateIntakeRange(
  rows: MealIntakeRecord[],
  fromDate: string,
  toDate: string,
): IntakeRangeSummary {
  const total = emptyDaySummary();
  const byDate: Record<string, IntakeDaySummary> = {};

  for (const row of rows) {
    const day = effectiveDate(row);
    if (day < fromDate || day > toDate) continue;
    const bucket = byDate[day] ?? (byDate[day] = emptyDaySummary());
    addToSummary(bucket, row);
    addToSummary(total, row);
  }

  return { total, byDate };
}

export function buildMealDisplayTitle(row: MealIntakeRecord, isEs: boolean): string {
  const cleanTitle = row.title?.trim();
  if (cleanTitle) return cleanTitle;
  const r = resolvedAnalysis(row);
  if (r) {
    const t = mealTitle(r);
    if (t) return t;
    if (r.summary?.trim()) return r.summary.trim().slice(0, 80);
  }
  if (row.raw?.trim()) return row.raw.trim().slice(0, 60);
  return isEs ? 'Comida registrada' : 'Logged meal';
}

export function makeMealOperationKey(prefix: string, ...parts: Array<string | number | null | undefined>): string {
  const safe = parts
    .filter((p) => p !== null && p !== undefined && String(p).trim() !== '')
    .map((p) => String(p).trim().toLowerCase().replace(/[^a-z0-9_-]+/g, '-').slice(0, 24))
    .join(':');
  const raw = `${prefix}:${safe}`;
  return raw.slice(0, 120);
}

/** Builds a new confirmed intake payload from a previous day's meal WITHOUT copying its photo. */
export function buildRepeatMealDraft(
  source: MealIntakeRecord,
  targetDate: string,
  targetTime?: string,
  slotOverride?: MealSlot | null,
) {
  const resolved = resolvedAnalysis(source);
  const title = source.title?.trim() || (resolved ? mealTitle(resolved) : '') || source.raw?.trim().slice(0, 80) || 'Comida';
  return {
    thumbnail: null,
    result: resolved,
    raw: resolved ? '' : source.raw ?? '',
    status: 'confirmed' as const,
    consumed_date: targetDate,
    consumed_time: targetTime && TIME_RE.test(targetTime) ? targetTime : effectiveTime(source),
    slot: slotOverride !== undefined ? slotOverride : source.slot ?? null,
    source: 'repeat' as const,
    title: title.slice(0, 160),
    servings: effectiveServings(source),
    plan_entry_id: null,
    operation_key: makeMealOperationKey('repeat', source.id, targetDate),
    feeling: null,
    notes: null,
  };
}

/** Maps a protein meal plan slot index/label to the planner MealSlot. */
export function mealSlotFromLabel(label: string, mealsPerDay: number, index: number): MealSlot {
  const l = label.toLowerCase();
  if (l.includes('desayuno') || l.includes('breakfast')) return 'breakfast';
  if (l.includes('merienda') || l.includes('snack')) return 'snack';
  if (l.includes('cena') || l.includes('dinner')) return 'dinner';
  if (l.includes('comida') || l.includes('almuerzo') || l.includes('lunch')) return 'lunch';
  if (mealsPerDay === 3) return (['breakfast', 'lunch', 'dinner'] as const)[index] ?? 'lunch';
  return (['breakfast', 'lunch', 'snack', 'dinner'] as const)[index] ?? 'lunch';
}

export function inferSlotFromTime(time: string, plan?: ProteinMealPlan): MealSlot {
  const m = /^(\d{2}):(\d{2})$/.exec(time);
  const minutes = m ? Number(m[1]) * 60 + Number(m[2]) : 12 * 60;
  if (plan?.slots?.length) {
    let bestIdx = 0;
    plan.slots.forEach((s, i) => {
      const sm = /^(\d{2}):(\d{2})$/.exec(s.time);
      if (sm && Number(sm[1]) * 60 + Number(sm[2]) <= minutes) bestIdx = i;
    });
    const best = plan.slots[bestIdx];
    return mealSlotFromLabel(best.label, plan.mealsPerDay, best.index);
  }
  if (minutes < 11 * 60) return 'breakfast';
  if (minutes < 16 * 60) return 'lunch';
  if (minutes < 19 * 60) return 'snack';
  return 'dinner';
}

export function currentLocalTime(): string {
  const now = new Date();
  return `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
}

export function mealSlotDisplayName(slot: MealSlot, isEs: boolean): string {
  if (isEs) {
    return ({ breakfast: 'Desayuno', lunch: 'Almuerzo', snack: 'Merienda', dinner: 'Cena' } as const)[slot];
  }
  return ({ breakfast: 'Breakfast', lunch: 'Lunch', snack: 'Snack', dinner: 'Dinner' } as const)[slot];
}

export function mealSourceLabel(source: MealIntakeSource | undefined, isEs: boolean): string {
  switch (source) {
    case 'photo': return isEs ? 'Foto' : 'Photo';
    case 'text': return isEs ? 'Texto' : 'Text';
    case 'barcode': return isEs ? 'Código' : 'Barcode';
    case 'plate': return isEs ? 'Plato' : 'Plate';
    case 'frequent': return isEs ? 'Habitual' : 'Frequent';
    case 'plan': return isEs ? 'Mi plan' : 'My plan';
    case 'repeat': return isEs ? 'Repetida' : 'Repeated';
    case 'manual': return isEs ? 'Manual' : 'Manual';
    default: return isEs ? 'Legado' : 'Legacy';
  }
}

export function isPlanEntryLogged(
  entryId: string,
  date: string,
  rows: MealIntakeRecord[],
): boolean {
  return rows.some(
    (r) => r.plan_entry_id === entryId && isCountedAsIntake(r) && effectiveDate(r) === date,
  );
}
