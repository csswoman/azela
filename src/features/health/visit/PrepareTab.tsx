'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import { Icon } from '@/components/ui/Icon';
import { bringList } from '@/lib/pmos/appointments';
import { screeningInputFromOverview, screeningPlan, type ScreeningKey } from '@/lib/pmos/screening';
import { readScreeningOverrides } from '@/lib/pmos/screeningOverrides';
import { readPainReliefEpisodes, RELIEF_MEASURE_LABELS, summarizeActivityImpact } from '@/lib/cycle/painRelief';
import { CONCERN_OPTIONS, summarizeChangesSince } from '@/lib/pmos/visitContinuity';
import { pickSuggestions } from '@/lib/pmos/visitTopics';
import { symptomName } from '@/features/cycle/patterns/format';
import { useSymptomDetails } from '@/features/health/pmos/useConfiguredSymptoms';
import { AppointmentCard } from './AppointmentCard';
import { ReportSheet, ReportStrip } from './ReportSheet';
import { TaskList } from './TaskList';
import type { Report } from './useReport';
import type { Visit } from './useVisit';
import { CheckButton, IconPicker, SuggestionCard, TOPIC_LOOK, cardBtn, field, iconBtn, plain, primaryBtn, shortDay, sub, suggestionRow, textLink, tinted, title, toneVars, type Tone } from './ui';

const topicOptions = (lang: Visit['lang']) => CONCERN_OPTIONS.map((c) => ({ id: c.id, label: c[lang], ...TOPIC_LOOK[c.id] }));
const DEFAULT_LOOK = { icon: 'help', tone: 'rosa' as Tone };

export function PrepareTab({ visit, report, onOpenReport, onOpenTasks }: { visit: Visit; report: Report; onOpenReport: () => void; onOpenTasks: () => void }) {
  return (
    <div className="grid items-start gap-4 sm:gap-5 xl:grid-cols-[minmax(0,1fr)_340px]">
      <div className="flex min-w-0 flex-col gap-4 sm:gap-5">
        {visit.appointmentsAvailable && <AppointmentCard visit={visit} />}
        <Topics visit={visit} />
        <Questions visit={visit} />
        <Changes visit={visit} />
        <PendingAndPain visit={visit} onOpenTasks={onOpenTasks} />
        <SavedFromPatterns visit={visit} />
      </div>
      <div className="flex min-w-0 flex-col gap-4 sm:gap-5">
        <ReportStrip visit={visit} report={report} onOpen={onOpenReport} className="xl:hidden" />
        <div className="hidden xl:block"><ReportSheet visit={visit} report={report} /></div>
        {visit.showPmos && <Bring visit={visit} />}
      </div>
    </div>
  );
}

function Topics({ visit }: { visit: Visit }) {
  const es = visit.lang === 'es';
  return (
    <section className={plain}>
      <div>
        <h2 className={title}>{es ? '¿De qué quieres hablar?' : 'What do you want to talk about?'}</h2>
        <p className={sub}>{visit.showPmos ? (es ? 'Marca lo que más te preocupa y te sugerimos preguntas.' : 'Mark what worries you most and we suggest questions.') : (es ? 'Marca lo que más te preocupa para tenerlo a mano en la consulta.' : 'Mark what worries you most to keep it at hand during the visit.')}</p>
      </div>
      <IconPicker label={es ? 'Temas' : 'Topics'} options={topicOptions(visit.lang)} selected={visit.topics} onPick={visit.toggleTopic} className="grid-cols-3 min-[400px]:grid-cols-4 lg:grid-cols-6" />
    </section>
  );
}

