import { describe, expect, it } from 'vitest';
import { expireDifficultDay, type DifficultDayState } from './difficultDayMode';

const on = (date: Date | null): DifficultDayState => ({ active: true, source: 'manual', updatedAt: date?.toISOString() ?? '' });

describe('expireDifficultDay', () => {
  it('stays on until the end of the local day', () => {
    const state = on(new Date(2026, 11, 23, 0, 5));
    expect(expireDifficultDay(state, new Date(2026, 11, 23, 23, 59))).toBe(state);
  });

  it('turns off the next local day, even minutes later', () => {
    expect(expireDifficultDay(on(new Date(2026, 11, 23, 23, 55)), new Date(2026, 11, 24, 0, 1)).active).toBe(false);
    expect(expireDifficultDay(on(new Date(2025, 11, 23, 12)), new Date(2026, 11, 23, 12)).active).toBe(false);
  });

  it('turns off when the saved date is missing', () => {
    expect(expireDifficultDay(on(null), new Date(2026, 11, 23)).active).toBe(false);
  });
});
