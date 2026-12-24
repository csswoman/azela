import { phaseLocator, MIN_DAYS_PER_PHASE, type PhaseKey } from '@/lib/cycle/patterns';
import { estimateCycle } from '@/lib/cycle/cycleEngine';
import { effectiveDate, isCountedAsIntake, type MealIntakeRecord } from '@/lib/nutrition/mealIntake';
import { readUserJson, writeUserJson } from '@/lib/privacy/userStorage';
import type { CareModuleId, CarePrefs } from '@/lib/carePrefs';
import type {
  CareProgressRange,
  MovementProgressSummary,
  SkincareProgressSummary,
} from '@/lib/summary/careProgress';
import type { DailyLog } from '@/types';

/** Minimum coincident logged days before showing a non-cycle overlap observation. */
export const MIN_COINCIDENT_DAYS = 5;
/** Minimum days in each group (e.g., active vs rest) before comparing averages. */
export const MIN_DAYS_PER_GROUP = 2;
/** Minimum days per phase before emitting a cycle-phase observation. */
export { MIN_DAYS_PER_PHASE };

export type PersonalInsightKind =
  | 'top_meal'
  | 'skincare_consistency'
  | 'movement_minutes'
  | 'energy_activity_overlap'
  | 'cycle_phase_energy';

/** Data behind an observation, for its drawing. */
export type InsightVisual =
  | { type: 'meal'; image: string | null }
  | { type: 'routines'; items: { time: 'morning' | 'evening'; share: number }[] }
  | { type: 'minutes'; now: number; before: number }
  | { type: 'energy'; active: number; other: number }
  | { type: 'phases'; items: { phase: PhaseKey; label: string; avg: number }[] };

export interface PersonalInsight {
  id: string;
  kind: PersonalInsightKind;
  module: CareModuleId | 'cycle';
  title: string;
  body: string;
  coverage: string;
  periodLabel: string;
  href: string;
  linkLabel: string;
  pinned: boolean;
  /** True when the observation references cycle phases (never emitted if predictions hidden). */
  usesCyclePhase: boolean;
  visual: InsightVisual;
}

export interface PersonalInsightPrefs {
  enabled: boolean;
  pinnedIds: string[];
  dismissedIds: string[];
}

export const DEFAULT_INSIGHT_PREFS: PersonalInsightPrefs = {
  enabled: true,
  pinnedIds: [],
  dismissedIds: [],
};

const INSIGHT_PREFS_KEY = 'personal_insight_prefs';
const SHORTCUT_STATS_KEY = 'frequent_shortcut_stats';

export interface CycleContextForInsights {
  periodStarts: string[];
  cycleLength?: number;
  allowPhaseInsights: boolean;
}

export interface PersonalInsightsInput {
  range: CareProgressRange;
  periodLabel: string;
  movement: MovementProgressSummary | null;
  skincare: SkincareProgressSummary | null;
  mealIntakes: MealIntakeRecord[];
  dailyLogs: DailyLog[];
  workoutDates: string[];
  cycleContext: CycleContextForInsights;
  carePrefs: CarePrefs;
  hideNumbers: boolean;
  hidePredictions: boolean;
  difficultDay?: boolean;
  insightPrefs: PersonalInsightPrefs;
  language: 'es' | 'en';
}

const PHASE_LABELS: Record<PhaseKey, { es: string; en: string }> = {
  menstrual: { es: 'fase menstrual', en: 'menstrual phase' },
  follicular: { es: 'fase folicular', en: 'follicular phase' },
  ovulation: { es: 'ovulación', en: 'ovulation' },
  luteal: { es: 'fase lútea', en: 'luteal phase' },
};

const PHASE_ORDER: PhaseKey[] = ['menstrual', 'follicular', 'ovulation', 'luteal'];

function isModuleVisible(carePrefs: CarePrefs, mod: CareModuleId): boolean {
  if (mod === 'nutrition') return carePrefs.nutritionEnabled;
  if (mod === 'movement') return carePrefs.movementEnabled;
  if (mod === 'skin') return carePrefs.skinEnabled;
  return carePrefs.habitsEnabled;
}

function normalizeMealLabel(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, ' ');
}

