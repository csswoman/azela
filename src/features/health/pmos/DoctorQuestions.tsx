'use client';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { AccountScope } from '@/components/AccountScope';
import { VisitObservations } from './VisitObservations';
import { Icon } from '@/components/ui/Icon';
import { supabase } from '@/lib/supabase';
import type { PMOSOverviewData } from '@/hooks/usePMOSOverview';
import { useAppointments } from '@/hooks/useAppointments';
import { lastPastAppointment, nextAppointment } from '@/lib/pmos/appointments';
import { toLocalISO } from '@/lib/medications/schedule';
import { useDisplayPrefs } from '@/hooks/useDisplayPrefs';
import { insightsFromOverview } from '@/lib/pmos/overviewInsights';
import { suggestQuestions } from '@/lib/pmos/suggestedQuestions';
import { observationFields, type VisitObservation } from '@/lib/pmos/visitObservations';
import { readPainReliefEpisodes, RELIEF_MEASURE_LABELS, summarizeActivityImpact } from '@/lib/cycle/painRelief';
import { useSymptomDetails } from './useConfiguredSymptoms';
import {
  emptyContinuityState,
  extractFollowUpDate,
  inferFollowUpAction,
  readContinuityState,
  sortQuestionsByPriority,
  visitKey,
  writeContinuityState,
  type QuestionMeta,
  type VisitContinuityState,
  type VisitFollowUpTask,
} from '@/lib/pmos/visitContinuity';
import { AfterVisitCard, BringCard, NextAppointmentCard } from './AppointmentSection';
import DoctorReportCard from './DoctorReportCard';
import {
  ChangesSinceLastVisitCard,
  ConcernsSelector,
  DuringVisitMode,
  FollowUpTasksCard,
  VisitHistoryList,
} from './VisitContinuityPanels';
import { Panel, primaryBtn, type Lang } from './ui';

export interface DoctorQuestion {
  id: string;
  question: string;
  answer: string | null;
  done: boolean;
  created_at: string;
  appointment_id?: string | null;
}

