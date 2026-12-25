'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { Icon } from '@/components/ui/Icon';
import { Dialog } from '@/components/ui/Dialog';
import { toLocalISO } from '@/lib/medications/schedule';
import { LAB_MARKERS, effectiveRange, formatRange, markerStatus } from '@/lib/pmos/metrics';
import { CONCERN_OPTIONS } from '@/lib/pmos/visitContinuity';
import { pickSuggestions } from '@/lib/pmos/visitTopics';
import type { DoctorQuestion, Visit } from './useVisit';
import { Bubble, KIND_LOOK, NO_KIND_LOOK, SuggestionCard, TOPIC_LOOK, field, plain, primaryBtn, shortDay, sub, suggestionRow, title, toneVars, type Tone } from './ui';

export function DuringTab({ visit, onFinish }: { visit: Visit; onFinish: () => void }) {
  const { lang, questions, topics } = visit;
  const es = lang === 'es';
  const [currentId, setCurrentId] = useState<string | null>(null);
  const [results, setResults] = useState(false);
  const current = questions.find((q) => q.id === currentId) ?? questions.find((q) => !q.done) ?? questions[0];
  const sideBtn = 'flex min-h-14 w-full items-center gap-3 rounded-full bg-card py-1.5 pl-1.5 pr-5 text-left text-[15px] font-semibold hover:bg-segmented transition-colors cursor-pointer';
  return (
    <div className="grid items-start gap-4 sm:gap-5 lg:grid-cols-[minmax(0,1fr)_340px]">
      {current ? <Focus visit={visit} question={current} onPick={setCurrentId} /> : <FirstQuestion visit={visit} />}
      <div className="flex min-w-0 flex-col gap-4">
        {topics.length > 0 && (
          <section className={`${plain} !gap-3`}><h2 className="text-base font-semibold">{es ? 'Temas clave' : 'Key topics'}</h2><TopicChips ids={topics} lang={lang} /></section>
        )}
        <QuickNote visit={visit} />
        <button type="button" onClick={() => setResults(true)} style={toneVars('agua')} className={sideBtn}><Bubble icon="science" />{es ? 'Resultados anteriores' : 'Previous results'}</button>
        <button type="button" onClick={onFinish} style={toneVars('verde')} className={sideBtn}><Bubble icon="check" />{es ? 'Terminé la consulta' : 'My visit is over'}</button>
      </div>
      {results && <ResultsDialog visit={visit} onClose={() => setResults(false)} />}
    </div>
  );
}

export function TopicChips({ ids, lang }: { ids: string[]; lang: Visit['lang'] }) {
  return (
    <ul className="flex flex-wrap gap-2">
      {CONCERN_OPTIONS.filter((c) => ids.includes(c.id)).map((c) => (
        <li key={c.id} style={toneVars(TOPIC_LOOK[c.id].tone)} className="inline-flex items-center gap-1.5 rounded-full bg-[var(--c1)] px-3 py-1.5 text-sm font-semibold text-[var(--ct)]"><Icon name={TOPIC_LOOK[c.id].icon} size={16} />{c[lang]}</li>
      ))}
    </ul>
  );
}

const focusCard = 'flex min-h-[380px] min-w-0 flex-col gap-5 rounded-card bg-[var(--c1)] p-5 sm:p-8';
const big = 'text-[25px] sm:text-[31px] font-semibold leading-[1.22] tracking-tight text-pretty [overflow-wrap:anywhere]';

