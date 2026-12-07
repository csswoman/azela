import { describe, expect, it } from 'vitest';
import { compareTreatment, compareTreatmentByPhase, parseComparisonWindow, shiftDate, validDate, type TreatmentAnchor } from './treatmentComparison';
import { scoresFromEntry, validScores } from './symptomCatalog';
import type { PhaseKey } from '@/lib/cycle/patterns';
const anchor: TreatmentAnchor = { id: 'm', sourceId: 'm', kind: 'medication', label: 'Test', date: '2026-11-01' };
const row = (date: string, scores: Record<string, number>) => ({ date, symptom_scores: scores });

describe('symptom recording semantics', () => {
  it('keeps legacy positives and distinguishes default legacy zeroes from explicit ratings', () => {
    expect(scoresFromEntry({ acne: 2, fatigue: 0 })).toEqual({ acne: 2 });
    expect(scoresFromEntry({ acne: 2, symptom_scores: {} })).toEqual({});
    expect(scoresFromEntry({ symptom_scores: { acne: 0, acanthosis: 2 } })).toEqual({ acne: 0, acanthosis: 2 });
  });
  it('rejects unsupported keys, malformed scores and arrays', () => {
    expect(validScores({ acne: 4, fatigue: -1, itching: 1.5, arbitrary: 2, acanthosis: 0 })).toEqual({ acanthosis: 0 });
    expect(validScores(['acne', 1])).toEqual({});
  });
});

describe('treatment comparisons', () => {
  it('uses calendar dates, including leap days', () => {
    expect(shiftDate('2024-03-01', -1)).toBe('2024-02-29');
    expect(validDate('2026-02-30')).toBe(false);
    expect(validDate('2026-11-01')).toBe(true);
  });
  it('requires three actual ratings on each side, preserves zero and excludes missing/future data', () => {
    const entries = [
      row('2026-10-29', { acne: 3 }), row('2026-10-30', { acne: 3 }), row('2026-10-31', { acne: 3 }),
      row('2026-11-01', { acne: 0 }), row('2026-11-02', { acne: 0 }), row('2026-11-03', { acne: 0 }),
      row('2026-11-04', { acanthosis: 2 }), row('2026-11-30', { acne: 3 }),
    ];
    const result = compareTreatment(entries, anchor, [anchor], '2026-11-04')!;
    expect(result.rows.find((r) => r.key === 'acne')).toMatchObject({ before: { n: 3, average: 3 }, after: { n: 3, average: 0 }, delta: -3 });
    expect(result.rows.find((r) => r.key === 'acanthosis')).toMatchObject({ before: { n: 0, average: null }, after: { n: 1, average: 2 }, delta: null });
    expect(result.afterEnd).toBe('2026-11-04');
  });
  it('assigns the anchor day to after, includes window boundaries and deduplicates dates', () => {
    const result = compareTreatment([
      row('2026-10-17', { acne: 3 }), row('2026-10-18', { acne: 2 }),
      row('2026-10-31', { acne: 1 }), row('2026-11-01', { acne: 3 }),
      row('2026-11-01', { acne: 0 }), row('2026-11-14', { acne: 2 }), row('2026-11-15', { acne: 3 }),
    ], anchor, [anchor], '2026-11-23', 14)!;
    expect(result.rows[0]).toMatchObject({ before: { n: 2, average: 1.5 }, after: { n: 2, average: 1 }, delta: null });
  });
  it('stops before the next dose change and lists concurrent changes', () => {
    const change = { ...anchor, id: 'dose', kind: 'dose' as const, date: '2026-11-04' };
    const product = { ...anchor, id: 'care', sourceId: 'care', kind: 'care' as const, date: '2026-11-02' };
    const result = compareTreatment([row('2026-11-03', { acne: 1 }), row('2026-11-04', { acne: 3 })], anchor, [anchor, change, product], '2026-11-23')!;
    expect(result.afterEnd).toBe('2026-11-03');
    expect(result.rows[0].after).toEqual({ n: 1, average: 1 });
    expect(result.concurrent.map((a) => a.id)).toEqual(['care']);
  });
  it('honors a product end date and rejects future start dates', () => {
    const product = { ...anchor, kind: 'care' as const, endDate: '2026-11-02' };
    expect(compareTreatment([], product, [product], '2026-11-23')?.afterEnd).toBe('2026-11-02');
    expect(compareTreatment([], anchor, [anchor], '2026-10-31')).toBeNull();
  });
  it('validates stored comparison windows and falls back to 28 days', () => {
    expect(parseComparisonWindow(14)).toBe(14);
    expect(parseComparisonWindow(28)).toBe(28);
    expect(parseComparisonWindow(56)).toBe(56);
    expect(parseComparisonWindow(7)).toBe(28);
    expect(parseComparisonWindow('14')).toBe(28);
    expect(parseComparisonWindow(null)).toBe(28);
  });
});

