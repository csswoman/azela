import { describe, expect, it } from 'vitest';
import {
  resolveRecurringSymptoms,
  sanitizeAnticipationFeedback,
} from './premenstrual';
import {
  buildMenstrualPrepNotice,
  DEFAULT_MENSTRUAL_PREP_CONFIG,
  sanitizeMenstrualPrepConfig,
} from './menstrualPrep';
import { eventsInRange, sanitizeLifeEvents } from './lifeEvents';
import {
  changeHormonalMethod,
  sanitizeHormonalRecords,
  shouldSuppressPhaseEstimates,
  type HormonalRecord,
} from '@/lib/medications/hormonal';
import {
  buildPrivateWellbeingVisitSummary,
  sanitizeWellbeingEntries,
} from './emotionalWellbeing';
import { shouldSuggestDifficultDay } from '@/lib/today/difficultDayMode';

describe('Fase 5 · Síntomas habituales multiventana', () => {
  const starts = ['2026-07-01', '2026-07-29', '2026-08-26'];

  it('detects recurring symptoms across menstrual, follicular, midcycle, and premenstrual windows with denominators', () => {
    const logs = [
      // Premenstrual
      { date: '2026-06-28', symptoms: ['Bloating'] },
      { date: '2026-07-26', symptoms: ['Bloating'] },
      // Menstrual (days 1-5)
      { date: '2026-07-02', symptoms: ['Mild Cramps'] },
      { date: '2026-07-30', symptoms: ['Mild Cramps'] },
      { date: '2026-08-27', symptoms: ['Fatigue'] }, // only 1 cycle: must not surface
      // Midcycle (days 13-17)
      { date: '2026-07-14', symptoms: ['Headache'] },
      { date: '2026-08-11', symptoms: ['Headache'] },
    ];

    const res = resolveRecurringSymptoms({ logs, periodStarts: starts, recent: 3 });

    expect(res.byWindow.premenstrual.cyclesChecked).toBe(2);
    expect(res.byWindow.premenstrual.items[0]).toMatchObject({ key: 'Bloating', cycles: 2, cyclesChecked: 2, active: true });

    expect(res.byWindow.menstrual.cyclesChecked).toBe(3);
    expect(res.byWindow.menstrual.items.map((i) => i.key)).toEqual(['Mild Cramps']);

    expect(res.byWindow.midcycle.cyclesChecked).toBe(2);
    expect(res.byWindow.midcycle.items[0]).toMatchObject({ key: 'Headache', cycles: 2, cyclesChecked: 2 });
  });

  it('withdraws anticipation when "not_this_time" drops backing below threshold or when dismissed', () => {
    const logs = [
      { date: '2026-06-28', symptoms: ['Bloating'] },
      { date: '2026-07-26', symptoms: ['Bloating'] },
      { date: '2026-07-02', symptoms: ['Mild Cramps'] },
      { date: '2026-07-30', symptoms: ['Mild Cramps'] },
    ];
    const feedback = sanitizeAnticipationFeedback([
      { key: 'Bloating', window: 'premenstrual', status: 'not_this_time', cycleStart: '2026-08-26' },
      { key: 'Mild Cramps', window: 'menstrual', status: 'dismissed' },
    ]);

    const res = resolveRecurringSymptoms({
      logs,
      periodStarts: starts,
      feedback,
      currentCycleStart: '2026-08-26',
    });
    expect(res.items).toEqual([]);
  });
});

describe('Fase 5 · Preparación menstrual', () => {
  it('omits exact dates when interval is uncertain or irregular', () => {
    const notice = buildMenstrualPrepNotice({
      config: { ...DEFAULT_MENSTRUAL_PREP_CONFIG, products: ['cup'], upcomingCommitments: 'Viaje' },
      estimate: { irregular: true, confidence: 'low', shortestExpected: 26, longestExpected: 42, lengths: [28, 40] },
      daysToPeriod: 3,
      previousSymptoms: ['Fatiga'],
      reliefResources: ['Calor'],
      lang: 'es',
    });
    expect(notice.show).toBe(true);
    expect(notice.uncertainInterval).toBe(true);
    expect(notice.timingNote).not.toContain('3 días');
    expect(notice.products).toEqual(['cup']);
    expect(notice.upcomingCommitments).toBe('Viaje');
  });

  it('hides notice when disabled, paused, hormonally suppressed, or far from reliable window', () => {
    const regular = { irregular: false, confidence: 'high' as const, shortestExpected: 27, longestExpected: 29, lengths: [28, 28, 28, 28] };
    expect(buildMenstrualPrepNotice({
      config: { ...DEFAULT_MENSTRUAL_PREP_CONFIG, enabled: false },
      estimate: regular,
      daysToPeriod: 2,
      lang: 'es',
    }).show).toBe(false);

    expect(buildMenstrualPrepNotice({
      config: DEFAULT_MENSTRUAL_PREP_CONFIG,
      estimate: regular,
      daysToPeriod: 2,
      hormonalSuppressed: true,
      lang: 'es',
    }).show).toBe(false);

    expect(buildMenstrualPrepNotice({
      config: DEFAULT_MENSTRUAL_PREP_CONFIG,
      estimate: regular,
      daysToPeriod: 12,
      lang: 'es',
    }).show).toBe(false);

    expect(sanitizeMenstrualPrepConfig({ daysBefore: 99, products: ['pads', 'invalid'] })).toEqual({
      enabled: true,
      daysBefore: 10,
      products: ['pads'],
      upcomingCommitments: '',
    });
  });
});

