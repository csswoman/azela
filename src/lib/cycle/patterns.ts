/**
 * Pure helpers for the "Mis patrones" page: which phase each day fell in, averages per phase,
 * symptom frequency by severity and short observations drawn from the user's own entries.
 * Nothing here is a medical conclusion; the page labels them as observations.
 */
import { addDays, parseLocalDate, toISODate, type CycleEstimate } from './cycleEngine';
import { NORMAL_CYCLE_MAX, NORMAL_CYCLE_MIN } from './cycleAnalysis';
import { legacySymptomKey, scoresFromEntry, type Severity, type SymptomKey } from '@/lib/pmos/symptomCatalog';
import { Mood, type DailyLog, type PMOSSymptomEntry } from '@/types';

export type PhaseKey = 'menstrual' | 'follicular' | 'ovulation' | 'luteal';
export type Metric = 'energy' | 'sleep' | 'mood';
export const PHASE_KEYS: PhaseKey[] = ['menstrual', 'follicular', 'ovulation', 'luteal'];
export const METRICS: Metric[] = ['energy', 'sleep', 'mood'];

/** Usual cycle range from the PCOS guideline (same thresholds as the cycle analysis card). */
export { NORMAL_CYCLE_MAX, NORMAL_CYCLE_MIN };
/** Minimum days with a value in a phase before it counts in a comparison. */
export const MIN_DAYS_PER_PHASE = 3;

const MOOD_SCORE: Record<string, number> = {
  [Mood.ROUGH]: 1, [Mood.DOWN]: 2, [Mood.OKAY]: 3, [Mood.GOOD]: 4, [Mood.GREAT]: 5,
};

/** Mood stored as text mapped to 1 (rough) … 5 (great); null when missing or unknown. */
export function moodScore(mood: string | null | undefined): number | null {
  return mood ? MOOD_SCORE[mood] ?? null : null;
}

export interface PatternDay {
  iso: string;
  phase: PhaseKey | null;
  /** Day of the cycle (1 = first day of the period); null before the first logged period. */
  cycleDay: number | null;
  energy: number | null;
  sleep: number | null;
  mood: number | null;
  logged: boolean;
}

/** Phase and cycle day for a date, from the logged period starts and the cycle estimate. */
export function phaseLocator(starts: string[], estimate: Pick<CycleEstimate, 'periodLength' | 'ovulationDay'>) {
  const sorted = Array.from(new Set(starts.map((s) => s.slice(0, 10)))).sort();
  return (iso: string): { phase: PhaseKey | null; cycleDay: number | null } => {
    let ref: string | null = null;
    for (const s of sorted) { if (s <= iso) ref = s; else break; }
    if (!ref) return { phase: null, cycleDay: null };
    const cycleDay = Math.round((parseLocalDate(iso).getTime() - parseLocalDate(ref).getTime()) / 86400000) + 1;
    let phase: PhaseKey;
    if (cycleDay <= estimate.periodLength) phase = 'menstrual';
    else if (cycleDay < estimate.ovulationDay) phase = 'follicular';
    else if (cycleDay <= estimate.ovulationDay + 1) phase = 'ovulation';
    else phase = 'luteal';
    return { phase, cycleDay };
  };
}

const finite = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null);

/** One entry per calendar day of the range, oldest first, ending today. */
export function buildPatternDays(
  logs: DailyLog[],
  symptomDates: Set<string>,
  locate: ReturnType<typeof phaseLocator>,
  range: number,
  today = new Date(),
): PatternDay[] {
  const byDate = new Map(logs.map((l) => [l.date.slice(0, 10), l]));
  return Array.from({ length: range }, (_, i) => {
    const iso = toISODate(addDays(today, -(range - 1 - i)));
    const log = byDate.get(iso);
    const energy = finite(log?.energy_level);
    const sleep = finite(log?.sleep_hours);
    const mood = moodScore(log?.mood);
    const logged = energy !== null || sleep !== null || mood !== null
      || (log?.symptoms?.length ?? 0) > 0 || symptomDates.has(iso);
    return { iso, ...locate(iso), energy, sleep, mood, logged };
  });
}