function Questions({ visit }: { visit: Visit }) {
  const { lang, pending, topics, suggestions, isHigh, notify } = visit;
  const es = lang === 'es';
  const [text, setText] = useState('');
  const [all, setAll] = useState(false);
  const answered = visit.questions.filter((q) => q.done);
  const picked = pickSuggestions(suggestions, topics);
  const shown = all ? suggestions : picked;
  const rest = suggestions.length - shown.length;
  const lastTopic = CONCERN_OPTIONS.find((c) => c.id === topics.at(-1))?.[lang].toLowerCase();
  const placeholder = lastTopic ? (es ? `Tu pregunta sobre ${lastTopic}` : `Your question about ${lastTopic}`) : es ? 'Escribe una pregunta' : 'Write a question';
  const lookOf = (ids: string[]) => TOPIC_LOOK[ids.find((t) => topics.includes(t)) ?? ids[0]] ?? DEFAULT_LOOK;

  return (
    <section className={plain}>
      <div>
        <h2 className={title}>{es ? 'Tus preguntas' : 'Your questions'}{pending.length > 0 ? ` (${pending.length})` : ''}</h2>
        <p className={sub}>{pending.length ? (es ? 'La primera es la que harás primero. Van en tu informe.' : 'The first one is the one you ask first. They go in your report.') : (es ? 'Escribe lo que quieras preguntar. Va en tu informe.' : 'Write what you want to ask. It goes in your report.')}</p>
      </div>
      {pending.length > 0 && (
        <ol className="flex flex-col gap-2">
          {pending.map((q, i) => {
            const high = isHigh(q.id);
            const canMove = (step: -1 | 1) => pending[i + step] !== undefined && isHigh(pending[i + step].id) === high;
            return (
              <li key={q.id} className={`flex flex-wrap items-center gap-x-3 gap-y-1 rounded-3xl p-3 sm:flex-nowrap ${high ? 'bg-rosa-soft' : 'bg-secondary'}`}>
                <span className={`grid size-9 shrink-0 self-start place-items-center rounded-full font-semibold ${high ? 'bg-rosa text-white dark:text-[#2A1A22]' : 'bg-card text-foreground'}`}>{i + 1}</span>
                <p className="min-w-0 flex-1 text-base font-medium leading-snug [overflow-wrap:anywhere]">
                  {high && <span className="block text-[13px] font-semibold text-vino">{es ? 'Prioridad alta' : 'High priority'}</span>}{q.question}
                </p>
                <span className="flex max-sm:w-full max-sm:justify-end">
                  <button type="button" aria-pressed={high} onClick={() => visit.togglePriority(q.id)} aria-label={`${es ? 'Prioridad alta' : 'High priority'}: ${q.question}`} className={`${iconBtn} ${high ? '!text-vino' : ''}`}><Icon name="flag" size={19} weight={high ? 'fill' : 'regular'} /></button>
                  <button type="button" disabled={!canMove(-1)} onClick={() => visit.moveQuestion(q.id, -1)} aria-label={`${es ? 'Subir' : 'Move up'}: ${q.question}`} className={iconBtn}><Icon name="arrow_upward" size={19} /></button>
                  <button type="button" disabled={!canMove(1)} onClick={() => visit.moveQuestion(q.id, 1)} aria-label={`${es ? 'Bajar' : 'Move down'}: ${q.question}`} className={iconBtn}><Icon name="arrow_downward" size={19} /></button>
                  <button type="button" aria-label={`${es ? 'Eliminar' : 'Delete'}: ${q.question}`} className={iconBtn}
                    onClick={() => { void visit.removeQuestion(q.id); notify(es ? 'Pregunta eliminada' : 'Question deleted', () => visit.restoreQuestion(q)); }}><Icon name="close" size={19} /></button>
                </span>
              </li>
            );
          })}
        </ol>
      )}
      <form className="flex gap-2" onSubmit={async (e) => { e.preventDefault(); if (await visit.addQuestion(text)) setText(''); }}>
        <input value={text} onChange={(e) => setText(e.target.value)} maxLength={500} placeholder={placeholder} aria-label={placeholder} className={field} />
        <button type="submit" disabled={!text.trim()} className={`${primaryBtn} !min-h-12`}>{es ? 'Añadir' : 'Add'}</button>
      </form>
      {shown.length > 0 && (
        <>
          <h3 className="text-base font-semibold">{all ? (es ? 'Todas las sugerencias' : 'All suggestions') : topics.length ? (es ? 'Sobre lo que marcaste' : 'About what you marked') : es ? 'Según tus datos' : 'From your data'}</h3>
          <div className={suggestionRow}>
            {shown.map((s) => <SuggestionCard key={s.id} text={s.text} {...lookOf(s.topics)} note={s.fromData && (all || topics.length > 0) ? (es ? 'Según tus datos' : 'From your data') : undefined} onAdd={() => void visit.addQuestion(s.text)} />)}
          </div>
        </>
      )}
      {!all && topics.length > 0 && shown.length === 0 && rest > 0 && (
        <p className={sub}>{es ? `Aún no hay sugerencias sobre ${lastTopic}. Escribe la tuya arriba.` : `No suggestions about ${lastTopic} yet. Write your own above.`}</p>
      )}
      {(rest > 0 || (all && suggestions.length > picked.length)) && (
        <button type="button" onClick={() => setAll(!all)} className={`${textLink} self-start`}>
          {all ? (es ? 'Ver menos' : 'Show fewer') : es ? `Ver ${rest} ${rest === 1 ? 'sugerencia más' : 'sugerencias más'}` : `Show ${rest} more ${rest === 1 ? 'suggestion' : 'suggestions'}`}
        </button>
      )}
      {answered.length > 0 && (
        <>
          <h3 className="text-base font-semibold">{es ? 'Ya respondidas' : 'Already answered'}</h3>
          <ul className="flex flex-col gap-2">
            {answered.map((q) => (
              <li key={q.id} className="flex items-center gap-2 rounded-3xl bg-secondary px-3 py-2">
                <CheckButton done label={`${es ? 'Reabrir' : 'Reopen'}: ${q.question}`} onClick={() => void visit.updateQuestion(q.id, { done: false })} />
                <p className="min-w-0 flex-1 text-[15px] font-medium leading-snug">{q.question}{q.answer && <span className="block text-sm font-normal text-muted-foreground">{q.answer}</span>}</p>
                <button type="button" onClick={() => { void visit.removeQuestion(q.id); notify(es ? 'Pregunta eliminada' : 'Question deleted', () => visit.restoreQuestion(q)); }} aria-label={`${es ? 'Eliminar' : 'Delete'}: ${q.question}`} className={iconBtn}><Icon name="close" size={19} /></button>
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}

const CHANGE_TONE: Record<string, Tone> = { labs: 'agua', periods: 'rosa', doses: 'lila', side_effects: 'durazno', acne: 'rosa', symptoms: 'verde' };

function Changes({ visit }: { visit: Visit }) {
  const { lang, data, lastVisit, hideNumbers, today } = visit;
  const es = lang === 'es';
  if (!data || !lastVisit) return null;
  const changes = summarizeChangesSince(data, lastVisit.date, lang, hideNumbers);
  return (
    <section className={plain}>
      <div>
        <h2 className={title}>{es ? 'Cambios desde tu última cita' : 'Changes since your last visit'}</h2>
        <p className={sub}>{es ? `Del ${shortDay(lastVisit.date, lang, today)} a hoy.` : `From ${shortDay(lastVisit.date, lang, today)} to today.`}</p>
      </div>
      {changes.length === 0 ? <p className={sub}>{es ? 'No hay nuevos registros de análisis, ciclos, dosis o síntomas desde esa fecha.' : 'No new lab, cycle, dose, or symptom records since that date.'}</p> : (
        <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3">
          {changes.map((c) => {
            const look = `flex h-full flex-col gap-1 rounded-[22px] bg-[var(--c1)] p-3.5 text-[13px] leading-snug text-muted-foreground`;
            const body = <><Icon name={c.icon} size={22} className="mb-1 text-[var(--ct)]" /><b className="text-base font-semibold leading-tight text-foreground">{c.label}</b><span>{c.detail}</span></>;
            return <li key={c.id} style={toneVars(CHANGE_TONE[c.id] ?? 'verde')} className="max-sm:last:odd:col-span-2">{c.href ? <Link href={c.href} className={`${look} hover:opacity-85`}>{body}</Link> : <div className={look}>{body}</div>}</li>;
          })}
        </ul>
      )}
    </section>
  );
}

function PendingAndPain({ visit, onOpenTasks }: { visit: Visit; onOpenTasks: () => void }) {
  const { lang, userId, tasks, upcoming, lastVisit, hideNumbers } = visit;
  const es = lang === 'es';
  const { details } = useSymptomDetails();
  const pain = useMemo(() => summarizeActivityImpact(readPainReliefEpisodes(userId), details, lang), [userId, details, lang]);
  const left = tasks.filter((t) => !t.done && (!lastVisit || t.appointmentId === lastVisit.id || t.appointmentId !== upcoming?.id));
  const hasPain = pain.highInterferenceDays > 0 || pain.episodeCount > 0;
  if (!left.length && !hasPain) return null;
  const facts: { icon: string; main: string; hint: string }[] = hideNumbers ? [
    { icon: 'healing', main: es ? 'Actividades' : 'Activities', hint: pain.highInterferenceDays ? (es ? 'hubo días con impacto alto' : 'there were high-impact days') : (es ? 'sin días de impacto alto' : 'no high-impact days') },
  ] : [
    { icon: 'healing', main: es ? `${pain.highInterferenceDays} de ${pain.evaluatedDays || pain.highInterferenceDays} días` : `${pain.highInterferenceDays} of ${pain.evaluatedDays || pain.highInterferenceDays} days`, hint: es ? 'con impacto alto' : 'with high impact' },
    { icon: 'schedule', main: es ? `${pain.episodeCount} ${pain.episodeCount === 1 ? 'episodio' : 'episodios'}` : `${pain.episodeCount} ${pain.episodeCount === 1 ? 'episode' : 'episodes'}`, hint: pain.pendingCount ? (es ? `${pain.pendingCount} sin evaluar` : `${pain.pendingCount} not rated`) : (es ? 'de alivio' : 'of relief') },
  ];
  if (pain.topMeasure) facts.splice(1, 0, { icon: RELIEF_MEASURE_LABELS[pain.topMeasure].icon, main: RELIEF_MEASURE_LABELS[pain.topMeasure][lang], hint: es ? 'lo que más usaste' : 'what you used most' });
  return (
    <div className={`grid gap-4 sm:gap-5 ${left.length && hasPain ? 'lg:grid-cols-2' : ''}`}>
      {left.length > 0 && (
        <section className={plain}>
          <div className="flex flex-wrap items-center justify-between gap-x-3">
            <h2 className={title}>{es ? 'Te quedó pendiente' : 'Still to do'}</h2>
            <button type="button" onClick={onOpenTasks} className={textLink}>{es ? 'Ver tareas' : 'View tasks'}</button>
          </div>
          <TaskList visit={visit} tasks={left.slice(0, 4)} compact />
        </section>
      )}
      {hasPain && (
        <section style={toneVars('rosa')} className={tinted}>
          <div>
            <h2 className={title}>{es ? 'Dolor y alivio' : 'Pain and relief'}</h2>
            <p className={sub}>{es ? 'Cómo afectó tus actividades y qué probaste.' : 'How it affected your activities and what you tried.'}</p>
          </div>
          <ul className="grid grid-cols-3 gap-2">
            {facts.map((f) => (
              <li key={f.icon} className="flex min-w-0 flex-col items-center gap-2 text-center text-sm font-semibold leading-tight">
                <span aria-hidden="true" className="grid size-14 place-items-center rounded-full bg-card text-[var(--ct)]"><Icon name={f.icon} size={25} /></span>
                <span>{f.main}<span className="mt-0.5 block text-[13px] font-normal text-muted-foreground">{f.hint}</span></span>
              </li>
            ))}
          </ul>
          {pain.visitQuestion && !visit.questions.some((q) => q.question === pain.visitQuestion) && (
            <button type="button" onClick={() => void visit.addQuestion(pain.visitQuestion!)} className={`${cardBtn} mt-auto self-start`}><Icon name="add" size={18} />{es ? 'Añadir como pregunta' : 'Add as a question'}</button>
          )}
        </section>
      )}
    </div>
  );
}

function SavedFromPatterns({ visit }: { visit: Visit }) {
  const { lang, observations } = visit;
  const es = lang === 'es';
  const saved = observations.items.filter((o) => o.symptom_key);
  const included = saved.filter((o) => o.include_in_report).length;
  const names = [...new Set(saved.map((o) => symptomName(o.symptom_key!, lang)))].join(', ');
  const status = included === saved.length ? (es ? 'Lo guardaste en Patrones y va en tu informe.' : 'You saved it in Patterns and it goes in your report.')
    : (es ? 'Lo guardaste en Patrones. En «Después» eliges si va en tu informe.' : 'You saved it in Patterns. In “After” you choose if it goes in your report.');
  return (
    <section style={toneVars('lila')} className="flex flex-wrap items-center gap-4 rounded-card bg-[var(--c1)] p-5">
      <span aria-hidden="true" className="grid size-[52px] shrink-0 place-items-center rounded-full bg-card text-[var(--ct)]"><Icon name="trending_up" size={24} /></span>
      <div className="min-w-[140px] flex-1">
        <h2 className="text-base font-semibold leading-tight">{names || (es ? 'Guardado desde Patrones' : 'Saved from Patterns')}</h2>
        <p className={sub}>{saved.length ? status : (es ? 'Suma un síntoma o tus ciclos a lo que quieres comentar.' : 'Add a symptom or your cycles to what you want to discuss.')}</p>
      </div>
      <Link href="/trends" className={cardBtn} aria-label={es ? 'Elegir en Patrones' : 'Choose in Patterns'}>{es ? 'Elegir' : 'Choose'}</Link>
    </section>
  );
}

const SCREENING: Record<ScreeningKey, { icon: string; es: [string, string]; en: [string, string] }> = {
  glucose: { icon: 'glucose', es: ['Glucosa', 'HbA1c, en ayunas o curva'], en: ['Glucose', 'HbA1c, fasting or tolerance test'] },
  lipids: { icon: 'science', es: ['Perfil lipídico', 'Colesterol y triglicéridos'], en: ['Lipid profile', 'Cholesterol and triglycerides'] },
  blood_pressure: { icon: 'monitor_heart', es: ['Presión arterial', 'Una toma reciente'], en: ['Blood pressure', 'A recent reading'] },
  vitamin_b12: { icon: 'medication', es: ['Vitamina B12', 'Por la metformina'], en: ['Vitamin B12', 'Because of metformin'] },
};

function Bring({ visit }: { visit: Visit }) {
  const { lang, data, userId } = visit;
  const overrides = useMemo(() => readScreeningOverrides(userId), [userId]);
  const es = lang === 'es';
  if (!data) return null;
  const { screenings } = bringList(screeningPlan({ ...screeningInputFromOverview(data), overrides }, data.today), []);
  return (
    <section style={toneVars('agua')} className={tinted}>
      <div>
        <h2 className={title}>{es ? 'Qué llevar' : 'What to bring'}</h2>
        <p className={sub}>{screenings.length ? (es ? 'Controles que faltan o están atrasados.' : 'Check-ups that are missing or overdue.') : (es ? 'No tienes controles pendientes. Tus preguntas van en el informe.' : 'No pending check-ups. Your questions go in the report.')}</p>
      </div>
      {screenings.length > 0 && (
        <>
          <ul className={`grid gap-x-2 gap-y-4 ${screenings.length === 3 ? 'grid-cols-3' : 'grid-cols-2'}`}>
            {screenings.map((k) => (
              <li key={k} className="flex min-w-0 flex-col items-center gap-2 text-center text-sm font-semibold leading-tight">
                <span aria-hidden="true" className="grid size-[68px] place-items-center rounded-full border-2 border-dashed border-[var(--c)] bg-card text-[var(--ct)]"><Icon name={SCREENING[k].icon} size={28} /></span>
                <span>{SCREENING[k][lang][0]}<span className="mt-0.5 block text-[13px] font-normal text-muted-foreground">{SCREENING[k][lang][1]}</span></span>
              </li>
            ))}
          </ul>
          <Link href="/pmos?tab=labs" className={`${cardBtn} self-start`}>{es ? 'Registrar resultados' : 'Log results'}</Link>
        </>
      )}
    </section>
  );
}
