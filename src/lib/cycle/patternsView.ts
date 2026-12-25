/** Pure geometry and grouping behind the drawings on the "Patrones" page. */
import { daysBetween, parseLocalDate } from './cycleEngine';
import { cyclePairs, type Pregnancy } from './pregnancy';
import { cycleStatus, median, type CycleStatus, type PatternDay, type PhaseKey, type SymptomStat } from './patterns';

/** How much of a petal is filled. A low average still leaves enough color to tell the phase. */
export function petalScale(value: number | null, max: number): number {
  if (value === null || max <= 0) return 0;
  return 0.36 + 0.64 * Math.min(1, Math.max(0, value / max));
}

export interface PhaseRun { phase: PhaseKey | null; from: number; to: number }

/** Consecutive days in the same phase, as index ranges (both ends included). */
export function phaseRuns(days: Pick<PatternDay, 'phase'>[]): PhaseRun[] {
  const runs: PhaseRun[] = [];
  days.forEach((d, i) => {
    const last = runs[runs.length - 1];
    if (last && last.phase === d.phase) last.to = i;
    else runs.push({ phase: d.phase, from: i, to: i });
  });
  return runs;
}

/** Splits logged day indexes into stretches: a longer gap than `maxGap` days is not joined by a line. */
export function joinedStretches(indexes: number[], maxGap = 3): number[][] {
  const out: number[][] = [];
  for (const i of indexes) {
    const last = out[out.length - 1];
    if (last && i - last[last.length - 1] <= maxGap) last.push(i);
    else out.push([i]);
  }
  return out;
}

/** Days with a symptom at a minimum intensity. 0 also counts entries saved without an intensity. */
export function daysAtLeast(s: Pick<SymptomStat, 'days' | 'bySeverity'>, min: number): number {
  if (min <= 0) return s.days;
  return ([1, 2, 3] as const).reduce((sum, level) => sum + (level >= min ? s.bySeverity[level] : 0), 0);
}

export interface CycleInterval {
  start: string;
  /** Start of the following period. */
  next: string;
  length: number;
  status: CycleStatus;
  /** Bleeding days; null when the end of the period was not logged. */
  bleedDays: number | null;
  /** False for gaps too short or too long to be one cycle: shown, but left out of the median. */
  counted: boolean;
}

const MIN_COUNTED = 15;
const MAX_COUNTED = 120;

/** Latest intervals between periods, oldest first. Same limits as `cyclesFromStarts` for the ones that count. */
export function cycleIntervals(periods: { start_date: string; end_date: string | null }[], pregnancies: Pregnancy[] = [], max = 7): CycleInterval[] {
  const ends = new Map(periods.map((p) => [p.start_date.slice(0, 10), p.end_date?.slice(0, 10) ?? null]));
  const out: CycleInterval[] = [];
  for (const [a, b] of cyclePairs(periods.map((p) => p.start_date), pregnancies)) {
    const start = a.slice(0, 10), next = b.slice(0, 10);
    const length = daysBetween(parseLocalDate(start), parseLocalDate(next));
    if (length < 1) continue;
    const end = ends.get(start);
    const bleed = end ? daysBetween(parseLocalDate(start), parseLocalDate(end)) + 1 : null;
    out.push({
      start, next, length, status: cycleStatus(length),
      bleedDays: bleed === null ? null : Math.min(length, Math.max(1, bleed)),
      counted: length >= MIN_COUNTED && length <= MAX_COUNTED,
    });
  }
  return out.slice(-max);
}

export function cycleSummary(intervals: CycleInterval[]) {
  const counted = intervals.filter((c) => c.counted);
  const lengths = counted.map((c) => c.length);
  return {
    median: median(lengths),
    shortest: lengths.length ? Math.min(...lengths) : null,
    longest: lengths.length ? Math.max(...lengths) : null,
    typical: counted.filter((c) => c.status === 'typical').length,
    total: counted.length,
  };
}

/** Energy by cycle day for one interval. */
export function energyCurve(interval: Pick<CycleInterval, 'start' | 'next'>, logs: { date: string; energy_level?: number | null }[]) {
  return logs
    .flatMap((l) => {
      const iso = l.date.slice(0, 10);
      if (typeof l.energy_level !== 'number' || !Number.isFinite(l.energy_level) || iso < interval.start || iso >= interval.next) return [];
      return [{ day: daysBetween(parseLocalDate(interval.start), parseLocalDate(iso)) + 1, value: Math.min(10, Math.max(1, l.energy_level)) }];
    })
    .sort((a, b) => a.day - b.day);
}

/**
 * Moves markers apart just enough to stay reachable. `positions` go from left to right, in px;
 * the result keeps their order and stays inside the line while they fit.
 */
export function spreadPositions(positions: number[], width: number, gap: number, pad: number): number[] {
  const out = [...positions];
  let limit = width - pad;
  for (let i = out.length - 1; i >= 0; i--) {
    out[i] = Math.min(limit, out[i]);
    limit = out[i] - gap;
  }
  let floor = pad;
  for (let i = 0; i < out.length; i++) {
    out[i] = Math.max(floor, out[i]);
    floor = out[i] + gap;
  }
  return out;
}

const polar = (r: number, degrees: number, cx: number, cy: number) => {
  const a = (degrees * Math.PI) / 180;
  return `${(cx + r * Math.cos(a)).toFixed(1)} ${(cy + r * Math.sin(a)).toFixed(1)}`;
};

/** Angle of a cycle day on the 270° dial, starting at the bottom left. */
export const dialAngle = (day: number, max: number) => 135 + (day / max) * 270;
export const dialPoint = (r: number, day: number, max: number, cx = 130, cy = 122) => polar(r, dialAngle(day, max), cx, cy).split(' ').map(Number) as [number, number];

/** Arc between two cycle days on the dial. */
export function dialArc(r: number, from: number, to: number, max: number, cx = 130, cy = 122): string {
  const a = dialAngle(from, max), b = dialAngle(to, max);
  return `M${polar(r, a, cx, cy)}A${r} ${r} 0 ${b - a > 180 ? 1 : 0} 1 ${polar(r, b, cx, cy)}`;
}

/** Closed ring sector between two radii, for the usual range behind the arcs. */
export function dialSector(inner: number, outer: number, from: number, to: number, max: number, cx = 130, cy = 122): string {
  const a = dialAngle(from, max), b = dialAngle(to, max);
  const large = b - a > 180 ? 1 : 0;
  return `M${polar(outer, a, cx, cy)}A${outer} ${outer} 0 ${large} 1 ${polar(outer, b, cx, cy)}L${polar(inner, b, cx, cy)}A${inner} ${inner} 0 ${large} 0 ${polar(inner, a, cx, cy)}Z`;
}
