'use client';

import React, { useState } from 'react';
import Image from 'next/image';
import { Icon } from '@/components/ui/Icon';
import { toLocalISO } from '@/lib/medications/schedule';
import { nextAppointment } from '@/lib/pmos/appointments';
import { visitOnOrBefore } from '@/lib/pmos/visitContinuity';
import { observationKindLabel } from '@/lib/pmos/visitObservations';
import { Details } from './AppointmentCard';
import { TopicChips } from './DuringTab';
import { TaskList } from './TaskList';
import type { Visit } from './useVisit';
import { DateLeaf, KIND_LOOK, NO_KIND_LOOK, longDay, observationLines, plain, primaryBtn, shortDay, sub, title, toneVars } from './ui';

export function HistoryTab({ visit, onPrepare }: { visit: Visit; onPrepare: () => void }) {
  const { lang, today, appointments, questions, tasks, observations, concernsByVisit, hideNumbers } = visit;
  const es = lang === 'es';
  const [selected, setSelected] = useState<string | null>(null);
  if (visit.appointmentsLoading) return null;
  if (!appointments.length) {
    return (
      <section className="flex flex-col overflow-hidden rounded-card bg-card sm:flex-row">
        <div className="relative h-52 bg-rosa-soft sm:h-[340px] sm:w-[44%]">
          <Image src="/Retrato sereno con taza de cerámica-1.webp" alt="" fill sizes="(min-width: 640px) 44vw, 100vw" className="object-cover object-[50%_12%]" />
        </div>
        <div className="flex flex-1 flex-col items-start justify-center gap-4 p-5 sm:p-8">
          <h2 className="text-[26px] font-semibold leading-tight tracking-tight text-balance">{es ? 'Tu primera consulta quedará aquí' : 'Your first visit will be kept here'}</h2>
          <p className="max-w-[44ch] text-base text-muted-foreground">{es ? 'De cada cita verás qué preguntaste, qué te respondieron y qué quedó pendiente.' : 'For each visit you will see what you asked, what they answered and what is still to do.'}</p>
          <button type="button" onClick={onPrepare} className={primaryBtn}>{es ? 'Agendar una cita' : 'Schedule an appointment'}</button>
        </div>
      </section>
    );
  }

  const visits = [...appointments].sort((a, b) => b.date.localeCompare(a.date));
  const pendingOf = (id: string) => tasks.filter((t) => t.appointmentId === id && !t.done).length;
  // Open on the last visit that already happened: the next one is in the other tabs.
  const v = visits.find((a) => a.id === selected) ?? visits.find((a) => a.date < today) ?? visits[0];
  const future = v.date >= today;
  const asked = questions.filter((q) => q.appointment_id === v.id);
  const itsTasks = tasks.filter((t) => t.appointmentId === v.id);
  // What she saved in Patterns is for the visit that comes next; indications come from the one before.
  const notes = observations.items.filter((o) => {
    const day = toLocalISO(new Date(o.created_at));
    return (o.symptom_key ? nextAppointment(appointments, day) : visitOnOrBefore(appointments, day))?.id === v.id;
  });
  const topics = concernsByVisit[v.id] ?? [];
  const text = v.summary || v.notes;
  return (
    <div className="flex flex-col gap-4 sm:gap-5">
      <section className={plain}>
        <div role="group" aria-label={es ? 'Tus consultas' : 'Your visits'} className="-mx-5 flex gap-2 overflow-x-auto px-5 py-1 scrollbar-hide sm:mx-0 sm:px-1">
          {visits.map((a) => {
            const n = pendingOf(a.id);
            const status = a.date >= today ? (es ? 'Próxima' : 'Upcoming') : n ? (es ? `${n} ${n === 1 ? 'pendiente' : 'pendientes'}` : `${n} to do`) : (es ? 'Sin pendientes' : 'Nothing left');
            const on = a.id === v.id;
            return (
              <button key={a.id} type="button" aria-pressed={on} onClick={() => setSelected(a.id)} style={toneVars(a.date >= today ? 'rosa' : 'lila')}
                className={`flex w-[148px] shrink-0 flex-col items-center gap-2 rounded-3xl px-2.5 pb-3 pt-3.5 text-center text-sm font-semibold leading-tight cursor-pointer ${on ? 'bg-[var(--c1)]' : 'hover:bg-secondary [&>span:first-child]:bg-secondary'}`}>
                <DateLeaf iso={a.date} lang={lang} small />
                <span className="max-w-full [overflow-wrap:anywhere]">{a.specialty || (es ? 'Consulta' : 'Visit')}
                  <span className="mt-0.5 block text-[13px] font-normal text-muted-foreground">{a.date.slice(0, 4) !== today.slice(0, 4) ? `${a.date.slice(0, 4)}. ` : ''}{status}</span></span>
              </button>
            );
          })}
        </div>
      </section>
      <div className="grid items-start gap-4 sm:gap-5 lg:grid-cols-2">
        <section className={plain}>
          <div className="flex flex-col gap-2"><h2 className={title}>{longDay(v.date, lang)}</h2><Details appointment={v} time /></div>
          {topics.length > 0 && <TopicChips ids={topics} lang={lang} />}
          {text && <p className="whitespace-pre-line rounded-[22px] bg-secondary p-3.5 text-[15px]">{text}</p>}
          <h3 className="text-base font-semibold">{future ? (es ? 'Lo que vas a preguntar' : 'What you will ask') : es ? 'Lo que preguntaste' : 'What you asked'}</h3>
          {asked.length ? (
            <ul className="flex flex-col gap-3">
              {asked.map((q) => (
                <li key={q.id} className="flex flex-col items-start gap-1.5 text-[15px] leading-snug [overflow-wrap:anywhere]">
                  <p className="max-w-[94%] rounded-[20px] rounded-bl-md bg-rosa-soft px-3.5 py-2.5 font-medium">{q.question}</p>
                  {q.answer && <p className="max-w-[94%] self-end whitespace-pre-line rounded-[20px] rounded-br-md bg-secondary px-3.5 py-2.5">{q.answer}</p>}
                </li>
              ))}
            </ul>
          ) : <p className={sub}>{es ? 'Sin preguntas en esta cita.' : 'No questions in this visit.'}</p>}
          {future && <button type="button" onClick={onPrepare} className={`${primaryBtn} self-start`}>{es ? 'Seguir preparando' : 'Keep preparing'}</button>}
        </section>
        <div className="flex min-w-0 flex-col gap-4 sm:gap-5">
          {notes.length > 0 && (
            <section className={plain}>
              <h2 className={title}>{es ? 'Indicaciones' : 'Indications'}</h2>
              <ul className="flex flex-col gap-2.5">
                {notes.map((o) => {
                  const look = o.kind ? KIND_LOOK[o.kind] : NO_KIND_LOOK;
                  return (
                    <li key={o.id} style={toneVars(look.tone)} className="flex flex-col gap-1.5 rounded-3xl rounded-tl-md bg-[var(--c1)] p-3.5">
                      <span className="flex items-center gap-2 text-[13px] font-semibold text-[var(--ct)]"><Icon name={look.icon} size={18} />{observationKindLabel(o.kind, lang) ?? (o.symptom_key ? (es ? 'Desde Patrones' : 'From Patterns') : es ? 'Nota' : 'Note')}</span>
                      <p className="text-[15px] font-medium leading-snug [overflow-wrap:anywhere]">{observationLines(o, lang, hideNumbers).main}</p>
                      {o.next_appointment_date && <p className={sub}>{es ? 'Próxima consulta' : 'Next visit'}: {shortDay(o.next_appointment_date, lang, today)}</p>}
                    </li>
                  );
                })}
              </ul>
            </section>
          )}
          {itsTasks.length > 0 && <section className={plain}><h2 className={title}>{es ? 'Seguimiento' : 'Follow-up'}</h2><TaskList visit={visit} tasks={itsTasks} compact /></section>}
          {!notes.length && !itsTasks.length && (
            <section style={toneVars('verde')} className="flex items-center gap-4 rounded-card bg-[var(--c1)] p-5">
              <span aria-hidden="true" className="grid size-[52px] shrink-0 place-items-center rounded-full bg-card text-[var(--ct)]"><Icon name={future ? 'calendar_month' : 'check'} size={24} /></span>
              <p className="text-[15px]">{future ? (es ? 'Aquí verás las indicaciones y tareas de esta cita.' : 'The indications and tasks from this visit will appear here.') : es ? 'Esta cita no dejó indicaciones ni tareas.' : 'This visit left no indications or tasks.'}</p>
            </section>
          )}
        </div>
      </div>
    </div>
  );
}
