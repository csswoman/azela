/** Pure geometry and grouping behind the drawings on the "Ciclo" page. */
import { addDays, parseLocalDate, toISODate, type CycleEstimate, type CycleProjection } from './cycleEngine';
import type { PhaseKey } from './patterns';

export interface ArcPhase {
  phase: PhaseKey;
  /** Stretch of the dial, counted in days already finished (0 is the start of day 1). */
  from: number;
  to: number;
}

type ArcEstimate = Pick<CycleEstimate, 'periodLength' | 'ovulationDay' | 'shortestExpected' | 'longestExpected'>;

/**
 * Phases on the cycle dial, up to the day the next period could start. Same limits as `phaseLocator`.
 * `window` is the stretch in which that period may arrive.
 */
export function cycleArc(estimate: ArcEstimate): { phases: ArcPhase[]; window: { from: number; to: number } } {
  const { periodLength, ovulationDay, shortestExpected, longestExpected } = estimate;
  const bleed = Math.max(1, Math.min(periodLength, ovulationDay - 1));
  const ovulationEnd = ovulationDay + 1;
  // With very variable cycles the earliest date can fall before the estimated ovulation.
  const from = Math.max(shortestExpected, ovulationEnd);
  const phases: ArcPhase[] = [
    { phase: 'menstrual', from: 0, to: bleed },
    { phase: 'follicular', from: bleed, to: ovulationDay - 1 },
    { phase: 'ovulation', from: ovulationDay - 1, to: ovulationEnd },
    { phase: 'luteal', from: ovulationEnd, to: from },
  ];
  return { phases: phases.filter((p) => p.to > p.from), window: { from, to: Math.max(from, longestExpected) } };
}

/** Days on which the next period could start, from today on. Empty once the range has passed. */
export function possiblePeriodDays(next: Pick<CycleProjection, 'periodEarliest' | 'periodLatest'> | null | undefined, today: Date): string[] {
  if (!next) return [];
  const out: string[] = [];
  for (let d = next.periodEarliest > today ? next.periodEarliest : today; d <= next.periodLatest; d = addDays(d, 1)) out.push(toISODate(d));
  return out;
}

/** Diameter of a jump between two cycles, 0 to 1. The area follows the days, and small jumps stay readable. */
export function jumpScale(jump: number, largest: number): number {
  return Math.max(0.4, Math.min(1, Math.sqrt(jump / Math.max(1, largest))));
}

/** Middle of a cycle: a good place to look for a period that was not logged. */
export function middleOf(start: string, length: number): Date {
  return addDays(parseLocalDate(start), Math.round(length / 2));
}
