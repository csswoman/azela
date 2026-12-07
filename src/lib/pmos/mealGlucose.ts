import { addDays, type MealSlot } from '@/lib/planner/week';

/** mg/dL; applied to the average of the 120-minute readings of a group. */
export const SPIKE_THRESHOLD_MG_DL = 140;
export const MIN_READINGS_PER_MEAL = 2;
export const MIN_TREND_READINGS = 2;
export const MIN_POST_MEAL_TRENDS_ENTRIES = 5;

/** The only fields this module reads. */
export interface MealGlucoseReading {
  date?: string;
  glucose: number;
  mealLabel: string | null;
  mealSlot: MealSlot | null;
  minutesAfterMeal: 60 | 120 | null;
}

export interface MealGlucoseGroup {
  /** Normalized label. */
  key: string;
  /** First trimmed original label seen for this key. */
  label: string;
  averageMgDl: number;
  count: number;
  /** True only when the group has 120-minute readings and their mean is above the threshold. */
  aboveThreshold: boolean;
}

export interface MealGlucosePeriodComparison {
  currentAvg: number;
  previousAvg: number;
  /** Rounded percentage change from previousAvg to currentAvg (negative means lower). */
  deltaPct: number;
  currentCount: number;
  previousCount: number;
}

export interface MealSlotTrend extends MealGlucosePeriodComparison {
  slot: MealSlot;
}

export interface MealGlucoseTrends {
  overall: MealGlucosePeriodComparison | null;
  slots: MealSlotTrend[];
}

const SLOT_ORDER: MealSlot[] = ['breakfast', 'lunch', 'snack', 'dinner'];
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

