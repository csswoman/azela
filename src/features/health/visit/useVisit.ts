'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { supabase } from '@/lib/supabase';
import type { PMOSOverviewData } from '@/hooks/usePMOSOverview';
import { useAppointments, type AppointmentInput } from '@/hooks/useAppointments';
import { useDisplayPrefs } from '@/hooks/useDisplayPrefs';
import { daysUntil, lastPastAppointment, nextAppointment } from '@/lib/pmos/appointments';
import { insightsFromOverview } from '@/lib/pmos/overviewInsights';
import { suggestQuestions } from '@/lib/pmos/suggestedQuestions';
import {
  adoptGeneralConcerns, extractFollowUpDate, inferFollowUpAction, readContinuityState, sortQuestionsByPriority, visitKey, writeContinuityState, VISIT_NOTES_DAYS,
  type VisitContinuityState, type VisitFollowUpTask,
} from '@/lib/pmos/visitContinuity';
import { useScreeningOverrides } from '@/hooks/useScreeningOverrides';
import { observationFields, type ObservationKind, type VisitObservation } from '@/lib/pmos/visitObservations';
import type { VisitFeedback } from '@/lib/pmos/visitFeedback';
import { visitSuggestions } from '@/lib/pmos/visitTopics';
import { toLocalISO } from '@/lib/medications/schedule';
import type { Lang, Notify } from '@/features/skincare/ui';

export interface DoctorQuestion {
  id: string;
  question: string;
  answer: string | null;
  done: boolean;
  created_at: string;
  appointment_id?: string | null;
}
export type ObservationInput = { question: string; kind: ObservationKind | null; next_appointment_date: string | null; include_in_report: boolean };

function useDoctorQuestions(userId: string, appointmentId: string | null, onError: () => void) {
  const [items, setItems] = useState<DoctorQuestion[]>([]);
  const load = useCallback(async () => {
    const { data, error } = await supabase.from('doctor_questions').select('*').eq('user_id', userId).order('created_at', { ascending: true });
    if (!error) setItems((data as DoctorQuestion[]) ?? []);
  }, [userId]);
  useEffect(() => { void load(); }, [load]);
  const changed = () => window.dispatchEvent(new Event('doctor-questions:changed'));

  const add = async (text: string): Promise<boolean> => {
    const question = text.trim().slice(0, 500);
    if (!question) return false;
    if (items.some((q) => q.question === question && !q.done)) return true;
    const row: Record<string, unknown> = { user_id: userId, question };
    let { error } = await supabase.from('doctor_questions').insert(appointmentId ? { ...row, appointment_id: appointmentId } : row);
    // The appointment_id column arrives with a later migration; fall back to the old shape.
    if (error && appointmentId) ({ error } = await supabase.from('doctor_questions').insert(row));
    if (error) { onError(); return false; }
    await load();
    changed();
    return true;
  };
  const update = async (id: string, patch: Partial<DoctorQuestion>) => {
    setItems((prev) => prev.map((q) => (q.id === id ? { ...q, ...patch } : q)));
    const { error } = await supabase.from('doctor_questions').update(patch).eq('id', id).eq('user_id', userId);
    if (error) { onError(); await load(); }
    changed();
  };
  const remove = async (id: string) => {
    setItems((prev) => prev.filter((q) => q.id !== id));
    const { error } = await supabase.from('doctor_questions').delete().eq('id', id).eq('user_id', userId);
    if (error) { onError(); await load(); }
    changed();
  };
  /** Puts back a deleted question as it was, with its answer and appointment. */
  const restore = async (item: DoctorQuestion) => {
    const { error } = await supabase.from('doctor_questions').insert(item);
    if (error) onError();
    await load();
    changed();
  };
  return { items, setItems, add, update, remove, restore };
}