function mealDisplayTitle(row: MealIntakeRecord): string | null {
  const fromTitle = row.title?.trim();
  if (fromTitle) return fromTitle;
  const fromResult = row.result && typeof row.result === 'object'
    ? (row.result as { dishName?: unknown; title?: unknown })
    : null;
  if (fromResult) {
    if (typeof fromResult.dishName === 'string' && fromResult.dishName.trim()) {
      return fromResult.dishName.trim();
    }
    if (typeof fromResult.title === 'string' && fromResult.title.trim()) {
      return fromResult.title.trim();
    }
  }
  return null;
}

export function computeTopRepeatedMealInsight(
  mealIntakes: MealIntakeRecord[],
  range: CareProgressRange,
  periodLabel: string,
  hideNumbers: boolean,
  isEn: boolean,
): Omit<PersonalInsight, 'pinned'> | null {
  const counts = new Map<string, { display: string; count: number; dates: Set<string>; image: string | null }>();
  let totalCounted = 0;

  for (const row of mealIntakes) {
    if (!isCountedAsIntake(row)) continue;
    const d = effectiveDate(row);
    if (d < range.start || d > range.end) continue;
    const title = mealDisplayTitle(row);
    if (!title) continue;
    totalCounted += 1;
    const key = normalizeMealLabel(title);
    const existing = counts.get(key);
    if (existing) {
      existing.count += 1;
      existing.dates.add(d);
      existing.image ??= row.thumbnail;
    } else {
      counts.set(key, { display: title, count: 1, dates: new Set([d]), image: row.thumbnail });
    }
  }

  let best: { key: string; display: string; count: number; days: number; image: string | null } | null = null;
  for (const [key, item] of counts.entries()) {
    if (!best || item.count > best.count || (item.count === best.count && item.display.localeCompare(best.display) < 0)) {
      best = { key, display: item.display, count: item.count, days: item.dates.size, image: item.image };
    }
  }

  if (!best || best.count < 2) return null;

  return {
    id: `top_meal:${best.key}`,
    kind: 'top_meal',
    module: 'nutrition',
    title: isEn ? `Most repeated meal: ${best.display}` : `Comida más repetida: ${best.display}`,
    body: hideNumbers
      ? isEn
        ? 'This meal appeared more than once among your logged meals in this period.'
        : 'Esta comida apareció varias veces entre tus registros de este periodo.'
      : isEn
        ? `Logged ${best.count} times across ${best.days} ${best.days === 1 ? 'day' : 'days'} during this period.`
        : `Registrada ${best.count} veces en ${best.days} ${best.days === 1 ? 'día' : 'días'} durante este periodo.`,
    coverage: hideNumbers
      ? isEn ? 'Based on your logged meals' : 'Según tus comidas registradas'
      : isEn ? `${totalCounted} logged meals` : `${totalCounted} comidas registradas`,
    periodLabel,
    href: '/nutrition',
    linkLabel: isEn ? 'Open nutrition' : 'Ver alimentación',
    usesCyclePhase: false,
    visual: { type: 'meal', image: best.image },
  };
}

export function computeSkincareConsistencyInsight(
  skincare: SkincareProgressSummary | null,
  periodLabel: string,
  hideNumbers: boolean,
  isEn: boolean,
): Omit<PersonalInsight, 'pinned'> | null {
  if (!skincare || skincare.scheduled < 2) return null;
  const am = skincare.slots.find((s) => s.time === 'morning');
  const pm = skincare.slots.find((s) => s.time === 'evening');

  const slotPart = (label: string, slot: typeof am) => {
    if (!slot || slot.scheduled === 0) return null;
    if (hideNumbers) return `${label}: ${slot.qualitative}`;
    return `${label}: ${slot.completed}/${slot.scheduled}`;
  };

  const parts = [slotPart('AM', am), slotPart('PM', pm)].filter(Boolean) as string[];
  const body = parts.length > 0
    ? parts.join(' · ')
    : hideNumbers
      ? skincare.qualitative
      : isEn
        ? `${skincare.completed} of ${skincare.scheduled} routines completed`
        : `${skincare.completed} de ${skincare.scheduled} rutinas completas`;

  return {
    id: 'skincare_consistency',
    kind: 'skincare_consistency',
    module: 'skin',
    title: isEn ? 'AM/PM skincare consistency' : 'Constancia AM/PM de piel',
    body: skincare.partial > 0
      ? `${body}${hideNumbers ? '' : isEn ? ` · ${skincare.partial} partial` : ` · ${skincare.partial} parciales`}`
      : body,
    coverage: hideNumbers
      ? isEn ? 'Scheduled routines in period' : 'Rutinas previstas en el periodo'
      : isEn
        ? `${skincare.completed + skincare.partial + skincare.skipped}/${skincare.scheduled} logged`
        : `${skincare.completed + skincare.partial + skincare.skipped}/${skincare.scheduled} con registro`,
    periodLabel,
    href: '/skincare',
    linkLabel: isEn ? 'Open skincare' : 'Ver mi piel',
    usesCyclePhase: false,
    visual: {
      type: 'routines',
      items: skincare.slots.filter((x) => x.scheduled > 0).map((x) => ({ time: x.time, share: x.completed / x.scheduled })),
    },
  };
}

