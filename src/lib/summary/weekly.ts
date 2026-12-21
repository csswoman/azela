import { addDays } from '@/lib/planner/week';
import { SPIKE_THRESHOLD_MG_DL } from '@/lib/pmos/mealGlucose';

export type SummaryPeriodMode = 'week' | 'month';
export type SummaryTrend = 'improved' | 'attention' | 'neutral' | 'insufficient';
export type ObservationCategory = 'improved' | 'attention';

export interface SummaryLog {
  date: string; // YYYY-MM-DD
  energy: number | null;
  sleepHours: number | null;
  symptoms: string[];
  /** Catalog symptom keys (e.g. 'bloating', 'fatigue') populated by useWeeklySummary. */
  symptomKeys?: string[];
  /** Quick check-in cravings ('sweet' | 'salty' | 'carbs'). */
  cravings?: string[];
  hasCravings?: boolean;
  healthSleepOnly?: boolean;
  /** Symptom names with severity ≥ 2 on this day (populated by useWeeklySummary). */
  elevatedSymptoms?: string[];
}

export interface Adherence {
  mealsDone: number;
  mealsPlanned: number;
  workoutsDone: number;
  workoutsPlanned: number;
}

export interface PostMealSummaryReading {
  date: string; // YYYY-MM-DD
  glucose: number;
  minutesAfterMeal?: number | null;
}

export interface MedicationSummaryWindow {
  taken: number;
  total: number;
  previousTaken: number;
  previousTotal: number;
}

export interface SummaryComparisonRow {
  id: string;
  label: string;
  kind: 'energy' | 'sleep' | 'symptom' | 'medications' | 'glucose';
  symptomKey?: string;
  previousNumeric: number | null;
  currentNumeric: number | null;
  previousCount: number;
  currentCount: number;
  previousTotal?: number;
  currentTotal?: number;
  /** Formatted numeric display (e.g. "6,8/10", "7 h 05 min", "2 de 6"). */
  previousDisplay: string;
  currentDisplay: string;
  /** Qualitative display for no-numbers mode. */
  previousText: string;
  currentText: string;
  trend: SummaryTrend;
}

export interface SummaryObservation {
  id: string;
  category: ObservationCategory;
  kind: 'energy' | 'sleep' | 'symptom' | 'medications' | 'glucose' | 'cravings' | 'movement' | 'adherence';
  title: string;
  detail: string;
  /** Non-numeric wording when hideNumbers is active. */
  detailNoNumbers: string;
  symptomKey?: string;
  startDate: string;
  endDate: string;
  daysPresent?: number;
  daysEvaluated?: number;
  recordsHref: string;
}

export interface SuggestedGoal {
  id: string;
  label: string;
  symptomKey?: string;
}

export interface WeeklySummary {
  /** Days with a log in the current window. */
  loggedDays: number;
  prevLoggedDays: number;
  startDate: string;
  endDate: string;
  prevStartDate: string;
  prevEndDate: string;
  periodDays: number;
  avgEnergy: number | null;
  avgSleep: number | null;
  energyCount: number;
  previousEnergyCount: number;
  sleepCount: number;
  avgPostMealGlucose: number | null;
  postMealGlucoseCount: number;
  insights: string[];
  comparisonRows: SummaryComparisonRow[];
  observations: SummaryObservation[];
  suggestedGoals: SuggestedGoal[];
}

const avg = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);
const r1 = (n: number) => Math.round(n * 10) / 10;
const nums = (xs: (number | null)[]) => xs.filter((x): x is number => x != null);

const PHASE_ES: Record<string, string> = { Menstrual: 'menstrual', Follicular: 'folicular', Ovulation: 'ovulatoria', Luteal: 'lútea' };
const PHASE_EN: Record<string, string> = { Menstrual: 'menstrual', Follicular: 'follicular', Ovulation: 'ovulation', Luteal: 'luteal' };

/** Minimum gap (energy points out of 10) before a difference is worth mentioning. */
const MIN_ENERGY_GAP = 1;
const MIN_SLEEP_GAP_HOURS = 0.5;
const SHORT_SLEEP_HOURS = 6.5;

export function formatHoursMinutes(hours: number): string {
  const totalMinutes = Math.max(0, Math.round(hours * 60));
  const h = Math.floor(totalMinutes / 60);
  const m = totalMinutes % 60;
  return `${h} h ${String(m).padStart(2, '0')} min`;
}

function formatDecimal(n: number, lang: 'en' | 'es'): string {
  return new Intl.NumberFormat(lang === 'es' ? 'es' : 'en', {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  }).format(n);
}

function energyQualitative(v: number | null, es: boolean): string {
  if (v == null) return es ? 'Sin datos' : 'No data';
  if (v >= 7) return es ? 'Alta' : 'High';
  if (v >= 4) return es ? 'Media' : 'Moderate';
  return es ? 'Baja' : 'Low';
}

function sleepQualitative(v: number | null, es: boolean): string {
  if (v == null) return es ? 'Sin datos' : 'No data';
  if (v >= 7.5) return es ? 'Alto' : 'High';
  if (v >= 6) return es ? 'Medio' : 'Moderate';
  return es ? 'Bajo' : 'Low';
}

