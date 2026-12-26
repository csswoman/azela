import { describe, expect, it } from 'vitest';
import type { ReportData } from '@/services/medicalReportService';
import type { LabTrend } from './labTrends';
import { selectCover } from './reportCover';

const FROM = '2026-11-01';
const trend = (label: string, points: [string, number][], high: number | null = null): LabTrend => ({
  label, unit: 'mg/dL', low: null, high, fromLab: false, total: points.length, points: points.map(([date, value]) => ({ date, value })),
});
const med = (name: string, since: string | null = null) => ({ name, dose: '500 mg', schedule: 'diario', notes: null, adherencePct: 90, since });
const data = (pmos: Partial<NonNullable<ReportData['pmos']>>, lastPeriodStart: string | null = null): ReportData => ({
  lang: 'es', userName: 'Prueba', generatedAt: '', cycleInfo: null, cycleLength: 28, lastPeriodStart,
  dailyLogs: [], pmosEntries: [], habits: [], habitLogs: [],
  pmos: {
    cycleLengths: [], daysSinceLastPeriod: null, ovulation: [], medications: [], labs: [], bloodPressure: null,
    hirsutism: null, wellbeing: null, questions: [], ...pmos,
  },
});

describe('selectCover', () => {
  it('lists only what changed since the date', () => {
    const at = (month: string) => selectCover(data({
      medications: [med('Metformina', `2026-${month}-10`)],
      doseChanges: [{ medication: 'Metformina', dose: '850 mg', date: `2026-${month}-12` }],
      labTrends: [trend('Glucosa', [['2026-05-01', 110], [`2026-${month}-15`, 98]])],
    }, `2026-${month}-05`), FROM)!;
    expect(at('11').changes.map((c) => c.kind)).toEqual(['medication', 'dose', 'lab', 'period']);
    expect(at('11').changes[2]).toMatchObject({ before: 110, after: 98 });
    expect(at('10').changes).toEqual([]);
  });

  it('puts out-of-range markers first', () => {
    const cover = selectCover(data({ labTrends: [
      trend('A', [['2026-01-01', 1], ['2026-11-10', 2]], 5),
      trend('B', [['2026-01-01', 1], ['2026-11-12', 2]], 5),
      trend('C', [['2026-01-01', 8], ['2026-03-01', 9]], 5),
    ] }), FROM)!;
    expect(cover.trends.map((t) => t.label)).toEqual(['C', 'B']);
  });

  it('counts what does not fit', () => {
    const cover = selectCover(data({
      medications: ['a', 'b', 'c', 'd', 'e', 'f'].map((n) => med(n)), questions: ['1', '2', '3', '4', '5'],
    }), FROM)!;
    expect(cover).toMatchObject({ moreMedications: 2, moreQuestions: 2, questions: ['1', '2', '3'] });
  });

  it('shortens long questions', () => {
    const [q] = selectCover(data({ questions: ['palabra '.repeat(50)] }), FROM)!.questions;
    expect(q.length).toBeLessThanOrEqual(160);
    expect(q.endsWith('…')).toBe(true);
  });

  it('leaves the dose out when a logged change disagrees with the medication card', () => {
    const doses = (doseChanges: { medication: string; dose: string; date: string }[]) =>
      selectCover({ ...data({ medications: [med('Metformina')], doseChanges }), today: '2026-11-30' }, FROM)!.medications[0].dose;
    expect(doses([{ medication: 'Metformina', dose: '850 mg', date: '2026-11-12' }])).toBeNull();
    expect(doses([{ medication: 'Metformina', dose: '500MG', date: '2026-11-12' }])).toBe('500 mg');
    expect(doses([{ medication: 'Metformina', dose: '850 mg', date: '2026-12-12' }])).toBe('500 mg');
    expect(doses([{ medication: 'Metformina', dose: '850 mg', date: '2026-05-01' }, { medication: 'Metformina', dose: '500 mg', date: '2026-11-12' }])).toBe('500 mg');
  });

  it('counts a first lab result as a change', () => {
    const labs = [{ label: 'Testosterona', value: '90 ng/dL', date: '2026-11-10', flag: 'high' as const, first: true }, { label: 'TSH', value: '2', date: '2026-10-10', flag: 'ok' as const, first: true }];
    expect(selectCover(data({ labs }), FROM)!.changes).toEqual([{ kind: 'first_lab', label: 'Testosterona', value: '90 ng/dL', date: '2026-11-10' }]);
  });

  it('compares a lab with the last result before the visit', () => {
    const labTrends = [trend('Glucosa', [['2026-05-01', 100], ['2026-11-03', 140], ['2026-11-20', 105]])];
    expect(selectCover(data({ labTrends }), FROM)!.changes[0]).toMatchObject({ before: 100, after: 105 });
    expect(selectCover(data({ labTrends }), '2026-01-01')!.changes[0]).toMatchObject({ before: 140, after: 105 });
  });

  it('returns null with nothing to show', () => {
    expect(selectCover({ ...data({}), pmos: undefined }, FROM)).toBeNull();
  });
});