describe('Fase 5 · Acontecimientos', () => {
  it('sanitizes invalid entries and filters range overlaps without inferring causality', () => {
    const events = sanitizeLifeEvents([
      { id: '1', date: '2026-11-05', endDate: '2026-11-10', category: 'travel', note: 'Trabajo' },
      { id: '2', date: '2026-12-01', category: 'stress' },
      { id: 'bad', date: 'nope', category: 'travel' },
      { id: 'bad2', date: '2026-11-01', category: 'unknown' },
    ]);
    expect(events).toHaveLength(2);
    const inNov = eventsInRange(events, '2026-11-01', '2026-11-30');
    expect(inNov).toHaveLength(1);
    expect(inNov[0].id).toBe('1');
  });
});

describe('Fase 5 · Anticoncepción hormonal', () => {
  it('handles mid-history method changes while preserving history and suppressing phase estimates', () => {
    const initial: HormonalRecord[] = [
      {
        id: 'hc1',
        method: 'combined_pill',
        startDate: '2026-01-01',
        endDate: null,
        reminderEnabled: true,
        reminderTime: '08:00',
        spottingDates: ['2026-03-10'],
        sideEffects: ['Nausea'],
        changes: [],
        createdAt: '2026-01-01T00:00:00Z',
      },
    ];

    const updated = changeHormonalMethod(initial, 'hc1', 'ring', '2026-06-01', {
      note: 'Cambio acordado',
      newId: 'hc2',
    });

    expect(updated).toHaveLength(2);
    const oldRec = updated.find((r) => r.id === 'hc1')!;
    const newRec = updated.find((r) => r.id === 'hc2')!;
    expect(oldRec.endDate).toBe('2026-05-31');
    expect(oldRec.spottingDates).toEqual(['2026-03-10']);
    expect(newRec.method).toBe('ring');
    expect(newRec.startDate).toBe('2026-06-01');
    expect(newRec.changes[0]).toMatchObject({ fromMethod: 'combined_pill', toMethod: 'ring', date: '2026-06-01' });

    expect(shouldSuppressPhaseEstimates(updated, '2025-12-01').suppressed).toBe(false);
    expect(shouldSuppressPhaseEstimates(updated, '2026-04-15').activeRecord?.id).toBe('hc1');
    expect(shouldSuppressPhaseEstimates(updated, '2026-12-21').activeRecord?.id).toBe('hc2');
    expect(sanitizeHormonalRecords([{ id: 'x', method: 'invalid', startDate: '2026-01-01' }])).toEqual([]);
  });
});

describe('Fase 5 · Bienestar emocional e imagen corporal', () => {
  it('never shares sensitive entries in visit summary unless explicitly opted in', () => {
    const entries = sanitizeWellbeingEntries([
      {
        id: 'w1',
        date: '2026-12-10',
        ratings: { mood: 2, confidence: 3, anxiety: 4 },
        postPeriodEvolution: 'better',
        whatHelped: 'Caminar',
        // includeInVisitSummary omitted -> MUST default to false
      },
      {
        id: 'w2',
        date: '2026-12-15',
        ratings: { mood: 4 },
        whatHelped: 'Dormir bien',
        includeInVisitSummary: true,
      },
    ]);

    expect(entries.find((e) => e.id === 'w1')?.includeInVisitSummary).toBe(false);
    const summary = buildPrivateWellbeingVisitSummary(entries, 'es');
    expect(summary.sharedCount).toBe(1);
    expect(summary.entries[0].id).toBe('w2');
    expect(summary.highlights[0]).toContain('Dormir bien');
  });
});

describe('Fase 5 · Modo de días difíciles', () => {
  it('suggests activation gently only on high discomfort signals', () => {
    expect(shouldSuggestDifficultDay({ pain: 7 })).toBe(true);
    expect(shouldSuggestDifficultDay({ energy: 2, mood: 'Down' })).toBe(true);
    expect(shouldSuggestDifficultDay({ interference: 3 })).toBe(true);
    expect(shouldSuggestDifficultDay({ pain: 3, energy: 4, mood: 'Okay' })).toBe(false);
  });
});
