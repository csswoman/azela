'use client';
import React, { useCallback, useEffect, useState } from 'react';
import { AccountScope } from '@/components/AccountScope';
import { VisitObservations } from './VisitObservations';
import { Icon } from '@/components/ui/Icon';
import { supabase } from '@/lib/supabase';
import type { PMOSOverviewData } from '@/hooks/usePMOSOverview';
import { useAppointments } from '@/hooks/useAppointments';
import { nextAppointment } from '@/lib/pmos/appointments';
import { toLocalISO } from '@/lib/medications/schedule';
import { useDisplayPrefs } from '@/hooks/useDisplayPrefs';
import { insightsFromOverview } from '@/lib/pmos/overviewInsights';
import { suggestQuestions } from '@/lib/pmos/suggestedQuestions';
import { AfterVisitCard, BringCard, NextAppointmentCard } from './AppointmentSection';
import DoctorReportCard from './DoctorReportCard';
import { Panel, primaryBtn, type Lang } from './ui';

export interface DoctorQuestion { id: string; question: string; answer: string | null; done: boolean; created_at: string }

const SUGGESTIONS = {
  es: [
    '¿Mis análisis muestran resistencia a la insulina?',
    '¿Cada cuánto reviso glucosa, lípidos y presión?',
    '¿Necesito algo para proteger mi endometrio si paso meses sin regla?',
    '¿Debería revisar mi vitamina B12 por la metformina?',
    '¿Qué opciones tengo para el acné o el vello además de lo que tomo?',
  ],
  en: [
    'Do my labs show insulin resistance?',
    'How often should I check glucose, lipids and blood pressure?',
    'Do I need anything to protect my uterine lining if I go months without a period?',
    'Should I check my vitamin B12 because of metformin?',
    'What options do I have for acne or hair growth besides what I take?',
  ],
};

const T = {
  es: {
    title: 'Prepara tu consulta', sub: 'Anota preguntas cuando surjan. Se incluyen en tu informe PDF.',
    ph: 'Escribe una pregunta…', add: 'Añadir', ideas: 'Ideas', fromData: 'Según tus datos', pending: (n: number) => `${n} ${n === 1 ? 'pendiente' : 'pendientes'}`,
    done: 'Ya respondidas', answerPh: '¿Qué te respondió?', markDone: 'Marcar como respondida', reopen: 'Reabrir', del: 'Eliminar', none: 'Aún no tienes preguntas.',
    error: 'No se pudo guardar. Revisa tu conexión.',
  },
  en: {
    title: 'Prepare your visit', sub: 'Write questions down as they come up. They are included in your PDF report.',
    ph: 'Write a question…', add: 'Add', ideas: 'Ideas', fromData: 'Based on your data', pending: (n: number) => `${n} pending`,
    done: 'Answered', answerPh: 'What did they say?', markDone: 'Mark as answered', reopen: 'Reopen', del: 'Delete', none: 'No questions yet.',
    error: 'Could not save. Check your connection.',
  },
};

function useDoctorQuestions(appointmentId: string | null) {
  const [items, setItems] = useState<DoctorQuestion[]>([]);
  const [error, setError] = useState(false);
  const load = useCallback(async () => {
    const { data: { session } } = await supabase.auth.getSession();
    if (!session?.user) return;
    const { data, error: err } = await supabase.from('doctor_questions').select('*').eq('user_id', session.user.id).order('created_at', { ascending: true });
    if (!err) setItems((data as DoctorQuestion[]) ?? []);
  }, []);
  useEffect(() => { load(); }, [load]);

  const add = async (q: string) => {
    const question = q.trim();
    if (!question) return false;
    const { data: { session } } = await supabase.auth.getSession();
    if (!session?.user) return false;
    const row: Record<string, unknown> = { user_id: session.user.id, question: question.slice(0, 500) };
    let { error: err } = await supabase.from('doctor_questions').insert(appointmentId ? { ...row, appointment_id: appointmentId } : row);
    // The appointment_id column arrives with a later migration; fall back to the old shape.
    if (err && appointmentId) ({ error: err } = await supabase.from('doctor_questions').insert(row));
    setError(!!err);
    if (!err) {
      await load();
      window.dispatchEvent(new Event('doctor-questions:changed'));
    }
    return !err;
  };
  const update = async (id: string, patch: Partial<DoctorQuestion>) => {
    setItems((prev) => prev.map((i) => (i.id === id ? { ...i, ...patch } : i)));
    await supabase.from('doctor_questions').update(patch).eq('id', id);
    window.dispatchEvent(new Event('doctor-questions:changed'));
  };
  const remove = async (id: string) => {
    setItems((prev) => prev.filter((i) => i.id !== id));
    await supabase.from('doctor_questions').delete().eq('id', id);
    window.dispatchEvent(new Event('doctor-questions:changed'));
  };
  return { items, error, add, update, remove };
}