/** One question at a time, in large type, so it can be read with the phone on the desk. */
function Focus({ visit, question: q, onPick }: { visit: Visit; question: DoctorQuestion; onPick: (id: string) => void }) {
  const { lang, questions, notify } = visit;
  const es = lang === 'es';
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [savedId, setSavedId] = useState<string | null>(null);
  const index = questions.findIndex((x) => x.id === q.id);
  const answered = questions.filter((x) => x.done).length;
  const tone: Tone = q.done ? 'verde' : visit.isHigh(q.id) ? 'rosa' : 'agua';
  const draft = (drafts[q.id] ?? '').trim() || null;
  const changed = drafts[q.id] !== undefined && draft !== (q.answer ?? null);
  const saveAnswer = async () => {
    if (!changed) return;
    await visit.updateQuestion(q.id, { answer: draft });
    setSavedId(q.id);
  };
  const markAnswered = () => {
    void visit.updateQuestion(q.id, { done: true, ...(changed ? { answer: draft } : {}) });
    const next = questions.slice(index + 1).find((x) => !x.done) ?? questions.find((x) => !x.done && x.id !== q.id);
    if (next) onPick(next.id);
    else { onPick(q.id); notify(es ? 'Respondiste todas tus preguntas' : 'You answered all your questions'); }
  };
  const step = 'grid size-[52px] shrink-0 place-items-center rounded-full bg-card cursor-pointer disabled:opacity-40 disabled:cursor-default';
  return (
    <section style={toneVars(tone)} className={focusCard}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div role="group" aria-label={es ? 'Preguntas' : 'Questions'} className="flex flex-wrap gap-1.5">
          {questions.map((x, i) => (
            <button key={x.id} type="button" aria-current={x.id === q.id ? 'true' : undefined} onClick={() => onPick(x.id)}
              aria-label={`${es ? 'Pregunta' : 'Question'} ${i + 1}${x.done ? (es ? ', respondida' : ', answered') : ''}`}
              className={`grid size-11 place-items-center rounded-full font-semibold cursor-pointer ${x.done ? 'bg-verde text-white dark:text-[#2A1A22]' : x.id === q.id ? 'bg-foreground text-background' : 'bg-card'} ${x.id === q.id ? 'ring-2 ring-foreground ring-offset-2 ring-offset-[var(--c1)]' : ''}`}>
              {x.done ? <Icon name="check" size={19} weight="bold" /> : i + 1}
            </button>
          ))}
        </div>
        <span className={sub}>{answered === questions.length ? (es ? 'Todas respondidas' : 'All answered') : es ? `${answered} de ${questions.length} ${questions.length === 1 ? 'respondida' : 'respondidas'}` : `${answered} of ${questions.length} answered`}</span>
      </div>
      <h2 className={big}>{q.question}</h2>
      <textarea key={q.id} value={drafts[q.id] ?? q.answer ?? ''} maxLength={2000} onBlur={() => void saveAnswer()}
        onChange={(e) => { setDrafts((prev) => ({ ...prev, [q.id]: e.target.value })); setSavedId(null); }}
        placeholder={es ? 'Escribe lo que te respondió' : 'Write what they answered'} aria-label={`${es ? 'Respuesta para' : 'Answer for'} ${q.question}`}
        className={`${field} min-h-28 flex-1 !bg-card`} />
      <p role="status" className={`${sub} -mt-3 min-h-5`}>{savedId === q.id && !changed ? (es ? 'Respuesta guardada' : 'Answer saved') : ''}</p>
      <div className="mt-auto flex gap-2">
        <button type="button" disabled={index === 0} onClick={() => onPick(questions[index - 1].id)} aria-label={es ? 'Pregunta anterior' : 'Previous question'} className={step}><Icon name="chevron_left" size={22} /></button>
        {q.done
          ? <button type="button" onClick={() => { onPick(q.id); void visit.updateQuestion(q.id, { done: false }); }} className="min-h-[52px] flex-1 rounded-full bg-card text-base font-semibold cursor-pointer">{es ? 'Reabrir' : 'Reopen'}</button>
          : <button type="button" onClick={markAnswered} className={`${primaryBtn} !min-h-[52px] flex-1 text-base`}>{es ? 'Respondida' : 'Answered'}</button>}
        <button type="button" disabled={index === questions.length - 1} onClick={() => onPick(questions[index + 1].id)} aria-label={es ? 'Pregunta siguiente' : 'Next question'} className={step}><Icon name="chevron_right" size={22} /></button>
      </div>
    </section>
  );
}

