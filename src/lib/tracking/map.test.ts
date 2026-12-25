import { describe, expect, it } from 'vitest';
import { buildTrackingMap, recordedDates, type TrackingRecords } from './map';
import type { CustomTracking } from './types';
import { computeTrackingWindow } from './window';

const EMPTY: TrackingRecords = {
  symptomEntries: [], dailyLogs: [], workoutDates: [], mealDates: [], photoDates: [], medicationLogs: [], sideEffects: [], bleedingDates: [],
};
const tracking = (over: Partial<CustomTracking>): CustomTracking => ({
  id: 't', templateId: 'custom', title: 'T', symptomKeys: ['fatigue'], dataSources: ['symptoms'],
  durationValue: 5, durationUnit: 'days', startDate: '2026-12-01', status: 'active', createdAt: '2026-12-01T00:00:00Z', ...over,
});

describe('recordedDates', () => {
  it('counts only what the tracking observes, and "none" as an entry', () => {
    const records: TrackingRecords = {
      ...EMPTY,
      symptomEntries: [
        { date: '2026-12-01', symptom_scores: { fatigue: 0 } },
        { date: '2026-12-02', symptom_scores: { acne: 3 } },
      ],
      dailyLogs: [{ date: '2026-12-03', sleep_hours: 7, energy_level: null }],
      medicationLogs: [{ date: '2026-12-04', taken: false }],
    };
    expect([...recordedDates(tracking({}), records)]).toEqual(['2026-12-01']);
    expect([...recordedDates(tracking({ dataSources: ['sleep', 'medications'] }), records)]).toEqual(['2026-12-03']);
  });
});

describe('buildTrackingMap', () => {
  it('marks past, current and future days', () => {
    const t = tracking({});
    const map = buildTrackingMap(t, computeTrackingWindow(t, '2026-12-03'), new Set(['2026-12-01', '2026-12-05']), [], 28);
    expect(map.cells).toEqual([
      { recorded: true, state: 'past' }, { recorded: false, state: 'past' }, { recorded: false, state: 'current' },
      { recorded: false, state: 'future' }, { recorded: false, state: 'future' },
    ]);
  });

  it('has no current cell once finished early', () => {
    const t = tracking({ status: 'completed', completedAt: '2026-12-03' });
    const map = buildTrackingMap(t, computeTrackingWindow(t, '2026-12-10'), new Set(), [], 28);
    expect(map.cells.map((c) => c.state)).toEqual(['past', 'past', 'past', 'future', 'future']);
  });

  it('counts recorded days per week', () => {
    const t = tracking({ durationUnit: 'weeks', durationValue: 3 });
    const map = buildTrackingMap(t, computeTrackingWindow(t, '2026-12-09'), new Set(['2026-12-01', '2026-12-07', '2026-12-08']), [], 28);
    expect(map.cells).toEqual([{ recorded: 2, state: 'past' }, { recorded: 1, state: 'current' }, { recorded: 0, state: 'future' }]);
  });

  it('measures each cycle from its period, and waits for the first one', () => {
    const t = tracking({ durationUnit: 'cycles', durationValue: 3, startDate: '2026-10-01' });
    const periods = [{ start_date: '2026-11-03', end_date: null }, { start_date: '2026-10-04', end_date: '2026-10-08' }, { start_date: '2026-09-01', end_date: null }];
    const map = buildTrackingMap(t, computeTrackingWindow(t, '2026-11-12', periods.map((p) => p.start_date), 30), new Set(), periods, 30);
    expect(map.cells).toEqual([
      { days: 30, expected: 30, periodDays: 5, state: 'past' },
      { days: 10, expected: 30, periodDays: 1, state: 'current' },
      { days: 0, expected: 30, periodDays: 0, state: 'future' },
    ]);
    const waiting = buildTrackingMap(t, computeTrackingWindow(t, '2026-10-02', [], 30), new Set(), [], 30);
    expect(waiting.cells.every((c) => c.state === 'future')).toBe(true);
  });
});