type VisitMode = 'prepare' | 'during' | 'after' | 'history';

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
    title: 'Prepara tu consulta', sub: 'Anota preguntas y ordénalas por prioridad. Se incluyen en tu informe PDF.',
    ph: 'Escribe una pregunta…', add: 'Añadir', ideas: 'Ideas', fromData: 'Según tus datos', pending: (n: number) => `${n} ${n === 1 ? 'pendiente' : 'pendientes'}`,
    done: 'Ya respondidas', answerPh: '¿Qué te respondió?', markDone: 'Marcar como respondida', reopen: 'Reabrir', del: 'Eliminar', none: 'Aún no tienes preguntas.',
    error: 'No se pudo guardar. Revisa tu conexión.',
    priorityHigh: 'Prioridad alta', markPriority: 'Priorizar', unmarkPriority: 'Quitar prioridad', moveUp: 'Subir', moveDown: 'Bajar',
    modes: { prepare: 'Preparar', during: 'Durante la consulta', after: 'Después', history: 'Historial' } as Record<VisitMode, string>,
    prevPendingTitle: 'Pendiente de tu última consulta',
    prevPendingSub: 'Tareas abiertas que quedaron registradas tras tu visita anterior.',
    openAfter: 'Ver tareas',
    taskAdded: 'Tarea añadida en "Después".',
  },
  en: {
    title: 'Prepare your visit', sub: 'Write questions down and order them by priority. They are included in your PDF report.',
    ph: 'Write a question…', add: 'Add', ideas: 'Ideas', fromData: 'Based on your data', pending: (n: number) => `${n} pending`,
    done: 'Answered', answerPh: 'What did they say?', markDone: 'Mark as answered', reopen: 'Reopen', del: 'Delete', none: 'No questions yet.',
    error: 'Could not save. Check your connection.',
    priorityHigh: 'High priority', markPriority: 'Prioritize', unmarkPriority: 'Remove priority', moveUp: 'Move up', moveDown: 'Move down',
    modes: { prepare: 'Prepare', during: 'During visit', after: 'After', history: 'History' } as Record<VisitMode, string>,
    prevPendingTitle: 'Pending from your last visit',
    prevPendingSub: 'Open tasks left over from your previous appointment.',
    openAfter: 'View tasks',
    taskAdded: 'Task added under "After".',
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

function useContinuityState() {
  const [userId, setUserId] = useState<string | null>(null);
  const [state, setState] = useState<VisitContinuityState>(emptyContinuityState);

  useEffect(() => {
    let active = true;
    supabase.auth.getSession().then(({ data: { session } }) => {
      if (!active || !session?.user) return;
      setUserId(session.user.id);
      setState(readContinuityState(session.user.id));
    });
    return () => { active = false; };
  }, []);

  const updateState = useCallback((updater: (prev: VisitContinuityState) => VisitContinuityState) => {
    setState((prev) => {
      const next = updater(prev);
      if (userId) writeContinuityState(userId, next);
      return next;
    });
  }, [userId]);

  return { userId, state, updateState };
}

const QuestionsCard: React.FC<{
  lang: Lang;
  data: PMOSOverviewData | null;
  q: ReturnType<typeof useDoctorQuestions>;
  showPmos: boolean;
  questionMeta: Record<string, QuestionMeta>;
  onTogglePriority: (id: string) => void;
  onMove: (orderedIds: string[], id: string, dir: -1 | 1) => void;
}> = ({ lang, data, q, showPmos, questionMeta, onTogglePriority, onMove }) => {
  const t = T[lang];
  const { items, error, add, update, remove } = q;
  const [text, setText] = useState('');
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const { hideNumbers } = useDisplayPrefs();
  const pending = sortQuestionsByPriority(items.filter((i) => !i.done), questionMeta);
  const done = items.filter((i) => i.done);
  const fromData = (data ? suggestQuestions(data, insightsFromOverview(data, hideNumbers)) : [])
    .map((s) => s[lang]).filter((s) => !items.some((i) => i.question === s));
  const unused = showPmos ? SUGGESTIONS[lang].filter((s) => !items.some((i) => i.question === s) && !fromData.includes(s)) : [];
  const pendingIds = pending.map((p) => p.id);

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
          {pending.map((item, idx) => {
            const isHigh = questionMeta[item.id]?.priority === 'high';
            return (
              <li key={item.id} className={`flex flex-wrap sm:flex-nowrap items-center gap-3 rounded-2xl px-4 py-3 border ${isHigh ? 'bg-rosa-soft/35 border-primary/35' : 'bg-secondary border-transparent'}`}>
                <button type="button" onClick={() => update(item.id, { done: true })} aria-label={`${t.markDone}: ${item.question}`}
                  className="size-7 shrink-0 rounded-full border-2 border-border-empty bg-card hover:border-primary transition-colors" />
                <div className="flex-1 min-w-0">
                  {isHigh && (
                    <span className="inline-block mb-1 rounded-full bg-rosa-soft px-2 py-0.5 text-xs font-semibold text-vino">
                      {t.priorityHigh}
                    </span>
                  )}
                  <p className="text-base text-foreground">{item.question}</p>
                </div>
                <div className="flex items-center gap-1 shrink-0 ml-auto">
                  <button
                    type="button"
                    onClick={() => onTogglePriority(item.id)}
                    aria-pressed={isHigh}
                    aria-label={isHigh ? `${t.unmarkPriority}: ${item.question}` : `${t.markPriority}: ${item.question}`}
                    className={`size-9 inline-flex items-center justify-center rounded-full transition-colors ${isHigh ? 'bg-rosa-soft text-vino' : 'text-muted-foreground hover:bg-card hover:text-vino'}`}
                  >
                    <Icon name="flag" size={16} />
                  </button>
                  <button
                    type="button"
                    disabled={idx === 0}
                    onClick={() => onMove(pendingIds, item.id, -1)}
                    aria-label={`${t.moveUp}: ${item.question}`}
                    className="size-9 inline-flex items-center justify-center rounded-full text-muted-foreground hover:bg-card disabled:opacity-35"
                  >
                    <Icon name="arrow_upward" size={16} />
                  </button>
                  <button
                    type="button"
                    disabled={idx === pending.length - 1}
                    onClick={() => onMove(pendingIds, item.id, 1)}
                    aria-label={`${t.moveDown}: ${item.question}`}
                    className="size-9 inline-flex items-center justify-center rounded-full text-muted-foreground hover:bg-card disabled:opacity-35"
                  >
                    <Icon name="arrow_downward" size={16} />
                  </button>
                  <button type="button" onClick={() => remove(item.id)} aria-label={`${t.del}: ${item.question}`}
                    className="size-9 -mr-1 shrink-0 inline-flex items-center justify-center rounded-full text-muted-foreground hover:text-destructive hover:bg-card">
                    <Icon name="close" size={16} />
                  </button>
                </div>
              </li>
            );
          })}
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

/** "Mi consulta" continuous follow-up: prepare, during visit, after visit, and history. */
export const DoctorQuestions: React.FC<{ lang: Lang; data?: PMOSOverviewData | null; onOpenLabs?: () => void; showPmos?: boolean }> = ({ lang, data = null, onOpenLabs, showPmos = true }) => {
  const t = T[lang];
  const { hideNumbers } = useDisplayPrefs();
  const appts = useAppointments();
  const today = data?.today ?? toLocalISO(new Date());
  const upcoming = nextAppointment(appts.items, today);
  const lastVisit = appts.available ? lastPastAppointment(appts.items, today) : null;
  const activeVisitId = upcoming?.id ?? null;
  const activeKey = visitKey(activeVisitId);
  const afterVisitId = lastVisit?.id ?? upcoming?.id ?? null;

  const q = useDoctorQuestions(activeVisitId);
  const { userId, state, updateState } = useContinuityState();
  const [mode, setMode] = useState<VisitMode>('prepare');
  const [pendingWrites, setPendingWrites] = useState(0);
  const [observations, setObservations] = useState<VisitObservation[]>([]);
  const [notice, setNotice] = useState<string | null>(null);

  const selectedConcerns = state.concernsByVisit[activeKey] ?? [];

  const toggleConcern = (concernId: string) => {
    updateState((prev) => {
      const current = prev.concernsByVisit[activeKey] ?? [];
      const next = current.includes(concernId)
        ? current.filter((id) => id !== concernId)
        : [...current, concernId];
      return { ...prev, concernsByVisit: { ...prev.concernsByVisit, [activeKey]: next } };
    });
  };

  const toggleQuestionPriority = (id: string) => {
    updateState((prev) => {
      const current = prev.questionMeta[id];
      const nextPriority = current?.priority === 'high' ? 'normal' : 'high';
      return {
        ...prev,
        questionMeta: {
          ...prev.questionMeta,
          [id]: { priority: nextPriority, order: current?.order ?? 0 },
        },
      };
    });
  };

  const moveQuestion = (orderedIds: string[], id: string, dir: -1 | 1) => {
    const idx = orderedIds.indexOf(id);
    const target = idx + dir;
    if (idx < 0 || target < 0 || target >= orderedIds.length) return;
    const swapped = [...orderedIds];
    [swapped[idx], swapped[target]] = [swapped[target], swapped[idx]];
    updateState((prev) => {
      const nextMeta = { ...prev.questionMeta };
      swapped.forEach((qid, order) => {
        nextMeta[qid] = { priority: nextMeta[qid]?.priority ?? 'normal', order };
      });
      return { ...prev, questionMeta: nextMeta };
    });
  };

  const addTask = useCallback((task: Omit<VisitFollowUpTask, 'id' | 'createdAt' | 'done'>) => {
    const created: VisitFollowUpTask = {
      ...task,
      id: typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : `task-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      done: false,
      createdAt: new Date().toISOString(),
    };
    updateState((prev) => ({ ...prev, tasks: [created, ...prev.tasks] }));
    setNotice(t.taskAdded);
    window.setTimeout(() => setNotice(null), 2500);
  }, [updateState, t.taskAdded]);

  const toggleTask = useCallback((id: string) => {
    updateState((prev) => ({
      ...prev,
      tasks: prev.tasks.map((task) => (task.id === id ? { ...task, done: !task.done } : task)),
    }));
  }, [updateState]);

  const removeTask = useCallback((id: string) => {
    updateState((prev) => ({
      ...prev,
      tasks: prev.tasks.filter((task) => task.id !== id),
    }));
  }, [updateState]);

  const linkLabToTask = useCallback((id: string, labKey: string | null) => {
    updateState((prev) => ({
      ...prev,
      tasks: prev.tasks.map((task) => (task.id === id ? { ...task, linkedLabKey: labKey } : task)),
    }));
  }, [updateState]);

  const createTaskFromObservation = useCallback((obs: VisitObservation) => {
    const actionType = inferFollowUpAction(obs.question, obs.kind);
    const dueDate = extractFollowUpDate(obs.question, obs.created_at.slice(0, 10), obs.next_appointment_date);
    addTask({
      appointmentId: afterVisitId,
      sourceObservationId: obs.id,
      title: obs.question.trim(),
      actionType,
      dueDate,
    });
    setMode('after');
  }, [addTask, afterVisitId]);

  const addQuickObservation = useCallback(async (text: string): Promise<boolean> => {
    if (!userId) return false;
    const { data: created, error } = await supabase
      .from('visit_observations')
      .insert({
        user_id: userId,
        question: text,
        kind: 'general_indication',
        include_in_report: false,
      })
      .select(observationFields)
      .single();
    if (error || !created) return false;
    setObservations((prev) => [created as VisitObservation, ...prev]);
    return true;
  }, [userId]);

  const pendingFromPrevious = useMemo(
    () => state.tasks.filter((task) => !task.done && (lastVisit ? task.appointmentId === lastVisit.id || task.appointmentId !== activeVisitId : true)),
    [state.tasks, lastVisit, activeVisitId],
  );

  const sortedQuestions = useMemo(
    () => sortQuestionsByPriority(q.items, state.questionMeta),
    [q.items, state.questionMeta],
  );
  const { details: symptomDetails } = useSymptomDetails();
  const activityImpact = useMemo(
    () => summarizeActivityImpact(readPainReliefEpisodes(userId), symptomDetails, lang),
    [userId, symptomDetails, lang],
  );

  const modes: VisitMode[] = ['prepare', 'during', 'after', 'history'];

  return (
    <div className="flex flex-col gap-6">
      <div role="tablist" aria-label={lang === 'es' ? 'Etapas de la consulta' : 'Visit stages'} className="flex flex-wrap gap-1.5 rounded-2xl bg-card p-1.5 self-start">
        {modes.map((m) => {
          const active = mode === m;
          const badge = m === 'after' ? state.tasks.filter((task) => !task.done).length : 0;
          return (
            <button
              key={m}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setMode(m)}
              className={`min-h-10 rounded-full px-4 text-sm inline-flex items-center gap-2 transition-colors ${
                active
                  ? 'bg-foreground text-background font-semibold'
                  : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              {t.modes[m]}
              {badge > 0 && (
                <span className={`rounded-full px-2 py-0.5 text-xs font-semibold tabular-nums ${active ? 'bg-background/20 text-background' : 'bg-rosa-soft text-vino'}`}>
                  {badge}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {notice && (
        <p role="status" className="rounded-2xl bg-verde-soft px-4 py-2.5 text-sm font-semibold text-verde-ink self-start">
          {notice}
        </p>
      )}

      {mode === 'during' && (
        <DuringVisitMode
          lang={lang}
          data={data}
          hideNumbers={hideNumbers}
          concerns={selectedConcerns}
          questions={sortedQuestions}
          questionMeta={state.questionMeta}
          lastVisit={lastVisit}
          onUpdateQuestion={q.update}
          onAddObservation={addQuickObservation}
          onExit={() => setMode('prepare')}
        />
      )}

      {mode === 'after' && (
        <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_minmax(20rem,0.75fr)] gap-6 items-start">
          <div className="flex flex-col gap-6 min-w-0">
            <FollowUpTasksCard
              lang={lang}
              today={today}
              appointmentId={afterVisitId}
              tasks={state.tasks}
              labs={data?.labs ?? []}
              hideNumbers={hideNumbers}
              onAddTask={addTask}
              onToggleTask={toggleTask}
              onRemoveTask={removeTask}
              onLinkLab={linkLabToTask}
              onScheduleAppointment={async (date, note) =>
                appts.save({
                  date,
                  specialty: lastVisit?.specialty ?? upcoming?.specialty ?? null,
                  doctor: lastVisit?.doctor ?? upcoming?.doctor ?? null,
                  place: lastVisit?.place ?? upcoming?.place ?? null,
                  notes: note,
                })
              }
            />
            <AccountScope>
              {(uid) => uid ? (
                <VisitObservations
                  userId={uid}
                  lang={lang}
                  onPendingChange={(pending) => setPendingWrites((count) => count + (pending ? 1 : -1))}
                  onCreateTask={createTaskFromObservation}
                  onLoaded={setObservations}
                />
              ) : null}
            </AccountScope>
          </div>
          <div className="flex flex-col gap-6 min-w-0">
            {appts.available && <AfterVisitCard lang={lang} today={today} appts={appts} />}
            <DoctorReportCard
              lang={lang}
              data={data}
              showPmos={showPmos}
              pendingObservation={pendingWrites > 0}
              lastVisitDate={lastVisit?.date ?? null}
            />
          </div>
        </div>
      )}

      {mode === 'history' && (
        <VisitHistoryList
          lang={lang}
          today={today}
          appointments={appts.items}
          questions={q.items}
          observations={observations}
          tasks={state.tasks}
          concernsByVisit={state.concernsByVisit}
          onToggleTask={toggleTask}
        />
      )}

      {mode === 'prepare' && (
        <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_minmax(20rem,0.75fr)] gap-6 items-start">
          <div className="flex flex-col gap-6 min-w-0">
            {appts.available && <NextAppointmentCard lang={lang} today={today} appts={appts} />}

            {pendingFromPrevious.length > 0 && (
              <Panel
                icon="pending_actions"
                title={t.prevPendingTitle}
                subtitle={t.prevPendingSub}
                action={
                  <button type="button" onClick={() => setMode('after')} className="min-h-10 text-sm font-semibold text-vino hover:underline">
                    {t.openAfter}
                  </button>
                }
              >
                <ul className="flex flex-col gap-2">
                  {pendingFromPrevious.slice(0, 4).map((task) => (
                    <li key={task.id} className="flex items-center gap-3 rounded-2xl bg-secondary px-4 py-3 text-sm">
                      <button
                        type="button"
                        onClick={() => toggleTask(task.id)}
                        aria-label={task.title}
                        className="size-6 shrink-0 rounded-full border-2 border-border-empty bg-card hover:border-primary"
                      />
                      <span className="text-foreground font-medium">{task.title}</span>
                    </li>
                  ))}
                </ul>
              </Panel>
            )}

            <ConcernsSelector lang={lang} selected={selectedConcerns} onToggle={toggleConcern} />
            {(activityImpact.highInterferenceDays > 0 || activityImpact.episodeCount > 0) && (
              <Panel
                icon="healing"
                title={lang === 'es' ? 'Impacto en actividades y alivio' : 'Activity impact & relief'}
                subtitle={
                  lang === 'es'
                    ? 'Resumen de tus registros de dolor, interferencia y medidas probadas.'
                    : 'Summary of your logged pain, interference, and tried relief measures.'
                }
              >
                <div className="flex flex-col gap-3">
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 text-sm">
                    <div className="rounded-2xl bg-secondary p-3">
                      <p className="text-[11px] font-medium text-muted-foreground">
                        {lang === 'es' ? 'Días con impacto alto' : 'High-impact days'}
                      </p>
                      <p className="text-base font-semibold text-foreground tabular-nums">
                        {activityImpact.highInterferenceDays} / {activityImpact.evaluatedDays || activityImpact.highInterferenceDays}
                      </p>
                    </div>
                    <div className="rounded-2xl bg-secondary p-3">
                      <p className="text-[11px] font-medium text-muted-foreground">
                        {lang === 'es' ? 'Episodios de alivio' : 'Relief episodes'}
                      </p>
                      <p className="text-base font-semibold text-foreground tabular-nums">
                        {activityImpact.episodeCount}
                        {activityImpact.pendingCount > 0 && (
                          <span className="ml-1 text-xs font-normal text-durazno-ink">
                            ({activityImpact.pendingCount} {lang === 'es' ? 'pend.' : 'pending'})
                          </span>
                        )}
                      </p>
                    </div>
                    {activityImpact.topMeasure && (
                      <div className="rounded-2xl bg-secondary p-3 col-span-2 sm:col-span-1">
                        <p className="text-[11px] font-medium text-muted-foreground">
                          {lang === 'es' ? 'Más usada' : 'Most tried'}
                        </p>
                        <p className="text-sm font-semibold text-foreground truncate">
                          {RELIEF_MEASURE_LABELS[activityImpact.topMeasure][lang]}
                        </p>
                      </div>
                    )}
                  </div>
                  {activityImpact.visitQuestion && (
                    <button
                      type="button"
                      onClick={() => void q.add(activityImpact.visitQuestion!)}
                      className="self-start min-h-10 rounded-full bg-rosa-soft px-4 text-xs font-semibold text-vino hover:opacity-90 inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Icon name="add" size={16} />
                      {lang === 'es' ? 'Añadir pregunta sobre impacto y alivio' : 'Add question on impact & relief'}
                    </button>
                  )}
                </div>
              </Panel>
            )}
            <ChangesSinceLastVisitCard lang={lang} data={data} lastVisit={lastVisit} hideNumbers={hideNumbers} />
            <QuestionsCard
              lang={lang}
              data={showPmos ? data : null}
              q={q}
              showPmos={showPmos}
              questionMeta={state.questionMeta}
              onTogglePriority={toggleQuestionPriority}
              onMove={moveQuestion}
            />
            <AccountScope>
              {(uid) => uid ? (
                <VisitObservations
                  userId={uid}
                  lang={lang}
                  onPendingChange={(pending) => setPendingWrites((count) => count + (pending ? 1 : -1))}
                  onCreateTask={createTaskFromObservation}
                  onLoaded={setObservations}
                />
              ) : null}
            </AccountScope>
          </div>
          <div className="flex flex-col gap-6 min-w-0">
            {showPmos && <BringCard lang={lang} data={data} questions={q.items} onOpenLabs={onOpenLabs} />}
            <DoctorReportCard
              lang={lang}
              data={data}
              showPmos={showPmos}
              pendingObservation={pendingWrites > 0}
              lastVisitDate={lastVisit?.date ?? null}
            />
          </div>
        </div>
      )}
    </div>
  );
};

export default DoctorQuestions;