function useObservations(userId: string, onError: () => void) {
  const [items, setItems] = useState<VisitObservation[]>([]);
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const [writes, setWrites] = useState(0);
  const load = useCallback(async () => {
    setStatus('loading');
    const { data, error } = await supabase.from('visit_observations').select(observationFields).eq('user_id', userId).order('created_at', { ascending: false });
    if (error) { setStatus('error'); return; }
    setItems((data as VisitObservation[]) ?? []);
    setStatus('ready');
  }, [userId]);
  useEffect(() => { void load().catch(() => setStatus('error')); }, [load]);

  /** The report waits for these writes, so it never includes something she just took out. */
  const write = async (action: () => Promise<boolean>): Promise<boolean> => {
    setWrites((n) => n + 1);
    const ok = await action().catch(() => false);
    setWrites((n) => n - 1);
    if (!ok) onError();
    return ok;
  };
  const add = (input: ObservationInput) => write(async () => {
    const { data, error } = await supabase.from('visit_observations').insert({ user_id: userId, ...input }).select(observationFields).single();
    if (error || !data) return false;
    setItems((prev) => [data as VisitObservation, ...prev]);
    return true;
  });
  const update = (id: string, patch: Partial<ObservationInput>) => write(async () => {
    const { data, error } = await supabase.from('visit_observations').update(patch).eq('id', id).eq('user_id', userId).select(observationFields).single();
    if (error || !data) return false;
    setItems((prev) => prev.map((o) => (o.id === id ? (data as VisitObservation) : o)));
    return true;
  });
  const remove = (id: string) => write(async () => {
    const { error } = await supabase.from('visit_observations').delete().eq('id', id).eq('user_id', userId);
    if (error) return false;
    setItems((prev) => prev.filter((o) => o.id !== id));
    return true;
  });
  return { items, status, writing: writes > 0, reload: load, add, update, remove };
}