export function computeMovementMinutesInsight(
  movement: MovementProgressSummary | null,
  range: CareProgressRange,
  periodLabel: string,
  hideNumbers: boolean,
  isEn: boolean,
): Omit<PersonalInsight, 'pinned'> | null {
  if (!movement || (!movement.hasData && movement.prevMinutes === 0)) return null;
  if (movement.minutes === 0 && movement.prevMinutes === 0) return null;

  const diff = movement.minutes - movement.prevMinutes;
  const body = hideNumbers
    ? diff > 0
      ? isEn ? 'More movement recorded than in the previous comparable period.' : 'Registraste más tiempo en movimiento que en el periodo anterior equivalente.'
      : diff < 0
        ? isEn ? 'Less movement recorded than in the previous comparable period.' : 'Registraste menos tiempo en movimiento que en el periodo anterior equivalente.'
        : isEn ? 'Similar movement volume to the previous comparable period.' : 'Un tiempo en movimiento similar al periodo anterior equivalente.'
    : isEn
      ? `${movement.minutes} min logged vs ${movement.prevMinutes} min in the previous comparable period.`
      : `${movement.minutes} min registrados frente a ${movement.prevMinutes} min en el periodo anterior equivalente.`;

  return {
    id: 'movement_minutes',
    kind: 'movement_minutes',
    module: 'movement',
    title: isEn ? 'Movement time compared' : 'Minutos de movimiento comparados',
    body,
    coverage: hideNumbers
      ? isEn ? `${movement.activeDays} active days` : `${movement.activeDays} días activos`
      : isEn
        ? `${movement.sessions} sessions · ${movement.activeDays}/${range.elapsedDays} days`
        : `${movement.sessions} sesiones · ${movement.activeDays}/${range.elapsedDays} días`,
    periodLabel,
    href: '/routines',
    linkLabel: isEn ? 'Open movement' : 'Ver movimiento',
    usesCyclePhase: false,
    visual: { type: 'minutes', now: movement.minutes, before: movement.prevMinutes },
  };
}

