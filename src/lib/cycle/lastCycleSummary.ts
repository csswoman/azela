import { daysBetween, parseLocalDate, toISODate, addDays, type PeriodInput } from './cycleEngine';
import type { BleedingSign } from './bleeding';
import { spansPregnancy, type Pregnancy } from './pregnancy';
import type { DailyLog, PMOSSymptomEntry } from '@/types';
import { scoresFromEntry, symptomLabel, SYMPTOM_KEYS, type SymptomKey } from '@/lib/pmos/symptomCatalog';
import type { InterferenceLevel, SymptomDetailsByDate } from '@/lib/pmos/symptomTracking';

export interface CycleMetricAvg {
  avg: number | null;
  evaluatedDays: number;
}

export interface CyclePainSummary {
  max: number | null;
  avg: number | null;
  evaluatedDays: number;
}

export interface CycleInterferenceSummary {
  max: InterferenceLevel | null;
  avg: number | null;
  evaluatedDays: number;
  highDays: number; // interference >= 2
}

export interface CycleSymptomCount {
  key: string;
  label: string;
  count: number;
  evaluatedDays: number;
}

export interface ClosedCycleMetrics {
  startDate: string;
  endDate: string; // inclusive: day before next period start
  nextStartDate: string;
  lengthDays: number;
  bleedingDays: number | null;
  bleedingHasEndDate: boolean;
  pain: CyclePainSummary;
  interference: CycleInterferenceSummary;
  mood: { topMood: string | null; evaluatedDays: number };
  energy: CycleMetricAvg;
  sleep: CycleMetricAvg;
  topSymptoms: CycleSymptomCount[];
  observedLogDays: number;
}

export interface CycleComparison {
  comparableCount: number;
  lengthDelta: number | null;
  bleedingDaysDelta: number | null;
  painMaxDelta: number | null;
  energyDelta: number | null;
  sleepDelta: number | null;
  coverageCaveat: string | null;
}

export interface CyclePattern {
  id: string;
  category: 'duration' | 'pain' | 'energy' | 'sleep' | 'symptom' | 'interference';
  text: string;
  detail: string;
}

export interface OpenCycleInfo {
  startDate: string;
  dayCount: number;
  isOpen: true;
}

export interface LastCycleSummaryResult {
  closedCycle: ClosedCycleMetrics | null;
  openCycle: OpenCycleInfo | null;
  comparison: CycleComparison | null;
  patterns: CyclePattern[];
}

export interface LastCycleInput {
  periods: PeriodInput[];
  signs: BleedingSign[];
  dailyLogs: Pick<DailyLog, 'date' | 'mood' | 'energy_level' | 'sleep_hours' | 'symptoms'>[];
  symptomEntries?: Partial<PMOSSymptomEntry>[];
  symptomDetails?: SymptomDetailsByDate;
  /** Pregnancy intervals: the gap around them is not a cycle. */
  pregnancies?: Pregnancy[];
  todayIso?: string;
  lang: 'es' | 'en';
}

const round1 = (n: number) => Math.round(n * 10) / 10;

function uniqueSortedPeriods(periods: PeriodInput[]): PeriodInput[] {
  const byStart = new Map<string, PeriodInput>();
  for (const p of periods) {
    const start = p.start_date.slice(0, 10);
    const prev = byStart.get(start);
    if (!prev || (!prev.end_date && p.end_date)) {
      byStart.set(start, { ...p, start_date: start, end_date: p.end_date ? p.end_date.slice(0, 10) : null });
    }
  }
  return Array.from(byStart.values()).sort((a, b) => a.start_date.localeCompare(b.start_date));
}

function symptomDisplayName(key: string, lang: 'es' | 'en'): string {
  if (SYMPTOM_KEYS.includes(key as SymptomKey)) {
    return symptomLabel(key as SymptomKey, lang);
  }
  return key.replace(/_/g, ' ');
}

