import { shiftDate, validDate } from '@/lib/pmos/treatmentComparison';
import type { CustomTracking } from './types';

export interface TrackingWindow {
  startDate: string;
  /** Target end date for days/weeks, or today / completed cycle end date for cycles. */
  endDate: string;
  /** Actual upper bound to inspect data (capped at today). */
  effectiveEndDate: string;
  totalDays: number;
  elapsedDays: number;
  remainingDays: number;
  cyclesStarted: number;
  isComplete: boolean;
  progressRatio: number; // 0..1
}

export function diffDaysInclusive(start: string, end: string): number {
  if (!validDate(start) || !validDate(end) || end < start) return 0;
  const a = Date.parse(`${start}T12:00:00Z`);
  const b = Date.parse(`${end}T12:00:00Z`);
  return Math.floor((b - a) / 86_400_000) + 1;
}

/**
 * Computes the date window and completion state for a tracking period.
 * For `cycles`, completion requires `durationValue` period starts recorded after (or on) `startDate`
 * plus the end of the last cycle (i.e., `durationValue + 1` period starts, or manual completion).
 */
export function computeTrackingWindow(
  tracking: Pick<CustomTracking, 'startDate' | 'durationValue' | 'durationUnit' | 'status' | 'completedAt'>,
  today: string,
  periodStarts: string[] = [],
  averageCycleLength = 28,
): TrackingWindow {
  const safeStart = validDate(tracking.startDate) ? tracking.startDate : today;
  const safeToday = validDate(today) ? today : safeStart;
  const safeLength = Math.max(21, Math.min(90, Math.round(averageCycleLength) || 28));

  if (tracking.durationUnit === 'cycles') {
    const startsInWindow = Array.from(
      new Set(periodStarts.filter((d) => validDate(d) && d >= safeStart && d <= safeToday)),
    ).sort();
    const targetCycles = Math.max(1, tracking.durationValue);
    const completedByCycles = startsInWindow.length >= targetCycles + 1;
    const isComplete = tracking.status === 'completed' || tracking.status === 'archived' || completedByCycles;
    const estimatedTotalDays = targetCycles * safeLength;
    const endDate = tracking.completedAt && validDate(tracking.completedAt)
      ? tracking.completedAt
      : completedByCycles
        ? shiftDate(startsInWindow[targetCycles], -1)
        : shiftDate(safeStart, estimatedTotalDays - 1);
    const effectiveEndDate = isComplete
      ? (endDate < safeToday ? endDate : safeToday)
      : safeToday < safeStart
        ? safeStart
        : safeToday;
    const totalDays = Math.max(1, diffDaysInclusive(safeStart, endDate));
    const elapsedDays = safeToday < safeStart ? 0 : Math.min(totalDays, diffDaysInclusive(safeStart, effectiveEndDate));
    const remainingDays = isComplete ? 0 : Math.max(0, totalDays - elapsedDays);
    const cycleProgress = Math.min(1, startsInWindow.length / targetCycles);
    const progressRatio = isComplete ? 1 : Math.max(cycleProgress, Math.min(0.95, elapsedDays / totalDays));

    return {
      startDate: safeStart,
      endDate,
      effectiveEndDate,
      totalDays,
      elapsedDays,
      remainingDays,
      cyclesStarted: Math.min(targetCycles, startsInWindow.length),
      isComplete,
      progressRatio,
    };
  }

  const totalDays =
    tracking.durationUnit === 'weeks'
      ? Math.max(1, tracking.durationValue * 7)
      : Math.max(1, tracking.durationValue);
  const targetEnd = shiftDate(safeStart, totalDays - 1);
  const endDate = tracking.completedAt && validDate(tracking.completedAt) && tracking.completedAt < targetEnd
    ? tracking.completedAt
    : targetEnd;
  const elapsedDays = safeToday < safeStart ? 0 : Math.min(totalDays, diffDaysInclusive(safeStart, safeToday));
  const isComplete =
    tracking.status === 'completed' ||
    tracking.status === 'archived' ||
    safeToday >= targetEnd;
  const effectiveEndDate =
    safeToday < safeStart
      ? safeStart
      : endDate < safeToday
        ? endDate
        : safeToday;
  const remainingDays = isComplete ? 0 : Math.max(0, totalDays - elapsedDays);

  return {
    startDate: safeStart,
    endDate,
    effectiveEndDate,
    totalDays,
    elapsedDays,
    remainingDays,
    cyclesStarted: 0,
    isComplete,
    progressRatio: isComplete ? 1 : Math.min(1, elapsedDays / totalDays),
  };
}