export function computeEnergyActivityOverlap(
  dailyLogs: DailyLog[],
  workoutDates: string[],
  range: CareProgressRange,
  periodLabel: string,
  hideNumbers: boolean,
  isEn: boolean,
): Omit<PersonalInsight, 'pinned'> | null {
  const activeSet = new Set(workoutDates.filter((d) => d >= range.start && d <= range.end));
  const activeEnergies: number[] = [];
  const restEnergies: number[] = [];

  for (const row of dailyLogs) {
    const d = row.date.slice(0, 10);
    if (d < range.start || d > range.end) continue;
    const e = row.energy_level;
    if (typeof e !== 'number' || !Number.isFinite(e)) continue;
    if (activeSet.has(d)) activeEnergies.push(e);
    else restEnergies.push(e);
  }

  const total = activeEnergies.length + restEnergies.length;
  if (total < MIN_COINCIDENT_DAYS) return null;
  if (activeEnergies.length < MIN_DAYS_PER_GROUP || restEnergies.length < MIN_DAYS_PER_GROUP) return null;

  const avg = (arr: number[]) => arr.reduce((s, v) => s + v, 0) / arr.length;
  const activeAvg = avg(activeEnergies);
  const restAvg = avg(restEnergies);
  const diff = activeAvg - restAvg;

  let body: string;
  if (Math.abs(diff) < 0.3) {
    body = isEn
      ? 'Logged energy was similar on days with and without recorded activity.'
      : 'La energía registrada fue similar en los días con y sin actividad registrada.';
  } else if (diff > 0) {
    body = hideNumbers
      ? isEn
        ? 'Days with recorded activity coincided with slightly higher logged energy (observation only, not cause).'
        : 'Los días con actividad registrada coincidieron con una energía registrada algo mayor (solo observación, no implica causa).'
      : isEn
        ? `Average logged energy was ${activeAvg.toFixed(1)} on active days vs ${restAvg.toFixed(1)} on other logged days.`
        : `La energía media registrada fue ${activeAvg.toFixed(1)} en días con actividad frente a ${restAvg.toFixed(1)} en los demás días registrados.`;
  } else {
    body = hideNumbers
      ? isEn
        ? 'Days without recorded activity coincided with slightly higher logged energy (observation only, not cause).'
        : 'Los días sin actividad registrada coincidieron con una energía registrada algo mayor (solo observación, no implica causa).'
      : isEn
        ? `Average logged energy was ${activeAvg.toFixed(1)} on active days vs ${restAvg.toFixed(1)} on other logged days.`
        : `La energía media registrada fue ${activeAvg.toFixed(1)} en días con actividad frente a ${restAvg.toFixed(1)} en los demás días registrados.`;
  }

  return {
    id: 'energy_activity_overlap',
    kind: 'energy_activity_overlap',
    module: 'movement',
    title: isEn ? 'Energy and activity overlap' : 'Coincidencia entre energía y actividad',
    body,
    coverage: hideNumbers
      ? isEn ? 'Enough coincident days to compare' : 'Días coincidentes suficientes para comparar'
      : isEn
        ? `${total} coincident days (${activeEnergies.length} active, ${restEnergies.length} other)`
        : `${total} días coincidentes (${activeEnergies.length} con actividad, ${restEnergies.length} otros)`,
    periodLabel,
    href: '/trends',
    linkLabel: isEn ? 'Open trends' : 'Ver tendencias',
    usesCyclePhase: false,
    visual: { type: 'energy', active: activeAvg, other: restAvg },
  };
}