function computeWindowMetrics(
  period: PeriodInput,
  nextStart: string,
  signs: BleedingSign[],
  dailyLogs: Pick<DailyLog, 'date' | 'mood' | 'energy_level' | 'sleep_hours' | 'symptoms'>[],
  symptomEntries: Partial<PMOSSymptomEntry>[],
  symptomDetails: SymptomDetailsByDate,
  lang: 'es' | 'en',
): ClosedCycleMetrics {
  const startDate = period.start_date.slice(0, 10);
  const nextStartDate = nextStart.slice(0, 10);
  const endDate = toISODate(addDays(parseLocalDate(nextStartDate), -1));
  const lengthDays = Math.max(1, daysBetween(parseLocalDate(startDate), parseLocalDate(nextStartDate)));

  const bleedingHasEndDate = Boolean(period.end_date);
  const bleedingDays = period.end_date
    ? Math.max(1, daysBetween(parseLocalDate(startDate), parseLocalDate(period.end_date.slice(0, 10))) + 1)
    : null;

  const inRange = (d: string) => {
    const iso = d.slice(0, 10);
    return iso >= startDate && iso <= endDate;
  };

  // Pain from cycle_signs inside the cycle window
  const painVals = signs
    .filter((s) => inRange(s.date) && typeof s.pain === 'number' && Number.isFinite(s.pain))
    .map((s) => s.pain as number);
  const pain: CyclePainSummary = {
    max: painVals.length ? Math.max(...painVals) : null,
    avg: painVals.length ? round1(painVals.reduce((a, b) => a + b, 0) / painVals.length) : null,
    evaluatedDays: painVals.length,
  };

  // Interference from symptomDetails inside the cycle window (max per day)
  const dailyMaxInterference: InterferenceLevel[] = [];
  for (const [date, map] of Object.entries(symptomDetails)) {
    if (!inRange(date) || !map) continue;
    const levels = Object.values(map)
      .map((d) => d?.interference)
      .filter((v): v is InterferenceLevel => v === 0 || v === 1 || v === 2 || v === 3);
    if (levels.length > 0) {
      dailyMaxInterference.push(Math.max(...levels) as InterferenceLevel);
    }
  }
  const interference: CycleInterferenceSummary = {
    max: dailyMaxInterference.length ? (Math.max(...dailyMaxInterference) as InterferenceLevel) : null,
    avg: dailyMaxInterference.length
      ? round1(dailyMaxInterference.reduce((a, b) => a + b, 0) / dailyMaxInterference.length)
      : null,
    evaluatedDays: dailyMaxInterference.length,
    highDays: dailyMaxInterference.filter((v) => v >= 2).length,
  };

  // Daily logs
  const logsInCycle = dailyLogs.filter((l) => inRange(l.date));
  const energyVals = logsInCycle
    .map((l) => l.energy_level)
    .filter((v): v is number => typeof v === 'number' && Number.isFinite(v));
  const sleepVals = logsInCycle
    .map((l) => l.sleep_hours)
    .filter((v): v is number => typeof v === 'number' && Number.isFinite(v) && v > 0);
  const moodCounts = new Map<string, number>();
  for (const l of logsInCycle) {
    if (l.mood) moodCounts.set(l.mood, (moodCounts.get(l.mood) ?? 0) + 1);
  }
  const moodEntries = Array.from(moodCounts.entries()).sort((a, b) => b[1] - a[1]);
  const topMood = moodEntries[0]?.[0] ?? null;

  // Symptoms: combine daily log string symptoms + PMOS symptom entries (scores > 0)
  const symptomDates = new Map<string, Set<string>>();
  const evaluatedSymptomDates = new Set<string>();

  for (const l of logsInCycle) {
    const iso = l.date.slice(0, 10);
    if (Array.isArray(l.symptoms)) {
      evaluatedSymptomDates.add(iso);
      for (const s of l.symptoms) {
        const clean = s.trim();
        if (!clean) continue;
        if (!symptomDates.has(clean)) symptomDates.set(clean, new Set());
        symptomDates.get(clean)!.add(iso);
      }
    }
  }
  for (const entry of symptomEntries) {
    if (!entry.date || !inRange(entry.date)) continue;
    const iso = entry.date.slice(0, 10);
    const scores = scoresFromEntry(entry);
    const keys = Object.keys(scores);
    if (keys.length > 0) evaluatedSymptomDates.add(iso);
    for (const [k, v] of Object.entries(scores)) {
      if (typeof v === 'number' && v > 0) {
        if (!symptomDates.has(k)) symptomDates.set(k, new Set());
        symptomDates.get(k)!.add(iso);
      }
    }
  }

  const evaluatedCount = evaluatedSymptomDates.size;
  const topSymptoms: CycleSymptomCount[] = Array.from(symptomDates.entries())
    .map(([key, dates]) => ({
      key,
      label: symptomDisplayName(key, lang),
      count: dates.size,
      evaluatedDays: evaluatedCount,
    }))
    .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label))
    .slice(0, 5);

  const uniqueLogDates = new Set(logsInCycle.map((l) => l.date.slice(0, 10)));

  return {
    startDate,
    endDate,
    nextStartDate,
    lengthDays,
    bleedingDays,
    bleedingHasEndDate,
    pain,
    interference,
    mood: { topMood, evaluatedDays: moodEntries.reduce((s, [, c]) => s + c, 0) },
    energy: {
      avg: energyVals.length ? round1(energyVals.reduce((a, b) => a + b, 0) / energyVals.length) : null,
      evaluatedDays: energyVals.length,
    },
    sleep: {
      avg: sleepVals.length ? round1(sleepVals.reduce((a, b) => a + b, 0) / sleepVals.length) : null,
      evaluatedDays: sleepVals.length,
    },
    topSymptoms,
    observedLogDays: uniqueLogDates.size,
  };
}