const QuestionsCard: React.FC<{ lang: Lang; data: PMOSOverviewData | null; q: ReturnType<typeof useDoctorQuestions>; showPmos: boolean }> = ({ lang, data, q, showPmos }) => {
  const t = T[lang];
  const { items, error, add, update, remove } = q;
  const [text, setText] = useState('');
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const { hideNumbers } = useDisplayPrefs();
  const pending = items.filter((i) => !i.done);
  const done = items.filter((i) => i.done);
  const fromData = (data ? suggestQuestions(data, insightsFromOverview(data, hideNumbers)) : [])
    .map((s) => s[lang]).filter((s) => !items.some((i) => i.question === s));
  const unused = showPmos ? SUGGESTIONS[lang].filter((s) => !items.some((i) => i.question === s) && !fromData.includes(s)) : [];

  return (
    <Panel icon="help" title={t.title} subtitle={t.sub}
      action={pending.length > 0 ? <span className="inline-flex rounded-full bg-secondary px-3 py-1.5 text-sm font-semibold text-foreground">{t.pending(pending.length)}</span> : undefined}>
      <form onSubmit={async (e) => { e.preventDefault(); if (await add(text)) setText(''); }} className="flex gap-2">
        <input value={text} onChange={(e) => setText(e.target.value)} maxLength={500} placeholder={t.ph} aria-label={t.ph}
          className="flex-1 min-w-0 bg-secondary text-foreground rounded-full px-5 min-h-14 text-base focus:outline-none focus:ring-2 focus:ring-primary/40" />
        <button type="submit" className={`${primaryBtn} min-h-14 px-6 text-base`}>{t.add}</button>
      </form>
      {error && <p role="alert" className="text-sm text-destructive">{t.error}</p>}

      {pending.length === 0 ? <p className="text-sm text-muted-foreground">{t.none}</p> : (
        <ul className="flex flex-col gap-2">
          {pending.map((item) => (
            <li key={item.id} className="flex items-center gap-3 rounded-2xl bg-secondary px-4 py-3">
              <button type="button" onClick={() => update(item.id, { done: true })} aria-label={`${t.markDone}: ${item.question}`}
                className="size-7 shrink-0 rounded-full border-2 border-border-empty bg-card hover:border-primary transition-colors" />
              <p className="flex-1 min-w-0 text-base text-foreground">{item.question}</p>
              <button type="button" onClick={() => remove(item.id)} aria-label={`${t.del}: ${item.question}`}
                className="size-9 -mr-1 shrink-0 inline-flex items-center justify-center rounded-full text-muted-foreground hover:text-destructive hover:bg-card">
                <Icon name="close" size={16} />
              </button>
            </li>
          ))}
        </ul>
      )}

      {fromData.length > 0 && (
        <div className="flex flex-col gap-2">
          <p className="text-sm font-semibold uppercase tracking-wider text-muted-foreground">{t.fromData}</p>
          {fromData.map((s) => (
            <button key={s} type="button" onClick={() => add(s)}
              className="text-left flex items-center gap-3 min-h-12 px-4 py-3 rounded-2xl text-sm font-semibold text-foreground bg-rosa-soft/40 border border-primary/25 hover:border-primary/60 transition-colors">
              <Icon name="add" size={16} className="shrink-0 text-vino" /> {s}
            </button>
          ))}
        </div>
      )}
      {unused.length > 0 && (
        <div className="flex flex-col gap-2">
          <p className="text-sm font-semibold uppercase tracking-wider text-muted-foreground">{t.ideas}</p>
          <div className="flex flex-col items-start gap-2">
            {unused.map((s) => (
              <button key={s} type="button" onClick={() => add(s)}
                className="text-left inline-flex items-center gap-2 min-h-11 px-4 py-2 rounded-full text-sm text-foreground bg-secondary hover:bg-rosa-soft transition-colors">
                <Icon name="add" size={16} className="shrink-0" /> {s}
              </button>
            ))}
          </div>
        </div>
      )}

      {done.length > 0 && (
        <details className="border-t border-border pt-3">
          <summary className="cursor-pointer min-h-10 flex items-center text-sm font-semibold text-muted-foreground">{t.done} ({done.length})</summary>
          <ul className="mt-2 flex flex-col gap-3">
            {done.map((item) => (
              <li key={item.id} className="flex flex-col gap-2">
                <div className="flex items-start justify-between gap-2">
                  <span className="text-sm text-muted-foreground line-through">{item.question}</span>
                  <button type="button" onClick={() => update(item.id, { done: false })} className="inline-flex items-center min-h-9 text-sm font-semibold text-vino shrink-0">{t.reopen}</button>
                </div>
                <input value={answers[item.id] ?? item.answer ?? ''} placeholder={t.answerPh} aria-label={`${t.answerPh} ${item.question}`}
                  onChange={(e) => setAnswers({ ...answers, [item.id]: e.target.value })}
                  onBlur={() => { const v = (answers[item.id] ?? '').trim(); if (answers[item.id] != null && v !== (item.answer ?? '')) update(item.id, { answer: v || null }); }}
                  className="bg-secondary text-foreground min-h-10 rounded-xl px-3 text-sm focus:outline-none focus:ring-2 focus:ring-primary/40" />
              </li>
            ))}
          </ul>
        </details>
      )}
    </Panel>
  );
};

