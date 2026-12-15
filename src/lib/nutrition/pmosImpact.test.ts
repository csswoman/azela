import { expect, it } from 'vitest';
import { evaluatePmosImpact, evaluatePmosImpactDetails } from './pmosImpact';

it('recognizes bilingual signals and preserves missing nutrition as unknown', () => {
  expect(evaluatePmosImpact({ ingredients: ['Salmón', 'brócoli'], carbs: 12, fiber: 5, sugars: 2 }))
    .toEqual({ glucose: 'balanced', inflammation: 'sources', hormones: 'cruciferous' });
  expect(evaluatePmosImpact({ ingredients: ['sausage', 'pumpkin seeds'] }))
    .toEqual({ glucose: 'unknown', inflammation: 'review', hormones: 'minerals' });
  expect(evaluatePmosImpact({ ingredients: [], carbs: 20, fiber: 5, sugars: 10 }).glucose).toBe('attention');
  expect(evaluatePmosImpact({ ingredients: [], carbs: 12, fiber: 4, sugars: null }).glucose).toBe('balanced');
});

it('detects expanded inflammation, combined hormone signals, and protein/fat glucose fallback', () => {
  expect(evaluatePmosImpact({ ingredients: ['aceite de oliva', 'brócoli', 'garbanzos'], carbs: 20, protein: 12, fat: 10 }))
    .toEqual({ glucose: 'balanced', inflammation: 'sources', hormones: 'both' });
  expect(evaluatePmosImpact({ ingredients: ['atún', 'cúrcuma', 'avena'], carbs: 50, protein: 10, fat: 5 }))
    .toEqual({ glucose: 'attention', inflammation: 'sources', hormones: 'minerals' });

  const details = evaluatePmosImpactDetails({ ingredients: ['aceite de oliva', 'brócoli', 'garbanzos'], carbs: 20, fiber: 6, sugars: 2 }, true);
  expect(details.impact).toEqual({ glucose: 'balanced', inflammation: 'sources', hormones: 'both' });
  expect(details.matches.inflammation).toEqual(['aceite de oliva']);
  expect(details.matches.hormones).toEqual(['brócoli', 'garbanzos']);
});
