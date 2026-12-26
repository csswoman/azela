'use client';

import React from 'react';
import { daysUntil } from '@/lib/pmos/appointments';
import { VISIT_NOTES_DAYS } from '@/lib/pmos/visitContinuity';
import { FEEDBACK_TEXT, feedbackDone, feedbackText, type VisitFeedback } from '@/lib/pmos/visitFeedback';
import type { Visit } from './useVisit';
import { cardBtn, plain, shortDay, softBtn, sub, textLink, title } from './ui';

function Question({ label, options }: { label: string; options: { label: string; on: boolean; pick: () => void }[] }) {
  return (
    <fieldset className="flex min-w-0 flex-col gap-2">
      <legend className="mb-2 text-base font-semibold">{label}</legend>
      <div className="flex flex-wrap gap-2">
        {options.map((o) => (
          <button key={o.label} type="button" aria-pressed={o.on} onClick={o.pick} className={o.on ? `${cardBtn} !bg-foreground !text-background` : softBtn}>{o.label}</button>
        ))}
      </div>
    </fieldset>
  );
}

/** Two questions once the visit has passed. The answers stay on this device. */
export function VisitFeedbackCard({ visit }: { visit: Visit }) {
  const { lang, today, lastVisit, feedback, setFeedback, notify } = visit;
  const es = lang === 'es';
  if (!lastVisit || daysUntil(lastVisit.date, today) < -VISIT_NOTES_DAYS || feedback?.dismissed) return null;
  const t = FEEDBACK_TEXT[lang];
  const done = feedbackDone(feedback);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(feedbackText(feedback!, lang));
      notify(es ? 'Respuestas copiadas' : 'Answers copied');
    } catch {
      notify(es ? 'No se pudieron copiar' : 'Could not copy them');
    }
  };
  return (
    <section aria-labelledby="visit-feedback-title" className={plain}>
      <div>
        <h2 id="visit-feedback-title" className={title}>{es ? '¿Cómo fue tu consulta?' : 'How was your visit?'}</h2>
        <p className={sub}>{[shortDay(lastVisit.date, lang, today), lastVisit.specialty].filter(Boolean).join(', ')}</p>
      </div>
      <Question label={t.brought} options={[
        { label: t.yes, on: feedback?.brought === true, pick: () => setFeedback({ brought: true }) },
        { label: t.no, on: feedback?.brought === false, pick: () => setFeedback({ brought: false, useful: null }) },
      ]} />
      {feedback?.brought && (
        <Question label={t.useful} options={(Object.keys(t.answers) as NonNullable<VisitFeedback['useful']>[]).map((id) => ({
          label: t.answers[id], on: feedback.useful === id, pick: () => setFeedback({ useful: id }),
        }))} />
      )}
      {done ? (
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <button type="button" className={softBtn} onClick={() => document.getElementById('visit-observations')?.scrollIntoView({ block: 'start' })}>{es ? 'Anotar indicaciones' : 'Write down indications'}</button>
          <button type="button" className={textLink} onClick={() => void copy()}>{es ? 'Copiar mis respuestas' : 'Copy my answers'}</button>
        </div>
      ) : (
        <button type="button" className={`${textLink} self-start`} onClick={() => setFeedback({ dismissed: true })}>{es ? 'Ahora no' : 'Not now'}</button>
      )}
      <p className={sub}>{es ? 'Se guardan en este dispositivo. Solo salen si las copias y las envías.' : 'Saved on this device. They only leave it if you copy and send them.'}</p>
    </section>
  );
}
