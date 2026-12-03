import { expect, it } from 'vitest';
import { resolveSleepSeconds, weightSeries } from './dailyMeasurements';

it('preserves typed minutes and uses health sleep only when the diary field is empty', () => {
  expect(resolveSleepSeconds(7.28333, 8 * 3600)).toBe(7 * 3600 + 17 * 60);
  expect(resolveSleepSeconds(null, 8 * 3600)).toBe(8 * 3600);
  expect(resolveSleepSeconds(null, 0)).toBeNull();
});

it('preserves weight provenance and prefers the manual reading on the same day', () => {
  expect(weightSeries([{ date: '2026-12-01', weight_kg: 71 }], [
    { date: '2026-12-01', weight_kg: 70 }, { date: '2026-12-02', weight_kg: 69 },
  ])).toEqual([
    { date: '2026-12-01', value: 71, source: 'manual' }, { date: '2026-12-02', value: 69, source: 'health' },
  ]);
});