export const average = (values: (number | null | undefined)[]): number | null => {
  const real = values.filter((v): v is number => typeof v === 'number' && Number.isFinite(v));
  return real.length ? real.reduce((s, v) => s + v, 0) / real.length : null;
};

export interface MetricStat { avg: number | null; count: number }
export type PhaseAverages = Record<PhaseKey, Record<Metric, MetricStat>>;

export function phaseAverages(days: PatternDay[]): PhaseAverages {
  const out = {} as PhaseAverages;
  for (const phase of PHASE_KEYS) {
    const inPhase = days.filter((d) => d.phase === phase);
    out[phase] = {} as Record<Metric, MetricStat>;
    for (const m of METRICS) {
      const values = inPhase.map((d) => d[m]).filter((v): v is number => v !== null);
      out[phase][m] = { avg: average(values), count: values.length };
    }
  }
  return out;
}

/** Phases with enough data for a metric, sorted from highest to lowest average. */
export function rankPhases(avgs: PhaseAverages, metric: Metric, minDays = MIN_DAYS_PER_PHASE) {
  return PHASE_KEYS
    .filter((p) => avgs[p][metric].avg !== null && avgs[p][metric].count >= minDays)
    .map((p) => ({ phase: p, avg: avgs[p][metric].avg as number }))
    .sort((a, b) => b.avg - a.avg);
}

/** Highest-energy phase; only when at least two phases have enough data to compare. */
export function bestEnergyPhase(avgs: PhaseAverages): { phase: PhaseKey; avg: number } | null {
  const ranked = rankPhases(avgs, 'energy');
  return ranked.length >= 2 ? ranked[0] : null;
}

/** 0 = logged without an intensity (older quick-log entries). */
export type SymptomLevel = 0 | 1 | 2 | 3;

export interface SymptomStat {
  /** Catalog key, or the old quick-log name when it has no catalog equivalent. */
  key: string;
  days: number;
  evaluatedDays: number;
  bySeverity: Record<SymptomLevel, number>;
  /** Phase where it showed up most; null when there is no clear one. */
  topPhase: PhaseKey | null;
  /** Occurrences per phase (days with a known phase only). */
  phases: Record<PhaseKey, number>;
  /** Cycle days on which it was logged (only days after a logged period). */
  cycleDays: number[];
}

type SymptomEntry = Pick<PMOSSymptomEntry, 'date' | 'symptom_scores' | 'acne' | 'fatigue' | 'hirsutism' | 'hair_loss' | 'mood_swings' | 'bloating'>;

/**
 * Symptoms in the range, most frequent first. Rated symptoms come from the PMOS check-in; older
 * quick-log symptoms on daily logs count too, without an intensity. One symptom counts once a day.
 */
export function symptomStats(entries: SymptomEntry[], days: PatternDay[], logs: Pick<DailyLog, 'date' | 'symptoms'>[] = []): SymptomStat[] {
  const dayByIso = new Map(days.map((d) => [d.iso, d]));
  const perDay = new Map<string, Map<string, SymptomLevel>>();
  const evaluated = new Map<string, Set<string>>();
  const put = (iso: string, key: string, level: SymptomLevel) => {
    if (!dayByIso.has(iso)) return;
    const m = perDay.get(iso) ?? new Map<string, SymptomLevel>();
    m.set(key, Math.max(m.get(key) ?? 0, level) as SymptomLevel);
    perDay.set(iso, m);
  };
  for (const log of logs) {
    for (const name of log.symptoms ?? []) put(log.date.slice(0, 10), legacySymptomKey(name), 0);
  }
  for (const entry of entries) {
    for (const [key, raw] of Object.entries(scoresFromEntry(entry)) as [SymptomKey, Severity][]) {
      const iso = entry.date.slice(0, 10);
      if (!dayByIso.has(iso)) continue;
      const dates = evaluated.get(key) ?? new Set<string>();
      dates.add(iso);
      evaluated.set(key, dates);
      if (raw > 0) put(iso, key, raw);
      else if (perDay.get(iso)?.get(key) === 0) perDay.get(iso)?.delete(key);
    }
  }

  const map = new Map<string, Omit<SymptomStat, 'key' | 'topPhase'>>();
  for (const [iso, symptoms] of perDay) {
    const day = dayByIso.get(iso) as PatternDay;
    for (const [key, level] of symptoms) {
      const item = map.get(key) ?? { days: 0, evaluatedDays: 0, bySeverity: { 0: 0, 1: 0, 2: 0, 3: 0 }, phases: { menstrual: 0, follicular: 0, ovulation: 0, luteal: 0 }, cycleDays: [] };
      item.days += 1;
      item.bySeverity[level] += 1;
      if (day.phase) item.phases[day.phase] += 1;
      if (day.cycleDay !== null) item.cycleDays.push(day.cycleDay);
      map.set(key, item);
    }
  }
  return Array.from(map.entries())
    .map(([key, v]) => {
      const ranked = PHASE_KEYS.map((p) => ({ p, n: v.phases[p] })).sort((a, b) => b.n - a.n);
      const clear = ranked[0].n >= 2 && ranked[0].n > ranked[1].n;
      return { key, ...v, evaluatedDays: (evaluated.get(key)?.size ?? 0) + v.bySeverity[0], topPhase: clear ? ranked[0].p : null };
    })
    .sort((a, b) => b.days - a.days);
}

