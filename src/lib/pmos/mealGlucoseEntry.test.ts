import { describe, expect, it } from 'vitest';
import { EMPTY_GLUCOSE_DRAFT, parseGlucose, pendingGlucoseDate, postMealEntry } from './mealGlucoseEntry';

describe('post-meal glucose from the daily log', () => {
  it('reads glucose with comma or point', () => {
    expect(['98,5', '98.5', ' 20 ', '600'].map(parseGlucose)).toEqual([98.5, 98.5, 20, 600]);
    expect(['', 'abc', '5.4', '601', '1e2', '98,5,1'].map(parseGlucose)).toEqual([null, null, null, null, null, null]);
  });

  const input = { date: '2026-12-26', glucose: 120, slot: 'lunch' as const, label: '', interval: 2 as const, mealColumns: true };
  it('keeps the meal without a name', () => {
    expect(postMealEntry(input)).toEqual({
      date: '2026-12-26', glucose_mg_dl: 120, glucose_context: 'post_meal', meal_slot: 'lunch', meal_label: null, minutes_after_meal: 120,
    });
  });

  it('omits meal fields when the columns are missing', () => {
    expect(postMealEntry({ ...input, mealColumns: false })).toEqual({ date: '2026-12-26', glucose_mg_dl: 120, glucose_context: 'post_meal' });
  });
});

describe('unsaved glucose readings', () => {
  const draft = (value: string) => ({ ...EMPTY_GLUCOSE_DRAFT, value });
  it('points to another day with a reading typed but not saved, the latest first', () => {
    const drafts = { '2026-12-20': draft('110'), '2026-12-24': draft('98'), '2026-12-26': draft('120') };
    expect(pendingGlucoseDate(drafts, '2026-12-26')).toBe('2026-12-24');
    expect(pendingGlucoseDate(drafts, '2026-12-24')).toBe('2026-12-26');
  });
  it('ignores empty readings and the day on screen', () => {
    expect(pendingGlucoseDate({ '2026-12-24': draft('  '), '2026-12-26': draft('120') }, '2026-12-26')).toBeNull();
  });
});
