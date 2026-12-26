import { daysUntil } from './appointments';

export interface VisitFeedback {
  /** Whether she took the report to the visit. */
  brought: boolean | null;
  /** What the clinician did with it, as she saw it. */
  useful: 'yes' | 'somewhat' | 'not_seen' | null;
  dismissed?: boolean;
}

/** Days after the visit during which the home screen asks about it. */
export const FEEDBACK_PROMPT_DAYS = 7;

export const FEEDBACK_TEXT = {
  es: { brought: '¿Llevaste el informe?', useful: '¿Le sirvió a tu médica?', yes: 'Sí', no: 'No', answers: { yes: 'Sí', somewhat: 'Lo miró un poco', not_seen: 'No lo miró' } },
  en: { brought: 'Did you bring the report?', useful: 'Was it useful to your doctor?', yes: 'Yes', no: 'No', answers: { yes: 'Yes', somewhat: 'They glanced at it', not_seen: "They didn't look at it" } },
} as const;

export function feedbackDone(f: VisitFeedback | undefined): boolean {
  return !!f && (!!f.dismissed || f.brought === false || (f.brought === true && f.useful != null));
}

export function showFeedbackPrompt(visitDate: string, today: string, f: VisitFeedback | undefined): boolean {
  const days = -daysUntil(visitDate, today);
  return days >= 1 && days <= FEEDBACK_PROMPT_DAYS && !feedbackDone(f);
}

/** Only the two answers: no name, date or health data. */
export function feedbackText(f: VisitFeedback, lang: 'es' | 'en'): string {
  const t = FEEDBACK_TEXT[lang];
  return [
    f.brought != null && `${t.brought} ${f.brought ? t.yes : t.no}`,
    f.brought && f.useful && `${t.useful} ${t.answers[f.useful]}`,
  ].filter(Boolean).join('\n');
}
