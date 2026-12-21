import { describe, expect, it } from 'vitest';
import { buildLastCycleSummary } from './lastCycleSummary';
import {
  buildReliefLibrary,
  isEpisodePending,
  sanitizePainReliefEpisodes,
  summarizeActivityImpact,
  type PainReliefEpisode,
} from './painRelief';

describe('Phase 4 · Mi último ciclo', () => {
  it('never presents an open cycle as completed when only one period exists', () => {
    const res = buildLastCycleSummary({
      periods: [{ start_date: '2026-12-01', end_date: '2026-12-05' }],
      signs: [{ date: '2026-12-02', pain: 6 }],
      dailyLogs: [],
      todayIso: '2026-12-21',
      lang: 'es',
    });

    expect(res.closedCycle).toBeNull();
    expect(res.openCycle).toEqual({ startDate: '2026-12-01', dayCount: 21, isOpen: true });
    expect(res.comparison).toBeNull();
    expect(res.patterns).toEqual([]);
  });

  it('summarizes a closed cycle with pain, interference, mood, energy, sleep, symptoms, and compares against prior closed cycles', () => {
    const res = buildLastCycleSummary({
      periods: [
        { start_date: '2026-10-01', end_date: '2026-10-04' }, // 30d closed cycle
        { start_date: '2026-10-31', end_date: '2026-11-05' }, // 35d closed cycle (latest closed)
        { start_date: '2026-12-05', end_date: '2026-12-09' }, // open cycle
      ],
      signs: [
        { date: '2026-10-02', pain: 4 },
        { date: '2026-11-01', pain: 7 },
        { date: '2026-11-02', pain: 5 },
        { date: '2026-12-06', pain: 9 }, // inside open cycle: must NOT leak into closedCycle
      ],
      dailyLogs: [
        { date: '2026-10-02', mood: 'Good', energy_level: 4, sleep_hours: 8, symptoms: ['fatigue'] },
        { date: '2026-11-01', mood: 'Rough', energy_level: 2, sleep_hours: 6, symptoms: ['fatigue', 'bloating'] },
        { date: '2026-11-02', mood: 'Rough', energy_level: 3, sleep_hours: 7, symptoms: ['fatigue'] },
      ],
      symptomEntries: [
        { date: '2026-11-03', bloating: 2, acne: 0 },
      ],
      symptomDetails: {
        '2026-11-01': { fatigue: { interference: 3 } },
        '2026-11-02': { bloating: { interference: 1 } },
      },
      todayIso: '2026-12-21',
      lang: 'es',
    });

    expect(res.openCycle?.startDate).toBe('2026-12-05');
    expect(res.closedCycle).not.toBeNull();
    const c = res.closedCycle!;
    expect(c.startDate).toBe('2026-10-31');
    expect(c.endDate).toBe('2026-12-04');
    expect(c.lengthDays).toBe(35);
    expect(c.bleedingDays).toBe(6);
    expect(c.pain).toEqual({ max: 7, avg: 6, evaluatedDays: 2 });
    expect(c.interference).toEqual({ max: 3, avg: 2, evaluatedDays: 2, highDays: 1 });
    expect(c.mood).toEqual({ topMood: 'Rough', evaluatedDays: 2 });
    expect(c.energy).toEqual({ avg: 2.5, evaluatedDays: 2 });
    expect(c.sleep).toEqual({ avg: 6.5, evaluatedDays: 2 });
    expect(c.topSymptoms[0]?.key).toBe('fatigue');

    expect(res.comparison?.comparableCount).toBe(1);
    expect(res.comparison?.lengthDelta).toBe(5);
    expect(res.comparison?.painMaxDelta).toBe(3);
    expect(res.comparison?.bleedingDaysDelta).toBe(2);
    expect(res.patterns.some((p) => p.category === 'duration')).toBe(true);
    expect(res.patterns.some((p) => p.category === 'pain')).toBe(true);
    expect(res.patterns.some((p) => p.category === 'interference')).toBe(true);
  });

  it('recalculates cleanly when period dates are edited and works without SOMP symptom entries', () => {
    const baseLogs = [
      { date: '2026-11-02', mood: 'Okay', energy_level: 3, sleep_hours: 7, symptoms: ['headache'] },
    ];
    const before = buildLastCycleSummary({
      periods: [
        { start_date: '2026-11-01', end_date: '2026-11-05' },
        { start_date: '2026-12-01', end_date: null },
      ],
      signs: [],
      dailyLogs: baseLogs,
      lang: 'es',
    });
    const after = buildLastCycleSummary({
      periods: [
        { start_date: '2026-11-01', end_date: '2026-11-04' },
        { start_date: '2026-11-29', end_date: null },
      ],
      signs: [],
      dailyLogs: baseLogs,
      lang: 'es',
    });

    expect(before.closedCycle?.lengthDays).toBe(30);
    expect(after.closedCycle?.lengthDays).toBe(28);
    expect(after.closedCycle?.bleedingDays).toBe(4);
    expect(after.closedCycle?.topSymptoms[0]?.key).toBe('headache');
  });
});

