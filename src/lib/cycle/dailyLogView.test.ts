import { describe, expect, it } from 'vitest';
import { SYMPTOM_KEYS } from '@/lib/pmos/symptomCatalog';
import { arcPath, dailyCategories, energyBolts, hasDailyData, mergeDailyCategories, stepSleep, stressPath, SYMPTOM_ICON } from './dailyLogView';

describe('daily log categories', () => {
  it('counts sleep once, from hours or quality', () => {
    expect(dailyCategories({ sleepHours: 7, sleepQuality: 'deep' })).toEqual(['sleep']);
    expect(dailyCategories({ sleepQuality: 'deep' })).toEqual(['sleep']);
  });
  it('counts a zero as an answer and a null as none', () => {
    expect(dailyCategories({ sleepHours: 0, energy: null, mood: null })).toEqual(['sleep']);
  });
  it('knows a day with only a note has data', () => {
    expect(hasDailyData({ notes: ' x ' })).toBe(true);
    expect(hasDailyData({ notes: '  ', symptoms: [] })).toBe(false);
  });
  it('joins saved and on-device rows, and skips empty ones', () => {
    const merged = mergeDailyCategories([
      { date: '2026-12-24', values: { mood: 'Good' } },
      { date: '2026-12-24', values: { stress: 2 } },
      { date: '2026-12-23', values: {} },
      { date: '2026-12-22', values: { notes: 'nota' } },
    ]);
    expect([...merged.get('2026-12-24')!]).toEqual(['mood', 'stress']);
    expect(merged.has('2026-12-23')).toBe(false);
    expect(merged.get('2026-12-22')!.size).toBe(0);
  });
});

describe('daily log controls', () => {
  it('keeps sleep in half hours between 0 and 24', () => {
    expect(stepSleep(7.25, 0.5)).toBe(8);
    expect(stepSleep(0, -0.5)).toBe(0);
    expect(stepSleep(24, 0.5)).toBe(24);
  });
  it('maps 1 to 10 onto five bolts', () => {
    expect([1, 2, 3, 10].map(energyBolts)).toEqual([1, 1, 2, 5]);
  });
  it('draws the long way round past half a turn', () => {
    expect(arcPath(50, 50, 40, 0, 0.25)).toBe('M50.0 10.0A40 40 0 0 1 90.0 50.0');
    expect(arcPath(50, 50, 40, 0, 0.75)).toContain(' 0 1 1 ');
  });
  it('closes every stress shape', () => {
    ([1, 2, 3] as const).forEach((l) => expect(stressPath(l)).toMatch(/^M[\d.]+ [\d.]+L.*Z$/));
  });
  it('has an icon for every symptom', () => {
    SYMPTOM_KEYS.forEach((k) => expect(SYMPTOM_ICON[k]).toBeTruthy());
  });
});