function FirstQuestion({ visit }: { visit: Visit }) {
  const { lang, topics, suggestions } = visit;
  const es = lang === 'es';
  const [text, setText] = useState('');
  const picked = pickSuggestions(suggestions, topics);
  const shown = (picked.length ? picked : suggestions).slice(0, 4);
  const label = es ? 'Escribe una pregunta' : 'Write a question';
  return (
    <section style={toneVars('rosa')} className={focusCard}>
      <h2 className={big}>{es ? '¿Qué quieres preguntar primero?' : 'What do you want to ask first?'}</h2>
      <p className="text-[15px] text-muted-foreground">{shown.length ? (es ? 'Aún no tienes preguntas. Escribe una o toca una sugerencia para empezar.' : 'You have no questions yet. Write one or tap a suggestion to start.') : (es ? 'Aún no tienes preguntas. Escribe una para empezar.' : 'You have no questions yet. Write one to start.')}</p>
      <form className="flex gap-2" onSubmit={async (e) => { e.preventDefault(); if (await visit.addQuestion(text)) setText(''); }}>
        <input value={text} onChange={(e) => setText(e.target.value)} maxLength={500} placeholder={label} aria-label={label} className={`${field} !bg-card`} />
        <button type="submit" disabled={!text.trim()} className={`${primaryBtn} !min-h-12`}>{es ? 'Añadir' : 'Add'}</button>
      </form>
      {shown.length > 0 && <div className={suggestionRow}>{shown.map((s) => <SuggestionCard key={s.id} text={s.text} {...(TOPIC_LOOK[s.topics[0]] ?? { icon: 'help', tone: 'rosa' as Tone })} onCard onAdd={() => void visit.addQuestion(s.text)} />)}</div>}
    </section>
  );
}

function QuickNote({ visit }: { visit: Visit }) {
  const { lang, observations, notify } = visit;
  const es = lang === 'es';
  const [text, setText] = useState('');
  const [saving, setSaving] = useState(false);
  const todays = observations.items.filter((o) => !o.symptom_key && toLocalISO(new Date(o.created_at)) === visit.today);
  const label = es ? 'Indicación' : 'Indication';
  return (
    <section className={plain}>
      <div><h2 className={title}>{es ? 'Anotar al vuelo' : 'Quick note'}</h2><p className={sub}>{es ? 'Al salir puedes convertirlo en una tarea.' : 'Afterwards you can turn it into a task.'}</p></div>
      {todays.length > 0 && (
        <ul className="flex flex-col gap-2">
          {todays.map((o) => <li key={o.id} style={toneVars((o.kind ? KIND_LOOK[o.kind] : NO_KIND_LOOK).tone)} className="rounded-3xl rounded-tl-md bg-[var(--c1)] px-3.5 py-3 text-[15px] font-medium leading-snug [overflow-wrap:anywhere]">{o.question}</li>)}
        </ul>
      )}
      <form className="flex gap-2" onSubmit={async (e) => {
        e.preventDefault();
        if (!text.trim() || saving) return;
        setSaving(true);
        if (await observations.add({ question: text.trim(), kind: 'general_indication', next_appointment_date: null, include_in_report: false })) { setText(''); notify(es ? 'Guardada en Después' : 'Saved in After'); }
        setSaving(false);
      }}>
        <input value={text} onChange={(e) => setText(e.target.value)} maxLength={500} placeholder={es ? 'Ej. Repetir HbA1c en 3 meses' : 'e.g. Repeat HbA1c in 3 months'} aria-label={label} className={field} />
        <button type="submit" disabled={saving || !text.trim()} aria-label={es ? 'Guardar nota' : 'Save note'} className={`${primaryBtn} !size-12 shrink-0 !px-0`}><Icon name="add" size={22} /></button>
      </form>
    </section>
  );
}

