import { describe, expect, it } from 'vitest';
import {
  buildYesterdayPatch,
  focusRemainingLabel,
  formatSymptomList,
  getAvailableCopyFields,
  getPreviousDayActiveSymptoms,
  resolveSeverityFromStatus,
  sanitizeDetailsByDate,
  sanitizeFocusConfig,
} from './symptomTracking';

describe('resolveSeverityFromStatus', () => {
  it('distinguishes resolved (0) from improved (>=1), same, and worsened', () => {
    expect(resolveSeverityFromStatus(2, 'resolved')).toBe(0);
    expect(resolveSeverityFromStatus(3, 'improved')).toBe(2);
    expect(resolveSeverityFromStatus(2, 'improved')).toBe(1);
    expect(resolveSeverityFromStatus(1, 'improved')).toBe(1);
    expect(resolveSeverityFromStatus(2, 'same')).toBe(2);
    expect(resolveSeverityFromStatus(1, 'worsened')).toBe(2);
    expect(resolveSeverityFromStatus(3, 'worsened')).toBe(3);
  });
});

describe('getPreviousDayActiveSymptoms', () => {
  it('returns only symptoms with score > 0 sorted by severity descending', () => {
    const items = getPreviousDayActiveSymptoms(
      { symptom_scores: { headache: 2, bloating: 1, acne: 0 } },
      'es',
    );
    expect(items.map((i) => i.key)).toEqual(['headache', 'bloating']);
    expect(items[0].previousSeverity).toBe(2);
    expect(items[1].previousSeverity).toBe(1);
  });
});

describe('formatSymptomList', () => {
  it('formats natural Spanish lists including "e" before hi- consonant', () => {
    expect(formatSymptomList(['Dolor de cabeza', 'Hinchazón abdominal'], 'es')).toBe(
      'dolor de cabeza e hinchazón abdominal',
    );
    expect(formatSymptomList(['Acné', 'Cansancio'], 'es')).toBe('acné y cansancio');
    expect(formatSymptomList(['Acné', 'Cansancio', 'Hinchazón'], 'es')).toBe(
      'acné, cansancio e hinchazón',
    );
    expect(formatSymptomList(['Headache', 'Bloating'], 'en')).toBe('headache and bloating');
  });
});

describe('focusRemainingLabel', () => {
  it('formats remaining weeks and days', () => {
    expect(
      focusRemainingLabel({ keys: ['headache'], durationWeeks: 4, startedAt: '2026-12-01' }, '2026-12-08', 'es'),
    ).toBe('3 semanas restantes');
    expect(
      focusRemainingLabel({ keys: ['headache'], durationWeeks: 2, startedAt: '2026-12-01' }, '2026-12-13', 'es'),
    ).toBe('2 días restantes');
    expect(
      focusRemainingLabel({ keys: ['headache'], durationWeeks: 2, startedAt: '2026-12-01' }, '2026-12-20', 'es'),
    ).toBe('Periodo finalizado');
    expect(
      focusRemainingLabel({ keys: ['headache'], durationWeeks: null, startedAt: '2026-12-01' }, '2026-12-20', 'es'),
    ).toBeNull();
  });
});

describe('selective yesterday copy', () => {
  const yesterday = {
    mood: 'Calm',
    energyLevel: 6,
    sleepHours: 7.5,
    motivation: 2,
    cravings: ['sweet'],
    cravingIntensity: 2,
    symptoms: ['Headache'],
  };

  it('defaults sleep, energy, mood, and motivation to unchecked', () => {
    const fields = getAvailableCopyFields(yesterday);
    expect(fields.find((f) => f.field === 'symptoms')?.defaultSelected).toBe(true);
    expect(fields.find((f) => f.field === 'cravings')?.defaultSelected).toBe(true);
    expect(fields.find((f) => f.field === 'sleepHours')?.defaultSelected).toBe(false);
    expect(fields.find((f) => f.field === 'energyLevel')?.defaultSelected).toBe(false);
    expect(fields.find((f) => f.field === 'mood')?.defaultSelected).toBe(false);
    expect(fields.find((f) => f.field === 'motivation')?.defaultSelected).toBe(false);
  });

  it('only copies explicitly selected fields', () => {
    const patch = buildYesterdayPatch(yesterday, ['symptoms']);
    expect(patch).toEqual({ symptoms: ['Headache'] });
    expect(patch).not.toHaveProperty('sleepHours');
    expect(patch).not.toHaveProperty('energyLevel');
    expect(patch).not.toHaveProperty('mood');
  });
});

describe('sanitizers', () => {
  it('filters invalid keys and values from focus and details storage', () => {
    expect(sanitizeFocusConfig({ keys: ['headache', 'invalid'], durationWeeks: 4, startedAt: '2026-12-01' })).toEqual({
      keys: ['headache'],
      durationWeeks: 4,
      startedAt: '2026-12-01',
    });
    expect(
      sanitizeDetailsByDate({
        '2026-12-20': { headache: { status: 'improved', interference: 2 }, bad: { status: 'same' } },
        'bad-date': { headache: { status: 'same' } },
      }),
    ).toEqual({
      '2026-12-20': { headache: { status: 'improved', interference: 2 } },
    });
  });
});
