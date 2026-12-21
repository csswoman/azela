import { describe, it, expect } from 'vitest';
import { heavyAfterGap, heavyBleedingDays, heavyPeriods, isHeavyDay, isUncertainBleeding, lastPeriodBleedingSummary, periodBleedingDays, stripUncertainBleedingTag, withUncertainBleeding, type BleedingSign } from './bleeding';
const sign = (date: string, flow: BleedingSign['flow'], clots = false, pain: number | null = null): BleedingSign => ({ date, flow, clots, pain });
describe('isHeavyDay', () => {
  it('counts very heavy, and heavy only with clots', () => {
    expect(isHeavyDay(sign('2026-01-01', 'very_heavy'))).toBe(true);
    expect(isHeavyDay(sign('2026-01-01', 'heavy', true))).toBe(true);
    expect(isHeavyDay(sign('2026-01-01', 'heavy'))).toBe(false);
    expect(isHeavyDay(sign('2026-01-01', 'medium', true))).toBe(false);
    expect(isHeavyDay(sign('2026-01-01', null))).toBe(false);
  });
});
describe('heavyBleedingDays', () => {
  const period = { start_date: '2026-03-01', end_date: '2026-03-05' };
  it('keeps only heavy days inside the period', () => {
    const signs = [sign('2026-02-28', 'very_heavy'), sign('2026-03-02', 'very_heavy'), sign('2026-03-03', 'heavy', true), sign('2026-03-04', 'heavy'), sign('2026-03-06', 'very_heavy')];
    expect(heavyBleedingDays(signs, period)).toEqual(['2026-03-02', '2026-03-03']);
  });
  it('looks 8 days from the start when the period has no end', () => {
    const signs = [sign('2026-03-08', 'very_heavy'), sign('2026-03-09', 'very_heavy')];
    expect(heavyBleedingDays(signs, { start_date: '2026-03-01' })).toEqual(['2026-03-08']);
  });
});
describe('heavyPeriods and heavyAfterGap', () => {
  const periods = [
    { start_date: '2026-01-01', end_date: '2026-01-05' },
    { start_date: '2026-04-15', end_date: '2026-04-20' }, // 100 days after the previous one ended
  ];
  it('flags two very heavy days after a 100-day gap', () => {
    const signs = [sign('2026-04-16', 'very_heavy'), sign('2026-04-17', 'very_heavy')];
    expect(heavyPeriods(periods, signs)).toHaveLength(1);
    expect(heavyAfterGap(periods, signs)).toBe(true);
  });
  it('does not flag a single heavy day', () => {
    const signs = [sign('2026-04-16', 'very_heavy')];
    expect(heavyPeriods(periods, signs)).toHaveLength(0);
    expect(heavyAfterGap(periods, signs)).toBe(false);
  });
  it('flags heavy bleeding but not the gap when the gap is short', () => {
    const short = [{ start_date: '2026-01-01', end_date: '2026-01-05' }, { start_date: '2026-02-01', end_date: '2026-02-05' }];
    const signs = [sign('2026-02-02', 'very_heavy'), sign('2026-02-03', 'very_heavy')];
    expect(heavyPeriods(short, signs)).toHaveLength(1);
    expect(heavyAfterGap(short, signs)).toBe(false);
  });
  it('is false without signs', () => {
    expect(heavyPeriods(periods, [])).toHaveLength(0);
    expect(heavyAfterGap(periods, [])).toBe(false);
  });
});
describe('periodBleedingDays', () => {
  it('lists days with flow or pain in order', () => {
    const signs = [sign('2026-03-03', 'light', false, 4), sign('2026-03-02', 'heavy'), { date: '2026-03-04', flow: null, clots: false, pain: null }];
    expect(periodBleedingDays(signs, { start_date: '2026-03-01', end_date: '2026-03-05' }).map((s) => s.date)).toEqual(['2026-03-02', '2026-03-03']);
  });
});
describe('lastPeriodBleedingSummary', () => {
  it('returns null when there are no periods', () => {
    expect(lastPeriodBleedingSummary([], [])).toBeNull();
  });
  it('summarizes duration, peak flow, heavy days and clots for the latest period', () => {
    const periods = [
      { start_date: '2026-01-01', end_date: '2026-01-04' },
      { start_date: '2026-03-01', end_date: '2026-03-06' },
    ];
    const signs = [
      sign('2026-01-02', 'very_heavy'),
      sign('2026-03-01', 'medium'),
      sign('2026-03-02', 'very_heavy', true),
      sign('2026-03-03', 'heavy', true),
    ];
    expect(lastPeriodBleedingSummary(periods, signs)).toEqual({
      startDate: '2026-03-01',
      days: 6,
      heavyDays: 2,
      peakFlow: 'very_heavy',
      hasClots: true,
    });
  });
  it('returns null days for an ongoing period', () => {
    expect(lastPeriodBleedingSummary([{ start_date: '2026-03-10' }], [])).toEqual({
      startDate: '2026-03-10',
      days: null,
      heavyDays: 0,
      peakFlow: null,
      hasClots: false,
    });
  });
});

describe('uncertain bleeding marker', () => {
  it('adds and removes the tag while preserving user notes', () => {
    const marked = withUncertainBleeding('Leve por la mañana', true);
    expect(isUncertainBleeding({ notes: marked })).toBe(true);
    expect(stripUncertainBleedingTag(marked)).toBe('Leve por la mañana');
    const unmarked = withUncertainBleeding(marked, false);
    expect(isUncertainBleeding({ notes: unmarked })).toBe(false);
    expect(unmarked).toBe('Leve por la mañana');
  });
  it('returns null when removing the only content', () => {
    const marked = withUncertainBleeding(null, true);
    expect(isUncertainBleeding({ notes: marked })).toBe(true);
    expect(withUncertainBleeding(marked, false)).toBeNull();
  });
});