function ResultsDialog({ visit, onClose }: { visit: Visit; onClose: () => void }) {
  const { lang, data, hideNumbers, lastVisit, today } = visit;
  const es = lang === 'es';
  const meds = data?.medications.filter((m) => m.active !== false) ?? [];
  const latest = new Map([...(data?.labs ?? [])].sort((a, b) => a.date.localeCompare(b.date)).map((l) => [l.marker, l]));
  const labs = [...latest.values()].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 10);
  const words = { ok: es ? 'En rango' : 'In range', high: es ? 'Por encima' : 'Above', low: es ? 'Por debajo' : 'Below' };
  return (
    <Dialog title={es ? 'Resultados anteriores' : 'Previous results'} onClose={onClose}>
      {meds.length > 0 && (
        <>
          <h3 className="text-base font-semibold">{es ? 'Medicación activa' : 'Active medication'}</h3>
          <ul style={toneVars('lila')} className="flex flex-wrap gap-2">
            {meds.map((m) => <li key={m.id} className="inline-flex items-center gap-1.5 rounded-full bg-[var(--c1)] px-3 py-1.5 text-sm font-semibold text-[var(--ct)]"><Icon name="medication" size={16} />{m.name}{!hideNumbers && m.dose ? `, ${m.dose}` : ''}</li>)}
          </ul>
        </>
      )}
      {labs.length > 0 ? (
        <>
          <h3 className="text-base font-semibold">{es ? 'Análisis' : 'Labs'}</h3>
          <ul className="flex flex-col gap-2">
            {labs.map((l) => {
              const info = LAB_MARKERS.find((m) => m.key === l.marker);
              const own = { low: l.ref_low ?? null, high: l.ref_high ?? null };
              const status = info ? markerStatus(info, l.value, own) : 'none';
              const range = info ? effectiveRange(info, own) : null;
              const rangeText = range && !hideNumbers ? formatRange(range.low, range.high, '', lang) : '';
              return (
                <li key={l.marker} style={toneVars(status === 'ok' ? 'verde' : status === 'none' ? 'agua' : 'durazno')} className="flex items-center gap-3 rounded-[22px] bg-secondary p-3">
                  <Bubble icon="science" />
                  <span className="min-w-0 flex-1"><span className="block font-semibold leading-tight">{info ? (es ? info.labelEs : info.label) : l.marker}</span><span className="block text-[13px] text-muted-foreground">{shortDay(l.date, lang, today)}{rangeText && (es ? `, rango ${rangeText}` : `, range ${rangeText}`)}</span></span>
                  <span className="shrink-0 text-right">{!hideNumbers && <span className="block font-semibold">{l.value} {info?.unit ?? ''}</span>}{status !== 'none' && <span className="block text-[13px] font-semibold text-[var(--ct)]">{words[status]}</span>}</span>
                </li>
              );
            })}
          </ul>
        </>
      ) : (
        <>
          <p className={sub}>{es ? 'Aún no tienes análisis registrados. Cuando los añadas, los tendrás a mano durante la cita.' : 'No lab results logged yet. Once you add them, you will have them at hand during the visit.'}</p>
          <Link href="/pmos?tab=labs" className={`${primaryBtn} self-start`}>{es ? 'Registrar resultados' : 'Log results'}</Link>
        </>
      )}
      {lastVisit?.summary && (
        <div className="rounded-[22px] bg-rosa-soft p-4">
          <h3 className="text-base font-semibold">{es ? `Tu cita del ${shortDay(lastVisit.date, lang, today)}` : `Your visit on ${shortDay(lastVisit.date, lang, today)}`}</h3>
          <p className="mt-1 whitespace-pre-line text-[15px]">{lastVisit.summary}</p>
        </div>
      )}
    </Dialog>
  );
}