export type CycleStatus = 'short' | 'typical' | 'long';
export interface CycleBar { start: string; length: number; status: CycleStatus }

export const cycleStatus = (length: number): CycleStatus =>
  length > NORMAL_CYCLE_MAX ? 'long' : length < NORMAL_CYCLE_MIN ? 'short' : 'typical';

export function cycleBars(cycles: { start: string; length: number }[], max = 6): CycleBar[] {
  return cycles.slice(-max).map((c) => ({ ...c, status: cycleStatus(c.length) }));
}

export type Insight =
  | { kind: 'energy'; high: PhaseKey; highAvg: number; low: PhaseKey; lowAvg: number }
  | { kind: 'sleep'; less: PhaseKey; more: PhaseKey; minutes: number }
  | { kind: 'symptomEarly'; key: string; firstDays: number }
  | { kind: 'symptomPhase'; key: string; phase: PhaseKey; share: number }
  | { kind: 'cycles'; outside: number; total: number; longest: number };

/**
 * Up to three observations, only when the difference is large enough to be worth saying.
 * Thresholds: energy differs by at least 1 point, sleep by at least 20 minutes, a symptom shows
 * up at least 3 times with 75 % or more of them in one window, and at least 2 of the recent
 * cycles fall outside 21-35 days (one alone can be a one-off, as in cycleHealthFlags).
 * Order: energy, symptoms, cycles, sleep.
 */
export function buildInsights(avgs: PhaseAverages, symptoms: SymptomStat[], cycles: CycleBar[] = []): Insight[] {
  const out: Insight[] = [];

  const energy = rankPhases(avgs, 'energy');
  if (energy.length >= 2) {
    const high = energy[0];
    const low = energy[energy.length - 1];
    if (high.avg - low.avg >= 1) out.push({ kind: 'energy', high: high.phase, highAvg: high.avg, low: low.phase, lowAvg: low.avg });
  }

  for (const s of symptoms) {
    if (s.cycleDays.length < 3) continue;
    const early = Math.max(...s.cycleDays);
    if (early <= 3) { out.push({ kind: 'symptomEarly', key: s.key, firstDays: early }); break; }
    if (s.topPhase) {
      const known = PHASE_KEYS.reduce((sum, p) => sum + s.phases[p], 0);
      const share = known ? s.phases[s.topPhase] / known : 0;
      if (share >= 0.75) { out.push({ kind: 'symptomPhase', key: s.key, phase: s.topPhase, share }); break; }
    }
  }

  const outside = cycles.filter((c) => c.status !== 'typical');
  if (outside.length >= 2) {
    out.push({ kind: 'cycles', outside: outside.length, total: cycles.length, longest: Math.max(...cycles.map((c) => c.length)) });
  }

  const sleep = rankPhases(avgs, 'sleep');
  if (sleep.length >= 2) {
    const more = sleep[0];
    const less = sleep[sleep.length - 1];
    const minutes = Math.round(((more.avg - less.avg) * 60) / 5) * 5;
    if (minutes >= 20) out.push({ kind: 'sleep', less: less.phase, more: more.phase, minutes });
  }

  return out.slice(0, 3);
}

export function median(values: number[]): number | null {
  if (!values.length) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}
