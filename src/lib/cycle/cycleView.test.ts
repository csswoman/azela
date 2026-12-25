import { describe, expect, it } from 'vitest';
import { cycleArc, jumpScale, middleOf, possiblePeriodDays } from './cycleView';
import { buildLastCycleSummary } from './lastCycleSummary';
import { toISODate } from './cycleEngine';

describe('cycleArc', () => {
  it('joins the phases without gaps up to the earliest next period', () => {
    const { phases, window } = cycleArc({ periodLength: 5, ovulationDay: 14, shortestExpected: 26, longestExpected: 30 });
    expect(phases).toEqual([
      { phase: 'menstrual', from: 0, to: 5 },
      { phase: 'follicular', from: 5, to: 13 },
      { phase: 'ovulation', from: 13, to: 15 },
      { phase: 'luteal', from: 15, to: 26 },
    ]);
    expect(window).toEqual({ from: 26, to: 30 });
  });
  it('never draws the period window over the estimated ovulation', () => {
    const { phases, window } = cycleArc({ periodLength: 5, ovulationDay: 30, shortestExpected: 24, longestExpected: 76 });
    expect(phases.map((p) => p.phase)).toEqual(['menstrual', 'follicular', 'ovulation']);
    expect(window).toEqual({ from: 31, to: 76 });
  });
});

describe('possiblePeriodDays', () => {
  const next = { periodEarliest: new Date(2026, 0, 10), periodLatest: new Date(2026, 0, 13) };
  it('starts today when the range is already open', () => {
    expect(possiblePeriodDays(next, new Date(2026, 0, 12))).toEqual(['2026-01-12', '2026-01-13']);
    expect(possiblePeriodDays(next, new Date(2026, 0, 1))).toHaveLength(4);
  });
  it('is empty when the period is late or there is no projection', () => {
    expect(possiblePeriodDays(next, new Date(2026, 0, 14))).toEqual([]);
    expect(possiblePeriodDays(null, new Date())).toEqual([]);
  });
});

it('jumpScale keeps small jumps readable and never passes the full size', () => {
  expect(jumpScale(0, 40)).toBe(0.4);
  expect(jumpScale(40, 40)).toBe(1);
  expect(jumpScale(20, 40)).toBeCloseTo(0.707, 2);
});

it('middleOf lands halfway through the cycle', () => {
  expect(toISODate(middleOf('2026-01-01', 60))).toBe('2026-01-31');
});

describe('buildLastCycleSummary with a pregnancy', () => {
  const periods = ['2025-01-01', '2025-01-30', '2025-12-01'].map((start_date) => ({ start_date, end_date: null }));
  const base = { periods, signs: [], dailyLogs: [], todayIso: '2025-12-20', lang: 'es' as const };
  it('does not present the months of a pregnancy as a cycle', () => {
    const { closedCycle } = buildLastCycleSummary({ ...base, pregnancies: [{ id: 'p', start_date: '2025-02-20', end_date: '2025-11-01' } as never] });
    expect(closedCycle?.lengthDays).toBe(29);
  });
  it('keeps every interval when there is none', () => {
    expect(buildLastCycleSummary(base).closedCycle?.lengthDays).toBe(305);
  });
});
