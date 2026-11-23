import { expect, it } from 'vitest';
import { evaluatePmosImpact } from './pmosImpact';

it('recognizes bilingual signals and preserves missing nutrition as unknown', () => {
  expect(evaluatePmosImpact({ ingredients: ['Salmón', 'brócoli'], carbs: 12, fiber: 5, sugars: 2 }))
    .toEqual({ glucose: 'balanced', inflammation: 'sources', hormones: 'cruciferous' });
  expect(evaluatePmosImpact({ ingredients: ['sausage', 'pumpkin seeds'] }))
    .toEqual({ glucose: 'unknown', inflammation: 'review', hormones: 'minerals' });
  expect(evaluatePmosImpact({ ingredients: [], carbs: 20, fiber: 5, sugars: 10 }).glucose).toBe('attention');
  expect(evaluatePmosImpact({ ingredients: [], carbs: 12, fiber: 4, sugars: null }).glucose).toBe('balanced');
});
