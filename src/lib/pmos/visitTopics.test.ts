import { describe, expect, it } from 'vitest';
import { CONCERN_OPTIONS, adoptGeneralConcerns, emptyContinuityState, visitOnOrBefore } from './visitContinuity';
import { QUESTION_IDEAS, pickSuggestions, questionTopics, visitSuggestions } from './visitTopics';

const data = [
  { id: 'period-gap', es: 'Llevo 50 días sin regla.', en: '50 days without a period.' },
  { id: 'side-effects-abc', es: 'Tuve molestias.', en: 'I had side effects.' },
];

describe('visit topics', () => {
  it('only uses topics the selector offers', () => {
    const ids = CONCERN_OPTIONS.map((c) => c.id);
    for (const t of [...QUESTION_IDEAS.flatMap((q) => q.topics), ...questionTopics('fai'), ...questionTopics('adh-x')]) expect(ids).toContain(t);
  });

  it('starts with the questions from her data and leaves out the ones she already has', () => {
    const all = visitSuggestions(data, 'es', ['Llevo 50 días sin regla.']);
    expect(all.map((s) => s.id)).toEqual(['side-effects-abc', ...QUESTION_IDEAS.map((q) => q.id).filter((id) => id !== 'idea-lining')]);
    expect(pickSuggestions(all, []).map((s) => s.id)).toEqual(['side-effects-abc']);
  });

  it('filters by the chosen topics', () => {
    const all = visitSuggestions(data, 'es', []);
    expect(pickSuggestions(all, ['irregular_cycle']).map((s) => s.id)).toEqual(['period-gap']);
    expect(pickSuggestions(all, ['fertility'])).toEqual([]);
    expect(pickSuggestions(visitSuggestions([], 'es', []), ['irregular_cycle']).map((s) => s.id)).toEqual(['idea-lining']);
  });
});

describe('adoptGeneralConcerns', () => {
  it('moves the topics chosen before scheduling to the new appointment', () => {
    const state = { ...emptyContinuityState(), concernsByVisit: { __general__: ['acne'] } };
    expect(adoptGeneralConcerns(state, 'a1').concernsByVisit).toEqual({ a1: ['acne'] });
  });

  it('keeps the topics the appointment already has', () => {
    const state = { ...emptyContinuityState(), concernsByVisit: { __general__: ['acne'], a1: ['labs'] } };
    expect(adoptGeneralConcerns(state, 'a1')).toBe(state);
    const none = emptyContinuityState();
    expect(adoptGeneralConcerns(none, 'a1')).toBe(none);
  });
});

describe('visitOnOrBefore', () => {
  const visits = [{ id: 'a', date: '2026-08-14' }, { id: 'b', date: '2026-11-27' }, { id: 'c', date: '2026-12-28' }];
  it('takes the latest visit up to the day, when it is recent', () => {
    expect(visitOnOrBefore(visits, '2026-11-27')?.id).toBe('b');
    expect(visitOnOrBefore(visits, '2026-12-01')?.id).toBe('b');
    expect(visitOnOrBefore(visits, '2026-10-20')).toBeNull();
    expect(visitOnOrBefore(visits, '2026-01-01')).toBeNull();
  });
});
