import { describe, it, expect } from 'vitest';
import { simulateGlucoseCurve } from './glucoseCurve';

describe('simulateGlucoseCurve', () => {
  it('blunts curve when fiber and protein are present', () => {
    // Pure fast carbs (e.g. 50g carbs, 0 fiber, 0 protein)
    const fastCarb = simulateGlucoseCurve({ carbs: 50, fiber: 0, protein: 0, fat: 0 });
    // Balanced meal (50g carbs, 10g fiber, 25g protein, 15g fat)
    const balanced = simulateGlucoseCurve({ carbs: 50, fiber: 10, protein: 25, fat: 15 });

    expect(fastCarb.spikeRisk).toBe('high');
    expect(balanced.peak).toBeLessThan(fastCarb.peak);
    expect(balanced.spikeRisk).toBe('low');
    expect(balanced.peakTimeMinutes).toBeGreaterThan(fastCarb.peakTimeMinutes);
  });

  it('includes the displayed peak and accounts for sugars', () => {
    const plain = simulateGlucoseCurve({ carbs: 35, fiber: 2, protein: 10, fat: 5 });
    const sugary = simulateGlucoseCurve({ carbs: 35, fiber: 2, protein: 10, fat: 5, sugars: 20 });
    expect(sugary.peak).toBeGreaterThan(plain.peak);
    expect(sugary.points).toContainEqual({ timeMinutes: sugary.peakTimeMinutes, glucoseMgDl: sugary.peak });
  });

  it('keeps flat curve for very low carb food', () => {
    const low = simulateGlucoseCurve({ carbs: 1, fiber: 0, protein: 20 });
    expect(low.spikeRisk).toBe('low');
    expect(low.riseMgDl).toBeLessThanOrEqual(5);
  });
});