describe('Phase 4 · Qué me ayuda y biblioteca personal de alivio', () => {
  const episodes: PainReliefEpisode[] = [
    {
      id: 'e1',
      date: '2026-12-01',
      initialPain: 7,
      interference: 2,
      measures: ['heat', 'rest'],
      timing: 'onset',
      perceivedRelief: 'a_lot',
      afterPain: 3,
      createdAt: '2026-12-01T10:00:00Z',
    },
    {
      id: 'e2',
      date: '2026-12-02',
      initialPain: 6,
      interference: 3,
      measures: ['heat'],
      timing: 'during',
      perceivedRelief: null,
      afterPain: null,
      createdAt: '2026-12-02T10:00:00Z',
    },
    {
      id: 'e3',
      date: '2026-12-03',
      initialPain: 5,
      measures: ['stretching', 'other'],
      otherNote: 'Té de jengibre',
      timing: 'during',
      perceivedRelief: 'none',
      afterPain: 5,
      createdAt: '2026-12-03T10:00:00Z',
    },
  ];

  it('marks episodes without follow-up response as pending and excludes them from evaluated denominator', () => {
    expect(isEpisodePending(episodes[0])).toBe(false);
    expect(isEpisodePending(episodes[1])).toBe(true);
    expect(isEpisodePending(episodes[2])).toBe(false);

    const lib = buildReliefLibrary(episodes);
    expect(lib.totalEpisodes).toBe(3);
    expect(lib.respondedEpisodes).toBe(2);
    expect(lib.pendingEpisodes).toBe(1);
    expect(lib.combinedEpisodes).toBe(2);

    const heat = lib.byMeasure.find((m) => m.measure === 'heat')!;
    expect(heat.occasions).toBe(2);
    expect(heat.respondedCount).toBe(1);
    expect(heat.pendingCount).toBe(1);
    expect(heat.helpfulCount).toBe(1);
    expect(heat.combinedCount).toBe(1);
    expect(heat.avgPainDrop).toBe(4);

    expect(lib.combinations).toHaveLength(2);
    expect(lib.combinations.some((c) => c.key === 'heat+rest')).toBe(true);
  });

  it('sanitizes invalid persisted entries and summarizes activity impact for visit preparation', () => {
    const cleaned = sanitizePainReliefEpisodes([
      episodes[0],
      { id: 'bad-no-measures', date: '2026-12-01', initialPain: 5, measures: [], timing: 'during' },
      { id: 'bad-date', date: 'not-a-date', initialPain: 5, measures: ['heat'], timing: 'during' },
    ]);
    expect(cleaned).toHaveLength(1);

    const impact = summarizeActivityImpact(
      episodes,
      { '2026-12-10': { bloating: { interference: 2 } } },
      'es',
    );
    expect(impact.highInterferenceDays).toBe(3);
    expect(impact.evaluatedDays).toBe(3);
    expect(impact.pendingCount).toBe(1);
    expect(impact.topMeasure).toBe('heat');
    expect(impact.visitQuestion).toContain('3 días');
  });
});