function symptomQualitative(days: number, evaluated: number, es: boolean): string {
  if (evaluated === 0) return es ? 'Sin datos' : 'No data';
  if (days === 0) return es ? 'Ningún día' : 'No days';
  const ratio = days / evaluated;
  if (ratio >= 0.7) return es ? 'Casi todos' : 'Most days';
  if (ratio >= 0.35) return es ? 'Varios días' : 'Several days';
  return es ? 'Pocos días' : 'Few days';
}

function medsQualitative(taken: number, total: number, es: boolean): string {
  if (total === 0) return es ? 'Sin tomas' : 'No doses';
  if (taken >= total) return es ? 'Todas' : 'All';
  const ratio = taken / total;
  if (ratio >= 0.7) return es ? 'Mayoría' : 'Most';
  if (taken > 0) return es ? 'Algunas' : 'Some';
  return es ? 'Pendientes' : 'Missed';
}

function capFirst(text: string): string {
  return text ? text.charAt(0).toUpperCase() + text.slice(1) : text;
}

/**
 * Compares the last `periodDays` (default 7) ending at `endDate` against the `periodDays` before,
 * computed from the user's own logs. Wording says "coincided", not "caused".
 */
export function buildWeeklySummary(params: {
  logs: SummaryLog[];
  endDate: string;
  phaseOf: (date: string) => string;
  adherence?: Adherence;
  /** Medication doses taken/expected in current and previous windows. */
  medicationSummary?: MedicationSummaryWindow;
  /** Dates with any movement (logged workouts or completed planned ones). */
  moveDates?: string[];
  /** False with irregular cycles, hormonal contraception or low confidence: no phase patterns then. */
  phaseReliable?: boolean;
  postMealGlucose?: PostMealSummaryReading[];
  /** Window length in days: 7 (default, week) or 30 (month). */
  periodDays?: number;
  language: 'en' | 'es';
}): WeeklySummary {
  const {
    logs,
    endDate,
    phaseOf,
    adherence,
    medicationSummary,
    moveDates,
    phaseReliable = true,
    postMealGlucose = [],
    periodDays = 7,
    language,
  } = params;
  const es = language === 'es';
  const isMonth = periodDays >= 28;
  const phaseName = (p: string) => (es ? PHASE_ES : PHASE_EN)[p] ?? p;
  const periodWord = es ? (isMonth ? 'mes' : 'semana') : (isMonth ? 'month' : 'week');
  const prevPeriodLabel = es
    ? (isMonth ? 'el mes anterior' : 'la semana anterior')
    : (isMonth ? 'last month' : 'last week');
  const thisPeriodLabel = es
    ? (isMonth ? 'este mes' : 'esta semana')
    : (isMonth ? 'this month' : 'this week');
  const noData = es ? 'Sin datos' : 'No data';

  const weekStart = addDays(endDate, -(periodDays - 1));
  const prevEnd = addDays(weekStart, -1);
  const prevStart = addDays(prevEnd, -(periodDays - 1));
  const thisWeek = logs.filter((l) => l.date >= weekStart && l.date <= endDate);
  const recordedThisWeek = thisWeek.filter((l) => !l.healthSleepOnly);
  const prevWeek = logs.filter((l) => l.date >= prevStart && l.date <= prevEnd);
  const recordedPrevWeek = prevWeek.filter((l) => !l.healthSleepOnly);

  const insights: string[] = [];
  const comparisonRows: SummaryComparisonRow[] = [];
  const observations: SummaryObservation[] = [];

  // 1. Energy vs previous period
  const currentEnergy = nums(thisWeek.map((l) => l.energy));
  const previousEnergy = nums(prevWeek.map((l) => l.energy));
  const e1 = avg(currentEnergy);
  const e0 = avg(previousEnergy);
  const energyTrend: SummaryTrend =
    e1 != null && e0 != null && currentEnergy.length >= 2 && previousEnergy.length >= 2
      ? e1 - e0 >= MIN_ENERGY_GAP
        ? 'improved'
        : e0 - e1 >= MIN_ENERGY_GAP
          ? 'attention'
          : 'neutral'
      : 'insufficient';

  if (e1 != null || e0 != null) {
    comparisonRows.push({
      id: 'energy',
      label: es ? 'Energía promedio' : 'Average energy',
      kind: 'energy',
      previousNumeric: e0 != null ? r1(e0) : null,
      currentNumeric: e1 != null ? r1(e1) : null,
      previousCount: previousEnergy.length,
      currentCount: currentEnergy.length,
      previousDisplay: e0 != null ? `${formatDecimal(r1(e0), language)}/10` : noData,
      currentDisplay: e1 != null ? `${formatDecimal(r1(e1), language)}/10` : noData,
      previousText: energyQualitative(e0, es),
      currentText: energyQualitative(e1, es),
      trend: energyTrend,
    });
  }

  if (e1 != null && e0 != null && currentEnergy.length >= 2 && previousEnergy.length >= 2 && Math.abs(e1 - e0) >= MIN_ENERGY_GAP) {
    const up = e1 > e0;
    const text = es
      ? `Tu energía promedio ${up ? 'subió' : 'bajó'} de ${r1(e0)} (${previousEnergy.length} registros) a ${r1(e1)} sobre 10 (${currentEnergy.length} registros) respecto a ${prevPeriodLabel}.`
      : `Your average energy ${up ? 'rose' : 'dropped'} from ${r1(e0)} (${previousEnergy.length} entries) to ${r1(e1)} out of 10 (${currentEnergy.length} entries) compared with ${prevPeriodLabel}.`;
    insights.push(text);
    observations.push({
      id: 'energy-change',
      category: up ? 'improved' : 'attention',
      kind: 'energy',
      title: es ? (up ? 'Energía en aumento' : 'Energía más baja') : (up ? 'Higher energy' : 'Lower energy'),
      detail: text,
      detailNoNumbers: es
        ? `Tu energía promedio ${up ? 'fue más alta' : 'fue más baja'} que en ${prevPeriodLabel}.`
        : `Your average energy was ${up ? 'higher' : 'lower'} than ${prevPeriodLabel}.`,
      startDate: weekStart,
      endDate,
      recordsHref: '/log',
    });
  }

  // 1b. Sleep comparison row & observation
  const sleep = nums(thisWeek.map((l) => l.sleepHours));
  const prevSleep = nums(prevWeek.map((l) => l.sleepHours));
  const sleepAvg = avg(sleep);
  const prevSleepAvg = avg(prevSleep);
  const sleepTrend: SummaryTrend =
    sleepAvg != null && prevSleepAvg != null && sleep.length >= 2 && prevSleep.length >= 2
      ? sleepAvg - prevSleepAvg >= MIN_SLEEP_GAP_HOURS
        ? 'improved'
        : prevSleepAvg - sleepAvg >= MIN_SLEEP_GAP_HOURS
          ? 'attention'
          : 'neutral'
      : 'insufficient';

  if (sleepAvg != null || prevSleepAvg != null) {
    comparisonRows.push({
      id: 'sleep',
      label: es ? 'Sueño promedio' : 'Average sleep',
      kind: 'sleep',
      previousNumeric: prevSleepAvg != null ? r1(prevSleepAvg) : null,
      currentNumeric: sleepAvg != null ? r1(sleepAvg) : null,
      previousCount: prevSleep.length,
      currentCount: sleep.length,
      previousDisplay: prevSleepAvg != null ? formatHoursMinutes(prevSleepAvg) : noData,
      currentDisplay: sleepAvg != null ? formatHoursMinutes(sleepAvg) : noData,
      previousText: sleepQualitative(prevSleepAvg, es),
      currentText: sleepQualitative(sleepAvg, es),
      trend: sleepTrend,
    });
  }

  if (sleepTrend === 'improved' || sleepTrend === 'attention') {
    const up = sleepTrend === 'improved';
    observations.push({
      id: 'sleep-change',
      category: up ? 'improved' : 'attention',
      kind: 'sleep',
      title: es ? (up ? 'Mejor promedio de sueño' : 'Menos horas de sueño') : (up ? 'More average sleep' : 'Less average sleep'),
      detail: es
        ? `Tu sueño promedio ${up ? 'subió' : 'bajó'} de ${formatHoursMinutes(prevSleepAvg!)} a ${formatHoursMinutes(sleepAvg!)} respecto a ${prevPeriodLabel}.`
        : `Your average sleep ${up ? 'rose' : 'dropped'} from ${formatHoursMinutes(prevSleepAvg!)} to ${formatHoursMinutes(sleepAvg!)} compared with ${prevPeriodLabel}.`,
      detailNoNumbers: es
        ? `Tu descanso promedio ${up ? 'fue mayor' : 'fue menor'} que en ${prevPeriodLabel}.`
        : `Your average rest was ${up ? 'higher' : 'lower'} than ${prevPeriodLabel}.`,
      startDate: weekStart,
      endDate,
      recordsHref: '/log',
    });
  }

  // 2. Energy by cycle phase (only when the period spans phases and the phase is trustworthy)
  const byPhase = new Map<string, number[]>();
  for (const l of thisWeek) {
    if (l.energy == null) continue;
    const p = phaseOf(l.date);
    byPhase.set(p, [...(byPhase.get(p) ?? []), l.energy]);
  }
  if (phaseReliable && byPhase.size >= 2) {
    const rows = Array.from(byPhase.entries()).map(([p, v]) => ({ p, a: avg(v)!, n: v.length }));
    const low = rows.reduce((m, r) => (r.a < m.a ? r : m));
    const rest = avg(rows.filter((r) => r !== low).flatMap((r) => byPhase.get(r.p)!))!;
    const restCount = rows.reduce((sum, row) => sum + (row === low ? 0 : row.n), 0);
    if (low.n >= 2 && restCount >= 2 && rest - low.a >= MIN_ENERGY_GAP) {
      const text = es
        ? `Tu energía fue más baja en la fase ${phaseName(low.p)} (${r1(low.a)}, ${low.n} registros) que en el resto de la ${periodWord} (${r1(rest)}, ${restCount} registros).`
        : `Your energy was lowest in the ${phaseName(low.p)} phase (${r1(low.a)}, ${low.n} entries) versus the rest of the ${periodWord} (${r1(rest)}, ${restCount} entries).`;
      insights.push(text);
      observations.push({
        id: `energy-phase-${low.p}`,
        category: 'attention',
        kind: 'energy',
        title: es ? `Energía más baja en fase ${phaseName(low.p)}` : `Lower energy in ${phaseName(low.p)} phase`,
        detail: text,
        detailNoNumbers: es
          ? `Tu energía se sintió más baja en la fase ${phaseName(low.p)} que en el resto del periodo.`
          : `Your energy felt lower during the ${phaseName(low.p)} phase than the rest of the period.`,
        startDate: weekStart,
        endDate,
        recordsHref: '/trends',
      });
    }
  }

  // 3. Sleep vs energy (same day)
  const paired = thisWeek.filter((l) => l.energy != null && l.sleepHours != null);
  const short = paired.filter((l) => l.sleepHours! < SHORT_SLEEP_HOURS);
  const enough = paired.filter((l) => l.sleepHours! >= SHORT_SLEEP_HOURS);
  if (short.length >= 2 && enough.length >= 2) {
    const es1 = avg(short.map((l) => l.energy!))!;
    const es2 = avg(enough.map((l) => l.energy!))!;
    if (es2 - es1 >= MIN_ENERGY_GAP) {
      const text = es
        ? `Los días que dormiste menos de ${SHORT_SLEEP_HOURS} h tu energía fue ${r1(es1)} (${short.length} días), frente a ${r1(es2)} cuando dormiste más (${enough.length} días). Coincidió con dormir menos.`
        : `On days you slept under ${SHORT_SLEEP_HOURS} h your energy was ${r1(es1)} (${short.length} days), versus ${r1(es2)} on longer nights (${enough.length} days). It coincided with sleeping less.`;
      insights.push(text);
      observations.push({
        id: 'sleep-energy-link',
        category: 'attention',
        kind: 'sleep',
        title: es ? 'Sueño corto y menos energía' : 'Short sleep and lower energy',
        detail: text,
        detailNoNumbers: es
          ? 'Los días con menos descanso coincidieron con energía más baja.'
          : 'Days with less rest coincided with lower energy.',
        startDate: weekStart,
        endDate,
        recordsHref: '/log',
      });
    }
  }

  // 4. Symptoms (comparison table + repeated / improved / attention observations)
  const symptomLabels = new Map<string, string>();
  const symptomKeyByNorm = new Map<string, string>();
  const countSymptoms = (list: SummaryLog[]) => {
    const map = new Map<string, number>();
    for (const l of list) {
      const seen = new Set<string>();
      l.symptoms.forEach((raw, idx) => {
        const norm = raw.trim().toLowerCase();
        if (!norm || seen.has(norm)) return;
        seen.add(norm);
        if (!symptomLabels.has(norm)) symptomLabels.set(norm, raw.trim());
        if (l.symptomKeys?.[idx] && !symptomKeyByNorm.has(norm)) {
          symptomKeyByNorm.set(norm, l.symptomKeys[idx]);
        }
        map.set(norm, (map.get(norm) ?? 0) + 1);
      });
    }
    return map;
  };
  const curCounts = countSymptoms(recordedThisWeek);
  const prevCounts = countSymptoms(recordedPrevWeek);
  const curEval = recordedThisWeek.length;
  const prevEval = recordedPrevWeek.length;

  const allSymptomNorms = Array.from(new Set([...curCounts.keys(), ...prevCounts.keys()]));
  const rankedSymptoms = allSymptomNorms
    .map((norm) => ({
      norm,
      label: symptomLabels.get(norm) ?? norm,
      key: symptomKeyByNorm.get(norm),
      cur: curCounts.get(norm) ?? 0,
      prev: prevCounts.get(norm) ?? 0,
    }))
    .sort((a, b) => (b.cur + b.prev) - (a.cur + a.prev) || b.cur - a.cur);

  // Add top 3 symptoms to comparison table when there are logged days.
  const coverageChanged = Math.abs(curEval - prevEval) >= 2;
  const coverageNote = coverageChanged
    ? (es
      ? ` La cobertura cambió entre ambos periodos (${curEval} vs ${prevEval} días evaluados), así que interpreta la diferencia con cautela.`
      : ` Coverage changed between the two periods (${curEval} vs ${prevEval} evaluated days), so interpret the difference cautiously.`)
    : '';
  for (const s of rankedSymptoms.slice(0, 3)) {
    const curRatio = curEval > 0 ? s.cur / curEval : null;
    const prevRatio = prevEval > 0 ? s.prev / prevEval : null;
    let trend: SummaryTrend = 'insufficient';
    if (curEval >= 2 && prevEval >= 2 && curRatio != null && prevRatio != null) {
      if (prevRatio - curRatio >= 0.15 || (!coverageChanged && s.prev - s.cur >= 2)) trend = 'improved';
      else if (curRatio - prevRatio >= 0.15 || (!coverageChanged && s.cur - s.prev >= 2)) trend = 'attention';
      else trend = 'neutral';
    }
    const labelText = es ? `Días con ${s.label.toLowerCase()}` : `Days with ${s.label.toLowerCase()}`;
    comparisonRows.push({
      id: `symptom-${s.norm}`,
      label: labelText,
      kind: 'symptom',
      symptomKey: s.key,
      previousNumeric: prevEval > 0 ? s.prev : null,
      currentNumeric: curEval > 0 ? s.cur : null,
      previousCount: s.prev,
      currentCount: s.cur,
      previousTotal: prevEval,
      currentTotal: curEval,
      previousDisplay: prevEval > 0 ? (es ? `${s.prev} de ${prevEval}` : `${s.prev} of ${prevEval}`) : noData,
      currentDisplay: curEval > 0 ? (es ? `${s.cur} de ${curEval}` : `${s.cur} of ${curEval}`) : noData,
      previousText: symptomQualitative(s.prev, prevEval, es),
      currentText: symptomQualitative(s.cur, curEval, es),
      trend,
    });

    if (trend === 'improved') {
      observations.push({
        id: `symptom-improved-${s.norm}`,
        category: 'improved',
        kind: 'symptom',
        title: es ? `Menos días con ${s.label.toLowerCase()}` : `Fewer days with ${s.label.toLowerCase()}`,
        detail: (es
          ? `${capFirst(s.label)} apareció en ${s.cur} de ${curEval} días con registro, frente a ${s.prev} de ${prevEval} en ${prevPeriodLabel}.`
          : `${capFirst(s.label)} appeared on ${s.cur} of ${curEval} logged days, versus ${s.prev} of ${prevEval} ${prevPeriodLabel}.`) + coverageNote,
        detailNoNumbers: es
          ? `${capFirst(s.label)} apareció menos días que en ${prevPeriodLabel}.`
          : `${capFirst(s.label)} appeared on fewer days than ${prevPeriodLabel}.`,
        symptomKey: s.key,
        startDate: weekStart,
        endDate,
        daysPresent: s.cur,
        daysEvaluated: curEval,
        recordsHref: '/trends',
      });
    } else if (trend === 'attention') {
      observations.push({
        id: `symptom-attention-${s.norm}`,
        category: 'attention',
        kind: 'symptom',
        title: es ? `Más días con ${s.label.toLowerCase()}` : `More days with ${s.label.toLowerCase()}`,
        detail: (es
          ? `${capFirst(s.label)} apareció en ${s.cur} de ${curEval} días con registro, frente a ${s.prev} de ${prevEval} en ${prevPeriodLabel}.`
          : `${capFirst(s.label)} appeared on ${s.cur} of ${curEval} logged days, versus ${s.prev} of ${prevEval} ${prevPeriodLabel}.`) + coverageNote,
        detailNoNumbers: es
          ? `${capFirst(s.label)} apareció más días que en ${prevPeriodLabel}.`
          : `${capFirst(s.label)} appeared on more days than ${prevPeriodLabel}.`,
        symptomKey: s.key,
        startDate: weekStart,
        endDate,
        daysPresent: s.cur,
        daysEvaluated: curEval,
        recordsHref: '/trends',
      });
    }
  }

  // Repeated symptoms insight (preserve exact legacy format for existing tests)
  const counts = new Map<string, number>();
  for (const l of thisWeek) for (const s of new Set(l.symptoms.map((x) => x.trim().toLowerCase()).filter(Boolean))) counts.set(s, (counts.get(s) ?? 0) + 1);
  const repeated = Array.from(counts.entries()).filter(([, n]) => n >= 2).sort((a, b) => b[1] - a[1]).slice(0, 3);
  if (repeated.length) {
    const list = repeated.map(([s, n]) => `${s} (${n} ${es ? 'días' : 'days'})`).join(', ');
    insights.push(es ? `Síntomas en ${recordedThisWeek.length} días con registro: ${list}.` : `Symptoms across ${recordedThisWeek.length} logged days: ${list}.`);
    // Also surface repeated symptoms that don't already have an attention observation.
    for (const [norm, n] of repeated) {
      if (observations.some((o) => o.id === `symptom-attention-${norm}` || o.id === `symptom-improved-${norm}`)) continue;
      const key = symptomKeyByNorm.get(norm);
      const label = symptomLabels.get(norm) ?? norm;
      observations.push({
        id: `symptom-repeat-${norm}`,
        category: 'attention',
        kind: 'symptom',
        title: es ? `${capFirst(label)} recurrente` : `Recurring ${label.toLowerCase()}`,
        detail: es
          ? `Registrado en ${n} de ${recordedThisWeek.length} días ${thisPeriodLabel}.`
          : `Logged on ${n} of ${recordedThisWeek.length} days ${thisPeriodLabel}.`,
        detailNoNumbers: es
          ? `Apareció en varios días durante ${thisPeriodLabel}.`
          : `Appeared on several days ${thisPeriodLabel}.`,
        symptomKey: key,
        startDate: weekStart,
        endDate,
        daysPresent: n,
        daysEvaluated: recordedThisWeek.length,
        recordsHref: '/trends',
      });
    }
  }

  // 4b. Elevated symptoms (severity >= 2) on >= 2 days this period
  const elevatedCounts = new Map<string, number>();
  for (const l of thisWeek) {
    for (const name of new Set(l.elevatedSymptoms ?? [])) {
      elevatedCounts.set(name, (elevatedCounts.get(name) ?? 0) + 1);
    }
  }
  const elevated = Array.from(elevatedCounts.entries()).filter(([, n]) => n >= 2).sort((a, b) => b[1] - a[1]);
  if (elevated.length) {
    const list = elevated.map(([s]) => s).join(', ');
    const text = es
      ? `Síntomas con intensidad moderada o alta ${thisPeriodLabel}: ${list}.`
      : `Symptoms at moderate or high intensity ${thisPeriodLabel}: ${list}.`;
    insights.push(text);
    observations.push({
      id: 'symptoms-elevated',
      category: 'attention',
      kind: 'symptom',
      title: es ? 'Síntomas con intensidad moderada o alta' : 'Moderate or high intensity symptoms',
      detail: text,
      detailNoNumbers: text,
      startDate: weekStart,
      endDate,
      recordsHref: '/log',
    });
  }

  // 4c. Medication doses ("Tomas registradas")
  if (medicationSummary && (medicationSummary.total > 0 || medicationSummary.previousTotal > 0)) {
    const { taken, total, previousTaken, previousTotal } = medicationSummary;
    const curRatio = total > 0 ? taken / total : null;
    const prevRatio = previousTotal > 0 ? previousTaken / previousTotal : null;
    let trend: SummaryTrend = 'insufficient';
    if (curRatio != null && prevRatio != null) {
      if (curRatio - prevRatio >= 0.12) trend = 'improved';
      else if (prevRatio - curRatio >= 0.12) trend = 'attention';
      else trend = 'neutral';
    } else if (curRatio != null) {
      trend = curRatio >= 0.9 ? 'improved' : curRatio < 0.7 ? 'attention' : 'neutral';
    }
    comparisonRows.push({
      id: 'medications',
      label: es ? 'Tomas registradas' : 'Recorded doses',
      kind: 'medications',
      previousNumeric: previousTotal > 0 ? previousTaken : null,
      currentNumeric: total > 0 ? taken : null,
      previousCount: previousTaken,
      currentCount: taken,
      previousTotal,
      currentTotal: total,
      previousDisplay: previousTotal > 0 ? (es ? `${previousTaken} de ${previousTotal}` : `${previousTaken} of ${previousTotal}`) : noData,
      currentDisplay: total > 0 ? (es ? `${taken} de ${total}` : `${taken} of ${total}`) : noData,
      previousText: medsQualitative(previousTaken, previousTotal, es),
      currentText: medsQualitative(taken, total, es),
      trend,
    });
    if (trend === 'improved' && total > 0) {
      observations.push({
        id: 'meds-improved',
        category: 'improved',
        kind: 'medications',
        title: es ? 'Constancia en tus tomas' : 'Dose consistency improved',
        detail: es
          ? previousTotal > 0
            ? `Registraste ${taken} de ${total} tomas ${thisPeriodLabel}, frente a ${previousTaken} de ${previousTotal} en ${prevPeriodLabel}.`
            : `Registraste ${taken} de ${total} tomas esperadas ${thisPeriodLabel}.`
          : previousTotal > 0
            ? `You logged ${taken} of ${total} doses ${thisPeriodLabel}, versus ${previousTaken} of ${previousTotal} ${prevPeriodLabel}.`
            : `You logged ${taken} of ${total} expected doses ${thisPeriodLabel}.`,
        detailNoNumbers: es
          ? 'Mantuviste una buena constancia en tus tomas registradas.'
          : 'You kept consistent with your recorded doses.',
        startDate: weekStart,
        endDate,
        recordsHref: '/medications',
      });
    } else if (trend === 'attention' && total > 0) {
      observations.push({
        id: 'meds-attention',
        category: 'attention',
        kind: 'medications',
        title: es ? 'Tomas por revisar' : 'Doses to review',
        detail: es
          ? `Registraste ${taken} de ${total} tomas esperadas ${thisPeriodLabel}.`
          : `You logged ${taken} of ${total} expected doses ${thisPeriodLabel}.`,
        detailNoNumbers: es
          ? `Hubo menos tomas registradas que en ${prevPeriodLabel}.`
          : `Fewer doses were recorded than ${prevPeriodLabel}.`,
        startDate: weekStart,
        endDate,
        recordsHref: '/medications',
      });
    }
  }

  // 5. Cravings: phase concentration and short sleep, over both periods for enough days
  const cravingDay = (l: SummaryLog) => l.hasCravings ?? ((l.cravings?.length ?? 0) > 0 || l.symptoms.includes('Sugar Cravings'));
  const twoWeeks = logs.filter((l) => l.date >= prevStart && l.date <= endDate);
  const cravingDays = twoWeeks.filter(cravingDay);
  if (phaseReliable && cravingDays.length >= 3) {
    const perPhase = new Map<string, number>();
    for (const l of cravingDays) { const p = phaseOf(l.date); perPhase.set(p, (perPhase.get(p) ?? 0) + 1); }
    const [topPhase, topCount] = Array.from(perPhase.entries()).sort((a, b) => b[1] - a[1])[0];
    if (topCount >= 2 && topCount / cravingDays.length >= 0.6) {
      const text = es
        ? `De tus ${cravingDays.length} días con antojos en las últimas dos semanas, ${topCount} fueron en la fase ${phaseName(topPhase)}. Saberlo ayuda a tener a mano opciones con proteína y fibra esos días.`
        : `Of your ${cravingDays.length} days with cravings in the last two weeks, ${topCount} were in the ${phaseName(topPhase)} phase. Knowing it helps to keep protein and fiber options at hand on those days.`;
      insights.push(text);
      observations.push({
        id: 'cravings-phase',
        category: 'attention',
        kind: 'cravings',
        title: es ? `Antojos en fase ${phaseName(topPhase)}` : `Cravings in ${phaseName(topPhase)} phase`,
        detail: text,
        detailNoNumbers: es
          ? `Los antojos se concentraron sobre todo en la fase ${phaseName(topPhase)}.`
          : `Cravings clustered mostly during the ${phaseName(topPhase)} phase.`,
        startDate: weekStart,
        endDate,
        recordsHref: '/log',
      });
    }
  }
  const withSleep = twoWeeks.filter((l) => l.sleepHours != null && !l.healthSleepOnly);
  const shortNights = withSleep.filter((l) => l.sleepHours! < SHORT_SLEEP_HOURS);
  const longNights = withSleep.filter((l) => l.sleepHours! >= SHORT_SLEEP_HOURS);
  const rate = (ls: SummaryLog[]) => Math.round((ls.filter(cravingDay).length / ls.length) * 100);
  if (shortNights.length >= 2 && longNights.length >= 2 && rate(shortNights) - rate(longNights) >= 30) {
    const text = es
      ? `Tuviste antojos el ${rate(shortNights)}% de los días con menos de ${SHORT_SLEEP_HOURS} h de sueño (${shortNights.length} días), frente al ${rate(longNights)}% cuando dormiste más (${longNights.length} días). Ese patrón no es falta de voluntad.`
      : `You had cravings on ${rate(shortNights)}% of days after under ${SHORT_SLEEP_HOURS} h of sleep (${shortNights.length} days), versus ${rate(longNights)}% after longer nights (${longNights.length} days). This pattern isn't a lack of willpower.`;
    insights.push(text);
    observations.push({
      id: 'cravings-sleep',
      category: 'attention',
      kind: 'cravings',
      title: es ? 'Antojos tras noches cortas' : 'Cravings after short nights',
      detail: text,
      detailNoNumbers: es
        ? 'Los antojos fueron más frecuentes después de dormir menos. Ese patrón no es falta de voluntad.'
        : 'Cravings were more frequent after sleeping less. That pattern is not a lack of willpower.',
      startDate: weekStart,
      endDate,
      recordsHref: '/log',
    });
  }

  // 6. Movement: days moved and next-day energy
  if (moveDates) {
    const moved = new Set(moveDates);
    const movedThisWeek = Array.from(moved).filter((d) => d >= weekStart && d <= endDate).length;
    if (movedThisWeek > 0) {
      const text = es
        ? `Te moviste ${movedThisWeek} de ${periodDays} días${movedThisWeek >= (isMonth ? 12 : 3) ? '. Esa constancia es lo que más ayuda con la insulina.' : '. Cada sesión, aunque sea de 10 minutos, cuenta.'}`
        : `You moved on ${movedThisWeek} of ${periodDays} days${movedThisWeek >= (isMonth ? 12 : 3) ? '. That consistency is what helps insulin most.' : '. Every session, even 10 minutes, counts.'}`;
      insights.push(text);
      if (movedThisWeek >= (isMonth ? 8 : 3)) {
        observations.push({
          id: 'movement-consistency',
          category: 'improved',
          kind: 'movement',
          title: es ? 'Constancia en tu movimiento' : 'Consistent movement',
          detail: text,
          detailNoNumbers: es
            ? 'Mantuviste movimiento regular durante el periodo.'
            : 'You kept up regular movement during the period.',
          startDate: weekStart,
          endDate,
          recordsHref: '/routines',
        });
      }
    }
    const energyLogs = twoWeeks.filter((l) => l.energy != null);
    const after = energyLogs.filter((l) => moved.has(addDays(l.date, -1))).map((l) => l.energy!);
    const notAfter = energyLogs.filter((l) => !moved.has(addDays(l.date, -1))).map((l) => l.energy!);
    if (after.length >= 2 && notAfter.length >= 2) {
      const a = avg(after)!, b = avg(notAfter)!;
      if (a - b >= MIN_ENERGY_GAP) {
        const text = es
          ? `El día después de moverte tu energía fue ${r1(a)} sobre 10 (${after.length} registros), frente a ${r1(b)} (${notAfter.length} registros) los demás días.`
          : `The day after moving, your energy was ${r1(a)} out of 10 (${after.length} entries), versus ${r1(b)} (${notAfter.length} entries) on other days.`;
        insights.push(text);
        observations.push({
          id: 'movement-energy',
          category: 'improved',
          kind: 'movement',
          title: es ? 'Más energía tras moverte' : 'Higher energy after moving',
          detail: text,
          detailNoNumbers: es
            ? 'Tu energía tendió a ser mayor el día después de moverte.'
            : 'Your energy tended to be higher the day after moving.',
          startDate: weekStart,
          endDate,
          recordsHref: '/routines',
        });
      }
    }
  }

  // 7. Plan adherence
  if (adherence && (adherence.mealsPlanned > 0 || adherence.workoutsPlanned > 0)) {
    const parts: string[] = [];
    if (adherence.mealsPlanned > 0) parts.push(es ? `${adherence.mealsDone}/${adherence.mealsPlanned} comidas` : `${adherence.mealsDone}/${adherence.mealsPlanned} meals`);
    if (adherence.workoutsPlanned > 0) parts.push(es ? `${adherence.workoutsDone}/${adherence.workoutsPlanned} entrenos` : `${adherence.workoutsDone}/${adherence.workoutsPlanned} workouts`);
    insights.push(es ? `Cumpliste ${parts.join(' y ')} de tu plan.` : `You completed ${parts.join(' and ')} of your plan.`);
  }

  // 8. Post-meal glucose
  const curPostMeal = postMealGlucose.filter((r) => r.date >= weekStart && r.date <= endDate && Number.isFinite(r.glucose));
  const prevPostMeal = postMealGlucose.filter((r) => r.date >= prevStart && r.date <= prevEnd && Number.isFinite(r.glucose));
  const postMealAvg = avg(curPostMeal.map((r) => r.glucose));
  const prevPostMealAvg = avg(prevPostMeal.map((r) => r.glucose));
  if (postMealAvg != null && prevPostMealAvg != null && curPostMeal.length >= 2 && prevPostMeal.length >= 2 && Math.abs(postMealAvg - prevPostMealAvg) >= 5) {
    const curRound = Math.round(postMealAvg);
    const prevRound = Math.round(prevPostMealAvg);
    const improved = curRound < prevRound;
    const text = es
      ? `Tu glucosa post-comida promedió ${curRound} mg/dL ${thisPeriodLabel} (${curPostMeal.length} lecturas), frente a ${prevRound} mg/dL en ${prevPeriodLabel}.`
      : `Your post-meal glucose averaged ${curRound} mg/dL ${thisPeriodLabel} (${curPostMeal.length} readings), versus ${prevRound} mg/dL ${prevPeriodLabel}.`;
    insights.push(text);
    observations.push({
      id: 'post-meal-glucose-change',
      category: improved ? 'improved' : 'attention',
      kind: 'glucose',
      title: es ? (improved ? 'Glucosa post-comida más baja' : 'Glucosa post-comida más alta') : (improved ? 'Lower post-meal glucose' : 'Higher post-meal glucose'),
      detail: text,
      detailNoNumbers: es
        ? `Tu tendencia de glucosa post-comida ${improved ? 'bajó' : 'subió'} respecto a ${prevPeriodLabel}.`
        : `Your post-meal glucose trend ${improved ? 'decreased' : 'increased'} compared with ${prevPeriodLabel}.`,
      startDate: weekStart,
      endDate,
      recordsHref: '/pmos',
    });
  }
  const spikes120 = curPostMeal.filter((r) => r.minutesAfterMeal === 120 && r.glucose > SPIKE_THRESHOLD_MG_DL).length;
  if (spikes120 > 0) {
    const text = es
      ? `Tuviste ${spikes120} ${spikes120 === 1 ? 'lectura' : 'lecturas'} de glucosa a las 2 h por encima de ${SPIKE_THRESHOLD_MG_DL} mg/dL ${thisPeriodLabel}.`
      : `You had ${spikes120} 2 h post-meal glucose ${spikes120 === 1 ? 'reading' : 'readings'} above ${SPIKE_THRESHOLD_MG_DL} mg/dL ${thisPeriodLabel}.`;
    insights.push(text);
    observations.push({
      id: 'post-meal-glucose-spikes',
      category: 'attention',
      kind: 'glucose',
      title: es ? 'Picos de glucosa a las 2 h' : '2 h glucose spikes',
      detail: text,
      detailNoNumbers: es
        ? `Hubo lecturas de glucosa post-comida elevadas ${thisPeriodLabel}.`
        : `There were elevated post-meal glucose readings ${thisPeriodLabel}.`,
      startDate: weekStart,
      endDate,
      recordsHref: '/pmos',
    });
  }

  // Suggested personal goals for next week/month (small, focused selection)
  const suggestedGoals: SuggestedGoal[] = [];
  for (const s of rankedSymptoms.filter((x) => x.cur > 0).slice(0, 2)) {
    suggestedGoals.push({
      id: `goal-symptom-${s.key ?? s.norm}`,
      label: es ? `Observar ${s.label.toLowerCase()}` : `Track ${s.label.toLowerCase()}`,
      symptomKey: s.key,
    });
  }
  if (sleepAvg != null && sleepAvg < 7) {
    suggestedGoals.push({
      id: 'goal-sleep',
      label: es ? 'Priorizar descanso más constante' : 'Prioritize steadier sleep',
    });
  }
  if (medicationSummary && medicationSummary.total > 0 && medicationSummary.taken < medicationSummary.total) {
    suggestedGoals.push({
      id: 'goal-meds',
      label: es ? 'Revisar horarios de tomas' : 'Review dose timing',
    });
  }
  if (suggestedGoals.length < 3) {
    suggestedGoals.push({
      id: 'goal-energy',
      label: es ? 'Observar energía diaria' : 'Track daily energy',
    });
  }

  return {
    loggedDays: recordedThisWeek.length,
    prevLoggedDays: recordedPrevWeek.length,
    startDate: weekStart,
    endDate,
    prevStartDate: prevStart,
    prevEndDate: prevEnd,
    periodDays,
    avgEnergy: e1 != null ? r1(e1) : null,
    avgSleep: sleepAvg == null ? null : r1(sleepAvg),
    energyCount: currentEnergy.length,
    previousEnergyCount: previousEnergy.length,
    sleepCount: sleep.length,
    avgPostMealGlucose: postMealAvg == null ? null : Math.round(postMealAvg),
    postMealGlucoseCount: curPostMeal.length,
    insights,
    comparisonRows,
    observations,
    suggestedGoals: suggestedGoals.slice(0, 4),
  };
}
