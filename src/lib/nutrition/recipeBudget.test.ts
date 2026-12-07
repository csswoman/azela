import { describe, expect, it } from 'vitest';
import { parseRecipeBudget, resolveRecipeBudget } from './recipeBudget';

describe('recipeBudget', () => {
  it('parses valid budget tiers and ignores invalid values', () => {
    expect(parseRecipeBudget('low')).toBe('low');
    expect(parseRecipeBudget('medium')).toBe('medium');
    expect(parseRecipeBudget('high')).toBe('high');
    expect(parseRecipeBudget('cheap')).toBeUndefined();
    expect(parseRecipeBudget(null)).toBeUndefined();
  });

  it('respects explicit budget over heuristic estimation', () => {
    expect(
      resolveRecipeBudget({
        budget: 'low',
        ingredients: ['200 g de salmón', '100 g de pistachos'],
      }),
    ).toBe('low');
  });

  it('classifies everyday pantry recipes as low, moderate staples as medium, and specialty dishes as high', () => {
    expect(
      resolveRecipeBudget({
        ingredients: ['1 taza de lentejas', '2 huevos', '1 tomate', '1 cebolla'],
      }),
    ).toBe('low');

    expect(
      resolveRecipeBudget({
        ingredients: ['150 g de pollo', '1/2 aguacate', '1 taza de arroz'],
      }),
    ).toBe('medium');

    expect(
      resolveRecipeBudget({
        ingredients: ['200 g de salmón', '100 g de espárragos', '50 g de almendras'],
      }),
    ).toBe('high');
  });
});