export function computeCyclePhaseEnergyInsight(
  dailyLogs: DailyLog[],
  cycleContext: CycleContextForInsights,
  range: CareProgressRange,
  periodLabel: string,
  hideNumbers: boolean,
  isEn: boolean,
): Omit<PersonalInsight, 'pinned'> | null {
  if (!cycleContext.allowPhaseInsights) return null;
  if (cycleContext.periodStarts.length === 0) return null;

  const est = estimateCycle(
    cycleContext.periodStarts.map((s) => ({ start_date: s, end_date: null })),
    cycleContext.cycleLength,
  );
  const locate = phaseLocator(cycleContext.periodStarts, est);

  const buckets: Record<PhaseKey, number[]> = {
    menstrual: [],
    follicular: [],
    ovulation: [],
    luteal: [],
  };

  for (const row of dailyLogs) {
    const d = row.date.slice(0, 10);
    if (d < range.start || d > range.end) continue;
    const e = row.energy_level;
    if (typeof e !== 'number' || !Number.isFinite(e)) continue;
    const { phase } = locate(d);
    if (!phase) continue;
    buckets[phase].push(e);
  }

  const eligible = (Object.keys(buckets) as PhaseKey[])
    .filter((p) => buckets[p].length >= MIN_DAYS_PER_PHASE)
    .map((p) => ({
      phase: p,
      count: buckets[p].length,
      avg: buckets[p].reduce((s, v) => s + v, 0) / buckets[p].length,
    }))
    .sort((a, b) => b.avg - a.avg);

  // Need at least 2 phases meeting MIN_DAYS_PER_PHASE so 2 isolated days never produce a pattern.
  if (eligible.length < 2) return null;

  const top = eligible[0];
  const low = eligible[eligible.length - 1];
  const topLabel = PHASE_LABELS[top.phase][isEn ? 'en' : 'es'];
  const lowLabel = PHASE_LABELS[low.phase][isEn ? 'en' : 'es'];
  const totalDays = eligible.reduce((s, item) => s + item.count, 0);

  return {
    id: 'cycle_phase_energy',
    kind: 'cycle_phase_energy',
    module: 'cycle',
    title: isEn ? 'Energy across observed phases' : 'Energía en fases observadas',
    body: hideNumbers
      ? isEn
        ? `Your logged energy coincided with a higher level during the ${topLabel} than during the ${lowLabel}.`
        : `Tu energía registrada coincidió con un nivel mayor en la ${topLabel} que en la ${lowLabel}.`
      : isEn
        ? `Observed average: ${top.avg.toFixed(1)} in ${topLabel} (${top.count}d) vs ${low.avg.toFixed(1)} in ${lowLabel} (${low.count}d).`
        : `Promedio observado: ${top.avg.toFixed(1)} en ${topLabel} (${top.count} d) frente a ${low.avg.toFixed(1)} en ${lowLabel} (${low.count} d).`,
    coverage: hideNumbers
      ? isEn ? 'Observation across phases with enough days' : 'Observación entre fases con días suficientes'
      : isEn
        ? `${totalDays} days across ${eligible.length} phases (min ${MIN_DAYS_PER_PHASE}/phase)`
        : `${totalDays} días en ${eligible.length} fases (mín. ${MIN_DAYS_PER_PHASE}/fase)`,
    periodLabel,
    href: '/trends',
    linkLabel: isEn ? 'Open trends' : 'Ver tendencias',
    usesCyclePhase: true,
    visual: {
      type: 'phases',
      items: PHASE_ORDER.flatMap((phase) => {
        const found = eligible.find((x) => x.phase === phase);
        return found ? [{ phase, label: PHASE_LABELS[phase][isEn ? 'en' : 'es'], avg: found.avg }] : [];
      }),
    },
  };
}

export function buildPersonalInsights(input: PersonalInsightsInput): PersonalInsight[] {
  const {
    range,
    periodLabel,
    movement,
    skincare,
    mealIntakes,
    dailyLogs,
    workoutDates,
    cycleContext,
    carePrefs,
    hideNumbers,
    hidePredictions,
    difficultDay = false,
    insightPrefs,
    language,
  } = input;

  if (!insightPrefs.enabled) return [];

  const isEn = language === 'en';
  const candidates: Array<Omit<PersonalInsight, 'pinned'>> = [];

  if (isModuleVisible(carePrefs, 'nutrition')) {
    const meal = computeTopRepeatedMealInsight(mealIntakes, range, periodLabel, hideNumbers, isEn);
    if (meal) candidates.push(meal);
  }

  if (isModuleVisible(carePrefs, 'skin')) {
    const skin = computeSkincareConsistencyInsight(skincare, periodLabel, hideNumbers, isEn);
    if (skin) candidates.push(skin);
  }

  if (isModuleVisible(carePrefs, 'movement')) {
    const mov = computeMovementMinutesInsight(movement, range, periodLabel, hideNumbers, isEn);
    if (mov) candidates.push(mov);
    if (!difficultDay) {
      const overlap = computeEnergyActivityOverlap(dailyLogs, workoutDates, range, periodLabel, hideNumbers, isEn);
      if (overlap) candidates.push(overlap);
    }
  }

  const allowCycle = !hidePredictions && carePrefs.cycleSuggestions && cycleContext.allowPhaseInsights && !difficultDay;
  if (allowCycle) {
    const cycleObs = computeCyclePhaseEnergyInsight(
      dailyLogs,
      { ...cycleContext, allowPhaseInsights: true },
      range,
      periodLabel,
      hideNumbers,
      isEn,
    );
    if (cycleObs) candidates.push(cycleObs);
  }

  const dismissed = new Set(insightPrefs.dismissedIds);
  const pinned = new Set(insightPrefs.pinnedIds);

  const visible = candidates
    .filter((item) => !dismissed.has(item.id))
    .map((item) => ({ ...item, pinned: pinned.has(item.id) }));

  // Preserve stable order, only lifting explicitly pinned items to the front.
  visible.sort((a, b) => Number(b.pinned) - Number(a.pinned));
  return visible;
}