describe('compareTreatmentByPhase', () => {
  const medAnchor: TreatmentAnchor = {
    id: 'med:metformin-1',
    sourceId: 'med:metformin-1',
    kind: 'medication',
    label: 'Metformina',
    date: '2026-09-01',
  };
  const phaseByDate = (map: Record<string, PhaseKey | null>) => (date: string) => map[date] ?? null;

  it('compares pre-treatment baseline to multi-month treatment averages per cycle phase', () => {
    const phases: Record<string, PhaseKey | null> = {
      '2026-08-10': 'follicular',
      '2026-08-22': 'luteal',
      '2026-08-24': 'luteal',
      '2026-09-20': 'luteal',
      '2026-10-20': 'luteal',
      '2026-11-20': 'luteal',
      '2026-11-25': null,
    };
    const entries = [
      row('2026-08-10', { cravings: 0 }),
      row('2026-08-22', { cravings: 2 }),
      row('2026-08-24', { cravings: 2 }),
      row('2026-09-20', { cravings: 1 }),
      row('2026-10-20', { cravings: 1 }),
      row('2026-11-20', { cravings: 1 }),
      row('2026-11-25', { cravings: 3 }),
    ];
    const res = compareTreatmentByPhase(entries, [], medAnchor, [medAnchor], '2026-12-01', phaseByDate(phases))!;
    const cravings = res.symptomRows.find((r) => r.key === 'cravings')!;
    expect(cravings.phases.luteal).toEqual({
      before: { n: 2, average: 2 },
      after: { n: 3, average: 1 },
      delta: -1,
    });
    expect(cravings.phases.follicular).toEqual({
      before: { n: 1, average: 0 },
      after: { n: 0, average: null },
      delta: null,
    });
  });

  it('groups reported medication side effects by phase and overlays mapped symptom baseline', () => {
    const phases: Record<string, PhaseKey | null> = {
      '2026-08-05': 'menstrual',
      '2026-08-20': 'luteal',
      '2026-09-05': 'menstrual',
      '2026-09-20': 'luteal',
      '2026-10-05': 'menstrual',
    };
    const entries = [
      row('2026-08-05', { fatigue: 2, mood_swings: 1 }),
      row('2026-08-20', { fatigue: 1, mood_swings: 2 }),
    ];
    const sideEffects = [
      { medication_id: 'metformin-1', date: '2026-09-05', effect: 'fatigue', severity: 3 },
      { medication_id: 'metformin-1', date: '2026-09-20', effect: 'mood_changes', severity: 1 },
      { medication_id: 'metformin-1', date: '2026-10-05', effect: 'nausea', severity: 2 },
      { medication_id: 'other-med', date: '2026-09-05', effect: 'nausea', severity: 3 },
    ];
    const res = compareTreatmentByPhase(entries, sideEffects, medAnchor, [medAnchor], '2026-12-01', phaseByDate(phases))!;
    const fatigue = res.sideEffectRows.find((r) => r.effect === 'fatigue')!;
    expect(fatigue.mappedSymptom).toBe('fatigue');
    expect(fatigue.phases.menstrual).toEqual({
      baseline: { n: 1, average: 2 },
      reported: { n: 1, average: 3 },
      delta: 1,
    });
    const mood = res.sideEffectRows.find((r) => r.effect === 'mood_changes')!;
    expect(mood.mappedSymptom).toBe('mood_swings');
    expect(mood.phases.luteal.delta).toBe(-1);
    const nausea = res.sideEffectRows.find((r) => r.effect === 'nausea')!;
    expect(nausea.mappedSymptom).toBeNull();
    expect(nausea.phases.menstrual).toEqual({
      baseline: { n: 0, average: null },
      reported: { n: 1, average: 2 },
      delta: null,
    });
  });

  it('stops at next dose change and ignores future dates', () => {
    const nextDose: TreatmentAnchor = {
      id: 'dose:2',
      sourceId: 'med:metformin-1',
      kind: 'dose',
      label: 'Metformina · 850 mg',
      date: '2026-10-01',
    };
    const phases: Record<string, PhaseKey | null> = {
      '2026-09-15': 'luteal',
      '2026-10-15': 'luteal',
    };
    const sideEffects = [
      { medication_id: 'metformin-1', date: '2026-09-15', effect: 'nausea', severity: 2 },
      { medication_id: 'metformin-1', date: '2026-10-15', effect: 'nausea', severity: 3 },
    ];
    const res = compareTreatmentByPhase([], sideEffects, medAnchor, [medAnchor, nextDose], '2026-12-01', phaseByDate(phases))!;
    expect(res.afterEnd).toBe('2026-09-30');
    expect(res.sideEffectRows[0].phases.luteal.reported).toEqual({ n: 1, average: 2 });
  });
});
