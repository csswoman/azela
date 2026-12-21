import { describe, expect, it } from 'vitest';
import { computeTrackingWindow } from './window';
import { buildTrackingSummary } from './summary';
import { sanitizeTrackingList, type CustomTracking } from './types';

function makeTracking(overrides: Partial<CustomTracking> = {}): CustomTracking {
  return {
    id: 't1',
    templateId: 'fatigue',
    title: 'Cansancio frecuente',
    symptomKeys: ['fatigue'],
    dataSources: ['symptoms', 'energy', 'sleep', 'activity'],
    durationValue: 14,
    durationUnit: 'days',
    startDate: '2026-12-01',
    status: 'active',
    createdAt: '2026-12-01T10:00:00Z',
    ...overrides,
  };
}

describe('computeTrackingWindow', () => {
  it('computes days and weeks windows correctly', () => {
    const win = computeTrackingWindow(makeTracking({ startDate: '2026-12-01', durationValue: 14, durationUnit: 'days' }), '2026-12-07');
    expect(win.endDate).toBe('2026-12-14');
    expect(win.totalDays).toBe(14);
    expect(win.elapsedDays).toBe(7);
    expect(win.remainingDays).toBe(7);
    expect(win.isComplete).toBe(false);

    const done = computeTrackingWindow(makeTracking({ startDate: '2026-12-01', durationValue: 2, durationUnit: 'weeks' }), '2026-12-20');
    expect(done.isComplete).toBe(true);
    expect(done.remainingDays).toBe(0);
    expect(done.effectiveEndDate).toBe('2026-12-14');
  });

  it('tracks cycles based on period starts', () => {
    const t = makeTracking({ durationValue: 2, durationUnit: 'cycles', startDate: '2026-09-01' });
    const inProgress = computeTrackingWindow(t, '2026-10-15', ['2026-09-01', '2026-09-29']);
    expect(inProgress.isComplete).toBe(false);
    expect(inProgress.cyclesStarted).toBe(2);

    const completed = computeTrackingWindow(t, '2026-11-10', ['2026-09-01', '2026-09-29', '2026-10-27']);
    expect(completed.isComplete).toBe(true);
    expect(completed.effectiveEndDate).toBe('2026-10-26');
  });
});

describe('buildTrackingSummary', () => {
  it('requires at least 3 logs per half and never treats missing values as zero', () => {
    const tracking = makeTracking();
    const win = computeTrackingWindow(tracking, '2026-12-14');
    const summary = buildTrackingSummary({
      tracking,
      window: win,
      symptomEntries: [
        { date: '2026-12-01', symptom_scores: { fatigue: 3 } },
        { date: '2026-12-02', symptom_scores: { fatigue: 3 } },
        // Only 2 entries in first half -> insufficient
        { date: '2026-12-10', symptom_scores: { fatigue: 1 } },
        { date: '2026-12-11', symptom_scores: { fatigue: 1 } },
        { date: '2026-12-12', symptom_scores: { fatigue: 1 } },
      ],
      symptomDetails: {},
      dailyLogs: [],
      workoutDates: [],
      mealDates: [],
      photoDates: [],
      medicationLogs: [],
      sideEffects: [],
      bleedingDates: [],
      anchors: [],
      lang: 'es',
      hideNumbers: false,
    });

    expect(summary.evolution[0].direction).toBe('insufficient');
    expect(summary.frequencyAndIntensity[0].measuredDays).toBe(5);
    expect(summary.dataCoverage.find((c) => c.source === 'energy')?.status).toBe('missing');
  });

  it('computes evolution and hides numbers when hideNumbers is enabled', () => {
    const tracking = makeTracking();
    const win = computeTrackingWindow(tracking, '2026-12-14');
    const entries = [
      { date: '2026-12-01', symptom_scores: { fatigue: 3 } },
      { date: '2026-12-02', symptom_scores: { fatigue: 3 } },
      { date: '2026-12-03', symptom_scores: { fatigue: 2 } },
      { date: '2026-12-10', symptom_scores: { fatigue: 1 } },
      { date: '2026-12-11', symptom_scores: { fatigue: 1 } },
      { date: '2026-12-12', symptom_scores: { fatigue: 0 } },
    ];
    const summary = buildTrackingSummary({
      tracking,
      window: win,
      symptomEntries: entries,
      symptomDetails: {},
      dailyLogs: [{ date: '2026-12-01', energy_level: 2, sleep_hours: 6 }],
      workoutDates: ['2026-12-03'],
      mealDates: [],
      photoDates: [],
      medicationLogs: [],
      sideEffects: [],
      bleedingDates: [],
      anchors: [{ id: 'a1', sourceId: 'm1', kind: 'medication', label: 'Metformina', date: '2026-12-04' }],
      lang: 'es',
      hideNumbers: true,
    });

    expect(summary.evolution[0].direction).toBe('lower');
    expect(summary.evolution[0].summaryText).not.toMatch(/\d/);
    expect(summary.frequencyAndIntensity[0].frequencyLabel).not.toMatch(/\d/);
    expect(summary.frequencyAndIntensity[0].intensityLabel).not.toMatch(/\d/);
    expect(summary.coincidingChanges).toHaveLength(1);
    expect(summary.questions.length).toBeGreaterThan(0);
  });

  it('sanitizes persisted tracking lists safely', () => {
    const clean = sanitizeTrackingList([
      null,
      { id: '', title: 'bad' },
      { id: 'ok', title: '  Acné  ', startDate: '2026-12-01', durationValue: 8, durationUnit: 'weeks', dataSources: ['symptoms', 'unknown'] },
    ]);
    expect(clean).toHaveLength(1);
    expect(clean[0].title).toBe('Acné');
    expect(clean[0].dataSources).toEqual(['symptoms']);
  });

  it('phase 1 closure: 7-day window with 2 pain, 1 no pain, 4 unevaluated reports 2 of 3 evaluated days', () => {
    const tracking = makeTracking({
      symptomKeys: ['pelvic_pain'],
      durationValue: 7,
      durationUnit: 'days',
      startDate: '2026-12-01',
    });
    const win = computeTrackingWindow(tracking, '2026-12-07');
    const summary = buildTrackingSummary({
      tracking,
      window: win,
      symptomEntries: [
        { date: '2026-12-01', symptom_scores: { pelvic_pain: 2 } },
        { date: '2026-12-02', symptom_scores: { pelvic_pain: 1 } },
        { date: '2026-12-03', symptom_scores: { pelvic_pain: 0 } },
        // Days 04..07 have no evaluation for pelvic_pain
        { date: '2026-12-04', symptom_scores: {} },
      ],
      symptomDetails: {},
      dailyLogs: [],
      workoutDates: [],
      mealDates: [],
      photoDates: [],
      medicationLogs: [],
      sideEffects: [],
      bleedingDates: [],
      anchors: [],
      lang: 'es',
      hideNumbers: false,
    });
    expect(summary.frequencyAndIntensity[0]).toMatchObject({
      presentDays: 2,
      measuredDays: 3,
      frequencyLabel: '2 de 3 días evaluados',
    });

    const empty = buildTrackingSummary({
      tracking,
      window: win,
      symptomEntries: [],
      symptomDetails: {},
      dailyLogs: [],
      workoutDates: [],
      mealDates: [],
      photoDates: [],
      medicationLogs: [],
      sideEffects: [],
      bleedingDates: [],
      anchors: [],
      lang: 'es',
      hideNumbers: false,
    });
    expect(empty.frequencyAndIntensity[0].frequencyLabel).toBe('Sin registros');
  });
});