/* -------------------------------------------------- Per-account preferences */

export function readInsightPrefs(userId: string | null | undefined): PersonalInsightPrefs {
  if (!userId) return { ...DEFAULT_INSIGHT_PREFS };
  const raw = readUserJson(userId, INSIGHT_PREFS_KEY) as Partial<PersonalInsightPrefs> | null;
  if (!raw || typeof raw !== 'object') return { ...DEFAULT_INSIGHT_PREFS };
  return {
    enabled: typeof raw.enabled === 'boolean' ? raw.enabled : true,
    pinnedIds: Array.isArray(raw.pinnedIds) ? raw.pinnedIds.filter((x): x is string => typeof x === 'string') : [],
    dismissedIds: Array.isArray(raw.dismissedIds) ? raw.dismissedIds.filter((x): x is string => typeof x === 'string') : [],
  };
}

export function saveInsightPrefs(userId: string | null | undefined, prefs: PersonalInsightPrefs): void {
  if (!userId) return;
  writeUserJson(userId, INSIGHT_PREFS_KEY, prefs);
}

export function togglePinInsight(prefs: PersonalInsightPrefs, id: string): PersonalInsightPrefs {
  const exists = prefs.pinnedIds.includes(id);
  return {
    ...prefs,
    pinnedIds: exists ? prefs.pinnedIds.filter((x) => x !== id) : [id, ...prefs.pinnedIds],
  };
}

export function dismissInsight(prefs: PersonalInsightPrefs, id: string): PersonalInsightPrefs {
  return {
    ...prefs,
    pinnedIds: prefs.pinnedIds.filter((x) => x !== id),
    dismissedIds: prefs.dismissedIds.includes(id) ? prefs.dismissedIds : [...prefs.dismissedIds, id],
  };
}

export function restoreDismissedInsights(prefs: PersonalInsightPrefs): PersonalInsightPrefs {
  return { ...prefs, dismissedIds: [] };
}

/* ------------------------------------------------------- Frequent shortcuts */

export interface ShortcutItem {
  id: string;
  module: CareModuleId;
  href: string;
  pinned?: boolean;
}

export function readShortcutUsage(userId: string | null | undefined): Record<string, number> {
  if (!userId) return {};
  const raw = readUserJson(userId, SHORTCUT_STATS_KEY) as Record<string, unknown> | null;
  if (!raw || typeof raw !== 'object') return {};
  const out: Record<string, number> = {};
  for (const [k, v] of Object.entries(raw)) {
    if (typeof v === 'number' && Number.isFinite(v) && v > 0) out[k] = v;
  }
  return out;
}

export function recordShortcutUse(userId: string | null | undefined, shortcutId: string): void {
  if (!userId) return;
  const current = readShortcutUsage(userId);
  current[shortcutId] = (current[shortcutId] ?? 0) + 1;
  writeUserJson(userId, SHORTCUT_STATS_KEY, current);
}

/**
 * Returns visible shortcuts without surprisingly reordering the user's chosen order.
 * Only pinned shortcuts are promoted; optional `suggestFrequent` returns the top
 * used non-pinned shortcut separately so the base list remains stable.
 */
export function resolveOrderedShortcuts<T extends ShortcutItem>(
  items: T[],
  carePrefs: CarePrefs,
  usage: Record<string, number>,
): { ordered: T[]; suggestedFrequent: T | null } {
  const visible = items.filter((item) => isModuleVisible(carePrefs, item.module));
  const pinned = visible.filter((item) => item.pinned);
  const rest = visible.filter((item) => !item.pinned);
  const ordered = [...pinned, ...rest];

  let suggestedFrequent: T | null = null;
  let bestCount = 2; // require at least 3 uses before suggesting a shortcut
  for (const item of rest) {
    const count = usage[item.id] ?? 0;
    if (count > bestCount) {
      bestCount = count;
      suggestedFrequent = item;
    }
  }
  return { ordered, suggestedFrequent };
}
