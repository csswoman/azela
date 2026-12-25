import { describe, expect, it } from 'vitest';
import { arcPath, arcPoint, gaugeDomain, gaugeFraction } from './gauge';

describe('gauge', () => {
  it('leaves room on both sides of the range', () => {
    const d = gaugeDomain(15, 70)!;
    expect(d).toEqual({ min: 0, max: 103 });
    expect(gaugeFraction(15, d)).toBeGreaterThan(0);
    expect(gaugeFraction(70, d)).toBeLessThan(1);
  });
  it('works with a single limit and has no scale without any', () => {
    expect(gaugeDomain(null, 100)).toEqual({ min: 0, max: 170 });
    expect(gaugeDomain(50, null)).toEqual({ min: 0, max: 100 });
    expect(gaugeDomain(null, null)).toBeNull();
  });
  it('keeps values outside the scale at its ends', () => {
    const d = { min: 0, max: 10 };
    expect(gaugeFraction(-5, d)).toBe(0);
    expect(gaugeFraction(500, d)).toBe(1);
  });
  it('draws from left to right over the top', () => {
    expect(arcPoint(0, 10, 50, 50)).toEqual({ x: 40, y: 50 });
    expect(arcPoint(0.5, 10, 50, 50)).toEqual({ x: 50, y: 40 });
    expect(arcPath(0, 1, 10, 50, 50)).toBe('M40 50A10 10 0 0 1 60 50');
  });
});