function avgOrNull(values: (number | null)[]): number | null {
  const valid = values.filter((v): v is number => v != null && Number.isFinite(v));
  if (!valid.length) return null;
  return round1(valid.reduce((a, b) => a + b, 0) / valid.length);
}

/**
 * Builds a complete summary for the most recent CLOSED cycle (never presents an open cycle as completed),
 * compares it against up to 3 previous closed cycles, and extracts saveable/dismissable patterns.
 */
export function buildLastCycleSummary(input: LastCycleInput): LastCycleSummaryResult {
  const {
    periods,
    signs,
    dailyLogs,
    symptomEntries = [],
    symptomDetails = {},
    pregnancies = [],
    todayIso = toISODate(new Date()),
    lang,
  } = input;
  const es = lang === 'es';
  const sorted = uniqueSortedPeriods(periods);

  if (sorted.length === 0) {
    return { closedCycle: null, openCycle: null, comparison: null, patterns: [] };
  }

  const latest = sorted[sorted.length - 1];
  const openCycle: OpenCycleInfo = {
    startDate: latest.start_date,
    dayCount: Math.max(1, daysBetween(parseLocalDate(latest.start_date), parseLocalDate(todayIso)) + 1),
    isOpen: true,
  };

  if (sorted.length < 2) {
    return { closedCycle: null, openCycle, comparison: null, patterns: [] };
  }

  const closedList: ClosedCycleMetrics[] = [];
  for (let i = 0; i < sorted.length - 1; i++) {
    if (spansPregnancy(sorted[i].start_date, sorted[i + 1].start_date, pregnancies)) continue;
    closedList.push(
      computeWindowMetrics(
        sorted[i],
        sorted[i + 1].start_date,
        signs,
        dailyLogs,
        symptomEntries,
        symptomDetails,
        lang,
      ),
    );
  }

  if (!closedList.length) return { closedCycle: null, openCycle, comparison: null, patterns: [] };
  const closedCycle = closedList[closedList.length - 1];
  const prior = closedList.slice(Math.max(0, closedList.length - 4), closedList.length - 1);

  let comparison: CycleComparison | null = null;
  if (prior.length > 0) {
    const priorLenAvg = avgOrNull(prior.map((c) => c.lengthDays));
    const priorBleedAvg = avgOrNull(prior.map((c) => c.bleedingDays));
    const priorPainAvg = avgOrNull(prior.map((c) => c.pain.max));
    const priorEnergyAvg = avgOrNull(prior.map((c) => c.energy.avg));
    const priorSleepAvg = avgOrNull(prior.map((c) => c.sleep.avg));

    const curRatio = closedCycle.observedLogDays / Math.max(1, closedCycle.lengthDays);
    const prevAvgRatio =
      prior.reduce((s, c) => s + c.observedLogDays / Math.max(1, c.lengthDays), 0) / prior.length;
    const coverageShifted = Math.abs(curRatio - prevAvgRatio) >= 0.25;

    comparison = {
      comparableCount: prior.length,
      lengthDelta: priorLenAvg != null ? Math.round(closedCycle.lengthDays - priorLenAvg) : null,
      bleedingDaysDelta:
        closedCycle.bleedingDays != null && priorBleedAvg != null
          ? round1(closedCycle.bleedingDays - priorBleedAvg)
          : null,
      painMaxDelta:
        closedCycle.pain.max != null && priorPainAvg != null
          ? round1(closedCycle.pain.max - priorPainAvg)
          : null,
      energyDelta:
        closedCycle.energy.avg != null && priorEnergyAvg != null
          ? round1(closedCycle.energy.avg - priorEnergyAvg)
          : null,
      sleepDelta:
        closedCycle.sleep.avg != null && priorSleepAvg != null
          ? round1(closedCycle.sleep.avg - priorSleepAvg)
          : null,
      coverageCaveat: coverageShifted
        ? es
          ? 'La cantidad de días registrados cambió respecto a los ciclos anteriores; interpreta las diferencias con cautela.'
          : 'The number of logged days changed compared with earlier cycles; interpret differences with care.'
        : null,
    };
  }

  const patterns: CyclePattern[] = [];
  if (comparison?.lengthDelta != null && Math.abs(comparison.lengthDelta) >= 4) {
    const longer = comparison.lengthDelta > 0;
    patterns.push({
      id: `last-cycle-len-${closedCycle.startDate}`,
      category: 'duration',
      text: es
        ? `Tu último ciclo fue ${Math.abs(comparison.lengthDelta)} días ${longer ? 'más largo' : 'más corto'} que el promedio de tus ciclos anteriores.`
        : `Your last cycle was ${Math.abs(comparison.lengthDelta)} days ${longer ? 'longer' : 'shorter'} than your prior comparable cycles.`,
      detail: es
        ? `${closedCycle.lengthDays} días · comparado con ${comparison.comparableCount} ${comparison.comparableCount === 1 ? 'ciclo previo' : 'ciclos previos'}.`
        : `${closedCycle.lengthDays} days · compared with ${comparison.comparableCount} prior ${comparison.comparableCount === 1 ? 'cycle' : 'cycles'}.`,
    });
  }
  if (closedCycle.pain.max != null && closedCycle.pain.max >= 6) {
    patterns.push({
      id: `last-cycle-pain-${closedCycle.startDate}`,
      category: 'pain',
      text: es
        ? `Dolor máximo de ${closedCycle.pain.max}/10 en este ciclo.`
        : `Peak pain of ${closedCycle.pain.max}/10 in this cycle.`,
      detail: es
        ? `Evaluado en ${closedCycle.pain.evaluatedDays} ${closedCycle.pain.evaluatedDays === 1 ? 'día' : 'días'}.`
        : `Evaluated on ${closedCycle.pain.evaluatedDays} ${closedCycle.pain.evaluatedDays === 1 ? 'day' : 'days'}.`,
    });
  }
  if (closedCycle.interference.highDays > 0) {
    patterns.push({
      id: `last-cycle-interf-${closedCycle.startDate}`,
      category: 'interference',
      text: es
        ? `En ${closedCycle.interference.highDays} ${closedCycle.interference.highDays === 1 ? 'día' : 'días'} los síntomas interfirieron bastante o mucho en tus actividades.`
        : `On ${closedCycle.interference.highDays} ${closedCycle.interference.highDays === 1 ? 'day' : 'days'} symptoms interfered quite a bit or a lot with your activities.`,
      detail: es
        ? `Evaluado en ${closedCycle.interference.evaluatedDays} ${closedCycle.interference.evaluatedDays === 1 ? 'día' : 'días'}.`
        : `Evaluated on ${closedCycle.interference.evaluatedDays} ${closedCycle.interference.evaluatedDays === 1 ? 'day' : 'days'}.`,
    });
  }
  if (closedCycle.topSymptoms[0]) {
    const top = closedCycle.topSymptoms[0];
    patterns.push({
      id: `last-cycle-sym-${closedCycle.startDate}-${top.key}`,
      category: 'symptom',
      text: es
        ? `Síntoma más frecuente: ${top.label} (${top.count} de ${top.evaluatedDays} días evaluados).`
        : `Most frequent symptom: ${top.label} (${top.count} of ${top.evaluatedDays} evaluated days).`,
      detail: es
        ? 'Basado únicamente en los días con registro en este ciclo.'
        : 'Based only on days with logs in this cycle.',
    });
  }
  if (comparison?.energyDelta != null && Math.abs(comparison.energyDelta) >= 0.5) {
    const up = comparison.energyDelta > 0;
    patterns.push({
      id: `last-cycle-energy-${closedCycle.startDate}`,
      category: 'energy',
      text: es
        ? `Energía media ${up ? 'más alta' : 'más baja'} (${closedCycle.energy.avg}/10, ${up ? '+' : ''}${comparison.energyDelta}).`
        : `Average energy was ${up ? 'higher' : 'lower'} (${closedCycle.energy.avg}/10, ${up ? '+' : ''}${comparison.energyDelta}).`,
      detail: es
        ? `${closedCycle.energy.evaluatedDays} días evaluados.`
        : `${closedCycle.energy.evaluatedDays} evaluated days.`,
    });
  }
  if (comparison?.sleepDelta != null && Math.abs(comparison.sleepDelta) >= 0.5) {
    const up = comparison.sleepDelta > 0;
    patterns.push({
      id: `last-cycle-sleep-${closedCycle.startDate}`,
      category: 'sleep',
      text: es
        ? `Sueño medio ${up ? 'más largo' : 'más corto'} (${closedCycle.sleep.avg} h, ${up ? '+' : ''}${comparison.sleepDelta} h).`
        : `Average sleep was ${up ? 'longer' : 'shorter'} (${closedCycle.sleep.avg} h, ${up ? '+' : ''}${comparison.sleepDelta} h).`,
      detail: es
        ? `${closedCycle.sleep.evaluatedDays} días evaluados.`
        : `${closedCycle.sleep.evaluatedDays} evaluated days.`,
    });
  }

  return { closedCycle, openCycle, comparison, patterns };
}
