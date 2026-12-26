import { describe, expect, it } from 'vitest';
import { feedbackDone, feedbackText, showFeedbackPrompt } from './visitFeedback';

describe('visit feedback', () => {
  it('is done when there is nothing left to ask', () => {
    expect(feedbackDone({ brought: false, useful: null })).toBe(true);
    expect(feedbackDone({ brought: true, useful: 'yes' })).toBe(true);
    expect(feedbackDone({ brought: null, useful: null, dismissed: true })).toBe(true);
    expect(feedbackDone({ brought: true, useful: null })).toBe(false);
    expect(feedbackDone(undefined)).toBe(false);
  });

  it('asks from the day after the visit for a week', () => {
    const on = (day: string) => showFeedbackPrompt('2026-12-10', `2026-12-${day}`, undefined);
    expect(['10', '11', '17', '18'].map(on)).toEqual([false, true, true, false]);
    expect(showFeedbackPrompt('2026-12-10', '2026-12-11', { brought: false, useful: null })).toBe(false);
  });

  it('copies only the answers', () => {
    expect(feedbackText({ brought: true, useful: 'somewhat' }, 'es')).toBe('¿Llevaste el informe? Sí\n¿Le sirvió a tu médica? Lo miró un poco');
    expect(feedbackText({ brought: false, useful: null }, 'en')).toBe('Did you bring the report? No');
  });
});
