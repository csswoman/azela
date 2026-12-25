import { describe, expect, it } from 'vitest';
import {
  cycleIntervals, cycleSummary, daysAtLeast, dialArc, energyCurve, joinedStretches, petalScale, phaseRuns, spreadPositions,
} from './patternsView';

const periods = [
  { start_date: '2025-09-01', end_date: '2025-09-05' },
  { start_date: '2025-11-03', end_date: null },
  { start_date: '2026-03-09', end_date: '2026-03-13' },
  { start_date: '2026-04-15', end_date: '2026-04-19' },
];

describe('petalScale', () => {
  it('leaves empty phases empty and keeps low averages visible', () => {
    expect(petalScale(null, 10)).toBe(0);
    expect(petalScale(0, 10)).toBeCloseTo(0.36);
    expect(petalScale(10, 10)).toBe(1);
    expect(petalScale(14, 12)).toBe(1);
  });
});

describe('phaseRuns and joinedStretches', () => {
  it('groups consecutive days by phase, including days without one', () => {
    const days = [null, null, 'menstrual', 'menstrual', 'follicular'].map((phase) => ({ phase: phase as 'menstrual' | null }));
    expect(phaseRuns(days)).toEqual([
      { phase: null, from: 0, to: 1 }, { phase: 'menstrual', from: 2, to: 3 }, { phase: 'follicular', from: 4, to: 4 },
    ]);
    expect(phaseRuns([])).toEqual([]);
  });
  it('breaks the line after a gap', () => {
    expect(joinedStretches([0, 1, 4, 9])).toEqual([[0, 1, 4], [9]]);
  });
});

describe('daysAtLeast', () => {
  it('counts unrated entries only without a filter', () => {
    const s = { days: 7, bySeverity: { 0: 1, 1: 3, 2: 2, 3: 1 } };
    expect([0, 1, 2, 3].map((m) => daysAtLeast(s, m))).toEqual([7, 6, 3, 1]);
  });
});

describe('cycleIntervals', () => {
  it('keeps implausible gaps visible but out of the summary', () => {
    const cycles = cycleIntervals(periods);
    expect(cycles.map((c) => [c.length, c.counted, c.bleedDays])).toEqual([[63, true, 5], [126, false, null], [37, true, 5]]);
    expect(cycleSummary(cycles)).toEqual({ median: 50, shortest: 37, longest: 63, typical: 0, total: 2 });
  });
  it('has no summary without cycles', () => {
    expect(cycleSummary(cycleIntervals(periods.slice(0, 1)))).toEqual({ median: null, shortest: null, longest: null, typical: 0, total: 0 });
  });
});

describe('energyCurve', () => {
  it('aligns days to the start of the cycle and leaves out the next one', () => {
    const logs = [
      { date: '2026-04-15', energy_level: 9 }, { date: '2026-03-12', energy_level: 4 },
      { date: '2026-03-09', energy_level: 6 }, { date: '2026-03-10', energy_level: null },
    ];
    expect(energyCurve({ start: '2026-03-09', next: '2026-04-15' }, logs)).toEqual([{ day: 1, value: 6 }, { day: 4, value: 4 }]);
  });
});

describe('spreadPositions', () => {
  it('separates close markers and keeps the order inside the line', () => {
    expect(spreadPositions([100, 105, 300], 320, 60, 20)).toEqual([45, 105, 300]);
    expect(spreadPositions([10, 12, 14], 320, 60, 20)).toEqual([20, 80, 140]);
    expect(spreadPositions([318, 320], 320, 60, 20)).toEqual([240, 300]);
  });
  it('leaves markers alone when there is room', () => {
    expect(spreadPositions([50, 200], 320, 60, 20)).toEqual([50, 200]);
  });
});

describe('dialArc', () => {
  it('uses the large arc past half a turn', () => {
    expect(dialArc(100, 0, 30, 30)).toContain('A100 100 0 1 1');
    expect(dialArc(100, 0, 10, 30)).toContain('A100 100 0 0 1');
  });
});
