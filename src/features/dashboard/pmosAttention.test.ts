import { describe, expect, it } from 'vitest';
import { screeningPlan, type ScreeningInput } from '@/lib/pmos/screening';
import { attentionHeadline, pmosAttention, type AttentionDose } from './pmosAttention';

const today = '2026-12-26';
/** Lipids 40 days overdue, glucose 5 days overdue, blood pressure up to date. */
const input: ScreeningInput = {
  labs: [{ date: '2024-11-16', marker: 'ldl', value: 100 }, { date: '2025-12-21', marker: 'hba1c', value: 5.2 }],
  bloodPressureDates: ['2026-12-01'],
  onMetformin: false,
};
const dose = (time: string, name = 'Metformina'): AttentionDose => ({ medicationId: name, name, time });
const run = (over: Partial<Parameters<typeof pmosAttention>[0]> = {}, screening = input) =>
  pmosAttention({ plan: screeningPlan(screening, today), pendingDoses: [], now: '21:00', lang: 'es', hideNumbers: false, ...over });

describe('pmosAttention', () => {
  it('lists overdue checks first, most overdue on top, then doses whose time has passed', () => {
    expect(run({ pendingDoses: [dose('20:00')] }).map((i) => i.text)).toEqual([
      'Perfil lipídico, venció hace 40 días',
      'Glucosa o HbA1c, venció hace 5 días',
      'Metformina 20:00',
    ]);
  });

  it('leaves out doses scheduled for later', () => {
    expect(run({ pendingDoses: [dose('22:00')] }).some((i) => i.kind === 'dose')).toBe(false);
  });

  it('puts never-logged checks last, in a neutral tone', () => {
    const items = run({ pendingDoses: [dose('08:00')] }, { ...input, bloodPressureDates: [] });
    expect(items.at(-1)).toMatchObject({ kind: 'check', text: 'Presión arterial, sin registro', tone: 'neutral', href: '/pmos?tab=labs&marker=home' });
  });

  it('respects a later agreed date and an exam waiting for its result', () => {
    const items = run({}, { ...input, overrides: { lipids: { agreedDueDate: '2027-06-01' }, glucose: { externalCompletedDate: '2026-12-24' } } });
    expect(items).toEqual([]);
  });

  it('drops counts and days in no-numbers mode', () => {
    const items = run({ hideNumbers: true });
    expect(items[0].text).toBe('Perfil lipídico, pendiente');
    expect(attentionHeadline({ count: 2, dosesLater: false, lang: 'es', hideNumbers: true })).toBe('Para atender');
  });
});

describe('attentionHeadline', () => {
  const headline = (count: number, dosesLater = false, lang: 'es' | 'en' = 'es') => attentionHeadline({ count, dosesLater, lang, hideNumbers: false });
  it('counts what needs attention', () => {
    expect(headline(1)).toBe('Para atender: 1 cosa');
    expect(headline(2)).toBe('Para atender: 2 cosas');
    expect(headline(2, false, 'en')).toBe('To look at: 2 things');
  });
  it('says "for now" while there are doses left today', () => {
    expect(headline(0)).toBe('Nada pendiente por hoy');
    expect(headline(0, true)).toBe('Nada pendiente por ahora');
  });
});