/** Everything the visit view reads and changes, shared by its four tabs. */
export function useVisit({ userId, lang, data, showPmos, notify }: {
  userId: string; lang: Lang; data: PMOSOverviewData | null; showPmos: boolean; notify: Notify;
}) {
  const es = lang === 'es';
  const { hideNumbers } = useDisplayPrefs();
  const { overrides } = useScreeningOverrides();
  const today = data?.today ?? toLocalISO(new Date());
  const onError = useCallback(() => notify(es ? 'No se pudo guardar. Revisa tu conexión.' : 'Could not save. Check your connection.'), [notify, es]);

  const appts = useAppointments();
  const upcoming = nextAppointment(appts.items, today);
  const lastVisit = appts.available ? lastPastAppointment(appts.items, today) : null;
  const upcomingId = upcoming?.id ?? null;
  // On the day of the visit its notes already belong to it, not to the previous one.
  const current = upcoming?.date === today ? upcoming : lastVisit;
  const notesFor = current && daysUntil(current.date, today) >= -VISIT_NOTES_DAYS ? current : null;
  const afterVisitId = current?.id ?? upcomingId;

  const questions = useDoctorQuestions(userId, upcomingId, onError);
  const observations = useObservations(userId, onError);
  const [state, setState] = useState<VisitContinuityState>(() => readContinuityState(userId));
  const updateState = useCallback((updater: (prev: VisitContinuityState) => VisitContinuityState) => {
    setState((prev) => {
      const next = updater(prev);
      if (next !== prev) writeContinuityState(userId, next);
      return next;
    });
  }, [userId]);

  // What was prepared before scheduling belongs to the appointment, so it shows up in its history.
  const linkedTo = useRef<string | null>(null);
  const { items: questionItems, setItems: setQuestionItems } = questions;
  const hasLoose = questionItems.some((q) => q.appointment_id === null && !q.done);
  useEffect(() => {
    if (!upcomingId) return;
    updateState((prev) => adoptGeneralConcerns(prev, upcomingId));
    if (!hasLoose || linkedTo.current === upcomingId) return;
    linkedTo.current = upcomingId;
    void supabase.from('doctor_questions').update({ appointment_id: upcomingId }).eq('user_id', userId).eq('done', false).is('appointment_id', null)
      .then(({ error }) => {
        if (!error) setQuestionItems((prev) => prev.map((q) => (q.appointment_id === null && !q.done ? { ...q, appointment_id: upcomingId } : q)));
      });
  }, [upcomingId, hasLoose, userId, updateState, setQuestionItems]);

  const topicsKey = visitKey(upcomingId);
  const topics = state.concernsByVisit[topicsKey] ?? [];
  const toggleTopic = (id: string) => updateState((prev) => {
    const now = prev.concernsByVisit[topicsKey] ?? [];
    return { ...prev, concernsByVisit: { ...prev.concernsByVisit, [topicsKey]: now.includes(id) ? now.filter((t) => t !== id) : [...now, id] } };
  });

  const sorted = useMemo(() => sortQuestionsByPriority(questions.items, state.questionMeta), [questions.items, state.questionMeta]);
  const pending = sorted.filter((q) => !q.done);
  const isHigh = (id: string) => state.questionMeta[id]?.priority === 'high';
  const togglePriority = (id: string) => updateState((prev) => ({
    ...prev,
    questionMeta: { ...prev.questionMeta, [id]: { priority: prev.questionMeta[id]?.priority === 'high' ? 'normal' : 'high', order: prev.questionMeta[id]?.order ?? Number.MAX_SAFE_INTEGER } },
  }));
  const moveQuestion = (id: string, dir: -1 | 1) => {
    const ids = pending.map((q) => q.id);
    const from = ids.indexOf(id);
    const to = from + dir;
    if (from < 0 || to < 0 || to >= ids.length) return;
    [ids[from], ids[to]] = [ids[to], ids[from]];
    updateState((prev) => {
      const questionMeta = { ...prev.questionMeta };
      ids.forEach((qid, order) => { questionMeta[qid] = { priority: questionMeta[qid]?.priority ?? 'normal', order }; });
      return { ...prev, questionMeta };
    });
  };

  const suggestions = useMemo(() => {
    if (!showPmos || !data) return [];
    return visitSuggestions(suggestQuestions(data, insightsFromOverview(data, hideNumbers), { overrides, hideNumbers }), lang, questions.items.map((q) => q.question));
  }, [showPmos, data, hideNumbers, lang, questions.items, overrides]);

  const tasks = state.tasks;
  const setTasks = (change: (prev: VisitFollowUpTask[]) => VisitFollowUpTask[]) => updateState((prev) => ({ ...prev, tasks: change(prev.tasks) }));
  const addTask = (task: Pick<VisitFollowUpTask, 'title' | 'actionType' | 'dueDate'> & { sourceObservationId?: string }) => setTasks((prev) => [
    { ...task, appointmentId: afterVisitId, id: crypto.randomUUID?.() ?? `task-${Date.now()}`, done: false, createdAt: new Date().toISOString() }, ...prev,
  ]);
  const patchTask = (id: string, patch: Partial<VisitFollowUpTask>) => setTasks((prev) => prev.map((t) => (t.id === id ? { ...t, ...patch } : t)));
  const removeTask = (id: string) => setTasks((prev) => prev.filter((t) => t.id !== id));
  const taskFromObservation = (o: VisitObservation) => addTask({
    title: o.question.trim(), sourceObservationId: o.id,
    actionType: inferFollowUpAction(o.question, o.kind),
    dueDate: extractFollowUpDate(o.question, toLocalISO(new Date(o.created_at)), o.next_appointment_date),
  });

  const feedback = lastVisit ? state.feedbackByVisit[lastVisit.id] : undefined;
  const setFeedback = (patch: Partial<VisitFeedback>) => {
    if (!lastVisit) return;
    updateState((prev) => ({
      ...prev,
      feedbackByVisit: { ...prev.feedbackByVisit, [lastVisit.id]: { ...(prev.feedbackByVisit[lastVisit.id] ?? { brought: null, useful: null }), ...patch } },
    }));
  };

  const saveAppointment = async (input: AppointmentInput, id?: string) => {
    const ok = await appts.save(input, id);
    if (!ok) onError();
    return ok;
  };

  return {
    userId, lang, data, showPmos, hideNumbers, today, notify,
    appointments: appts.items, appointmentsAvailable: appts.available, appointmentsLoading: appts.loading, upcoming, lastVisit, notesFor,
    saveAppointment, removeAppointment: appts.remove,
    topics, toggleTopic, concernsByVisit: state.concernsByVisit,
    questions: sorted, pending, isHigh, togglePriority, moveQuestion,
    addQuestion: questions.add, updateQuestion: questions.update, removeQuestion: questions.remove, restoreQuestion: questions.restore,
    suggestions, observations,
    tasks, addTask, patchTask, removeTask, taskFromObservation,
    feedback, setFeedback,
  };
}
export type Visit = ReturnType<typeof useVisit>;