/** "Mi consulta" tab: next appointment, questions, what to bring and the PDF for the doctor. */
export const DoctorQuestions: React.FC<{ lang: Lang; data?: PMOSOverviewData | null; onOpenLabs?: () => void; showPmos?: boolean }> = ({ lang, data = null, onOpenLabs, showPmos = true }) => {
  const appts = useAppointments();
  const today = data?.today ?? toLocalISO(new Date());
  const upcoming = nextAppointment(appts.items, today);
  const q = useDoctorQuestions(upcoming?.id ?? null);
  const [pendingWrites, setPendingWrites] = useState(0);
  return (
    <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_minmax(20rem,0.75fr)] gap-6 items-start">
      <div className="flex flex-col gap-6 min-w-0">
        {appts.available && <NextAppointmentCard lang={lang} today={today} appts={appts} />}
        {appts.available && <AfterVisitCard lang={lang} today={today} appts={appts} />}
        <QuestionsCard lang={lang} data={showPmos ? data : null} q={q} showPmos={showPmos} />
        <AccountScope>{(userId) => userId ? <VisitObservations userId={userId} lang={lang}
          onPendingChange={(pending) => setPendingWrites((count) => count + (pending ? 1 : -1))} /> : null}</AccountScope>
      </div>
      <div className="flex flex-col gap-6 min-w-0">
        {showPmos && <BringCard lang={lang} data={data} questions={q.items} onOpenLabs={onOpenLabs} />}
        <DoctorReportCard lang={lang} data={data} showPmos={showPmos} pendingObservation={pendingWrites > 0} />
      </div>
    </div>
  );
};

export default DoctorQuestions;