/** Trim, strip accents, lowercase, collapse whitespace. */
export function normalizeMealLabel(label: string | null | undefined): string {
  if (!label) return '';
  return label
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

const mean = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;

export function groupMealGlucose(readings: readonly MealGlucoseReading[]): MealGlucoseGroup[] {
  const buckets = new Map<string, { label: string; all: number[]; at120: number[] }>();
  for (const r of readings) {
    if (!Number.isFinite(r.glucose)) continue;
    const key = normalizeMealLabel(r.mealLabel);
    if (!key) continue;
    let b = buckets.get(key);
    if (!b) {
      b = { label: (r.mealLabel ?? '').trim(), all: [], at120: [] };
      buckets.set(key, b);
    }
    b.all.push(r.glucose);
    if (r.minutesAfterMeal === 120) b.at120.push(r.glucose);
  }

  const groups: MealGlucoseGroup[] = [];
  for (const [key, b] of buckets) {
    if (b.all.length < MIN_READINGS_PER_MEAL) continue;
    groups.push({
      key,
      label: b.label,
      averageMgDl: mean(b.all),
      count: b.all.length,
      aboveThreshold: b.at120.length > 0 && mean(b.at120) > SPIKE_THRESHOLD_MG_DL,
    });
  }
  return groups.sort((a, b) =>
    b.averageMgDl - a.averageMgDl || (a.key < b.key ? -1 : a.key > b.key ? 1 : 0));
}

/** The card shows from 2 meals with data. */
export function hasEnoughMealData(groups: readonly MealGlucoseGroup[]): boolean {
  return groups.length >= 2;
}

function comparePeriod(current: number[], previous: number[]): MealGlucosePeriodComparison | null {
  if (current.length < MIN_TREND_READINGS || previous.length < MIN_TREND_READINGS) return null;
  const currentAvg = mean(current);
  const previousAvg = mean(previous);
  const deltaPct = previousAvg > 0 ? Math.round(((currentAvg - previousAvg) / previousAvg) * 100) : 0;
  return {
    currentAvg,
    previousAvg,
    deltaPct,
    currentCount: current.length,
    previousCount: previous.length,
  };
}

function compareDateWindows(
  readings: readonly MealGlucoseReading[],
  curStart: string,
  curEnd: string,
  prevStart: string,
  prevEnd: string,
): MealGlucoseTrends {
  const curAll: number[] = [];
  const prevAll: number[] = [];
  const bySlot = new Map<MealSlot, { cur: number[]; prev: number[] }>();

  for (const r of readings) {
    if (!Number.isFinite(r.glucose) || !r.date || !DATE_RE.test(r.date)) continue;
    const isCur = r.date >= curStart && r.date <= curEnd;
    const isPrev = r.date >= prevStart && r.date <= prevEnd;
    if (!isCur && !isPrev) continue;

    if (isCur) curAll.push(r.glucose);
    else prevAll.push(r.glucose);

    if (r.mealSlot && SLOT_ORDER.includes(r.mealSlot)) {
      let bucket = bySlot.get(r.mealSlot);
      if (!bucket) {
        bucket = { cur: [], prev: [] };
        bySlot.set(r.mealSlot, bucket);
      }
      if (isCur) bucket.cur.push(r.glucose);
      else bucket.prev.push(r.glucose);
    }
  }

  const overall = comparePeriod(curAll, prevAll);
  const slots: MealSlotTrend[] = [];
  for (const slot of SLOT_ORDER) {
    const bucket = bySlot.get(slot);
    if (!bucket) continue;
    const cmp = comparePeriod(bucket.cur, bucket.prev);
    if (cmp) slots.push({ slot, ...cmp });
  }
  return { overall, slots };
}

/**
 * Compares post-meal glucose averages from the last 7 days (`[today-6, today]`)
 * against the prior 7 days (`[today-13, today-7]`), overall and per meal slot.
 */
export function summarizeMealGlucoseTrends(
  readings: readonly MealGlucoseReading[],
  todayIso: string,
): MealGlucoseTrends {
  if (!DATE_RE.test(todayIso)) return { overall: null, slots: [] };
  return compareDateWindows(
    readings,
    addDays(todayIso, -6),
    todayIso,
    addDays(todayIso, -13),
    addDays(todayIso, -7),
  );
}

/**
 * Compares post-meal glucose averages across the last 4 weeks:
 * recent 14 days (`[today-13, today]`) vs. prior 14 days (`[today-27, today-14]`).
 */
export function summarizeFourWeekMealGlucoseTrends(
  readings: readonly MealGlucoseReading[],
  todayIso: string,
): MealGlucoseTrends {
  if (!DATE_RE.test(todayIso)) return { overall: null, slots: [] };
  return compareDateWindows(
    readings,
    addDays(todayIso, -13),
    todayIso,
    addDays(todayIso, -27),
    addDays(todayIso, -14),
  );
}

export function hasEnoughTrendData(trends: MealGlucoseTrends): boolean {
  return trends.overall !== null || trends.slots.length > 0;
}

export interface PostMealRangeSummary {
  count: number;
  averageMgDl: number;
  minMgDl: number;
  maxMgDl: number;
  count120: number;
  average120MgDl: number | null;
  spikes120: number;
}

/** Aggregated post-meal glucose stats across readings optionally bounded by [fromIso, toIso]. */
export function summarizePostMealRange(
  readings: readonly MealGlucoseReading[],
  fromIso?: string,
  toIso?: string,
): PostMealRangeSummary | null {
  const values: number[] = [];
  const at120: number[] = [];
  for (const r of readings) {
    if (!Number.isFinite(r.glucose)) continue;
    if (fromIso || toIso) {
      if (!r.date || !DATE_RE.test(r.date)) continue;
      if (fromIso && r.date < fromIso) continue;
      if (toIso && r.date > toIso) continue;
    }
    values.push(r.glucose);
    if (r.minutesAfterMeal === 120) at120.push(r.glucose);
  }
  if (values.length === 0) return null;
  return {
    count: values.length,
    averageMgDl: mean(values),
    minMgDl: Math.min(...values),
    maxMgDl: Math.max(...values),
    count120: at120.length,
    average120MgDl: at120.length > 0 ? mean(at120) : null,
    spikes120: at120.filter((v) => v > SPIKE_THRESHOLD_MG_DL).length,
  };
}

export interface MealSlotAverage {
  slot: MealSlot;
  averageMgDl: number;
  count: number;
}

/** Average post-meal glucose per meal slot (`breakfast`, `lunch`, `snack`, `dinner`). */
export function summarizePostMealBySlot(readings: readonly MealGlucoseReading[]): MealSlotAverage[] {
  const bySlot = new Map<MealSlot, number[]>();
  for (const r of readings) {
    if (!Number.isFinite(r.glucose) || !r.mealSlot || !SLOT_ORDER.includes(r.mealSlot)) continue;
    let bucket = bySlot.get(r.mealSlot);
    if (!bucket) {
      bucket = [];
      bySlot.set(r.mealSlot, bucket);
    }
    bucket.push(r.glucose);
  }
  const result: MealSlotAverage[] = [];
  for (const slot of SLOT_ORDER) {
    const values = bySlot.get(slot);
    if (values && values.length > 0) {
      result.push({ slot, averageMgDl: mean(values), count: values.length });
    }
  }
  return result;
}

export interface TopElevatingMeal {
  key: string;
  label: string;
  averageMgDl: number;
  count: number;
  /** Mean (post - same-day fasting) in mg/dL when at least one reading has a same-day fasting baseline. */
  avgDeltaMgDl: number | null;
  aboveThreshold: boolean;
}

/**
 * Top meals that raise glucose most, ranked by same-day pre/post delta (vs fasting)
 * when available, otherwise by highest post-meal average.
 */
export function topElevatingMeals(
  readings: readonly MealGlucoseReading[],
  fastingByDate?: ReadonlyMap<string, number>,
  limit = 5,
): TopElevatingMeal[] {
  const buckets = new Map<string, { label: string; all: number[]; at120: number[]; deltas: number[] }>();
  for (const r of readings) {
    if (!Number.isFinite(r.glucose)) continue;
    const key = normalizeMealLabel(r.mealLabel);
    if (!key) continue;
    let b = buckets.get(key);
    if (!b) {
      b = { label: (r.mealLabel ?? '').trim(), all: [], at120: [], deltas: [] };
      buckets.set(key, b);
    }
    b.all.push(r.glucose);
    if (r.minutesAfterMeal === 120) b.at120.push(r.glucose);
    const fasting = r.date ? fastingByDate?.get(r.date) : undefined;
    if (fasting != null && Number.isFinite(fasting)) {
      b.deltas.push(r.glucose - fasting);
    }
  }

  const meals: TopElevatingMeal[] = [];
  for (const [key, b] of buckets) {
    meals.push({
      key,
      label: b.label,
      averageMgDl: mean(b.all),
      count: b.all.length,
      avgDeltaMgDl: b.deltas.length > 0 ? mean(b.deltas) : null,
      aboveThreshold: b.at120.length > 0 && mean(b.at120) > SPIKE_THRESHOLD_MG_DL,
    });
  }

  return meals
    .sort((a, b) => {
      if (a.avgDeltaMgDl != null && b.avgDeltaMgDl != null) {
        return b.avgDeltaMgDl - a.avgDeltaMgDl || b.averageMgDl - a.averageMgDl || (a.key < b.key ? -1 : a.key > b.key ? 1 : 0);
      }
      return b.averageMgDl - a.averageMgDl || (a.key < b.key ? -1 : a.key > b.key ? 1 : 0);
    })
    .slice(0, limit);
}
