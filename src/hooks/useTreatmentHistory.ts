'use client';
import { useCallback, useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase';
import { isMissingColumn } from '@/lib/supabase/helpers';
import { TREATMENTS_CHANGED_EVENT } from '@/lib/pmos/treatmentComparison';
import { LAB_MARKERS } from '@/lib/pmos/metrics';
import type { LabResult } from '@/hooks/useLabResults';
import {
  activePauseDate,
  type DoseChangeRow,
  type FeelingKey,
  type LabLinkRow,
  type SideEffectRow,
  type TreatmentEventKind,
  type TreatmentEventRow,
} from '@/lib/medications/treatment';

export interface TreatmentQuestion {
  id: string;
  question: string;
  answer: string | null;
  done: boolean;
  medication_id?: string | null;
  created_at: string;
}

function isMissingTable(res: { status?: number; error?: { code?: string } | null }): boolean {
  const code = res.error?.code;
  return res.status === 404 || code === 'PGRST205' || code === '42P01';
}

export function useTreatmentHistory(medicationId: string, lang: 'es' | 'en') {
  const [doseChanges, setDoseChanges] = useState<DoseChangeRow[]>([]);
  const [sideEffects, setSideEffects] = useState<SideEffectRow[]>([]);
  const [events, setEvents] = useState<TreatmentEventRow[]>([]);
  const [labResults, setLabResults] = useState<LabResult[]>([]);
  const [labLinks, setLabLinks] = useState<LabLinkRow[]>([]);
  const [questions, setQuestions] = useState<TreatmentQuestion[]>([]);
  const [eventsTableReady, setEventsTableReady] = useState(true);
  const [labLinksTableReady, setLabLinksTableReady] = useState(true);
  const [questionColReady, setQuestionColReady] = useState(true);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(false);
    try {
      const { data: { session } } = await supabase.auth.getSession();
      const user = session?.user;
      if (!user) { setLoading(false); return; }

      const [doseRes, effectRes, eventRes, labRes, linkRes, qRes] = await Promise.all([
        supabase.from('medication_dose_changes').select('*').eq('user_id', user.id).eq('medication_id', medicationId).order('date', { ascending: false }),
        supabase.from('medication_side_effects').select('*').eq('user_id', user.id).eq('medication_id', medicationId).order('date', { ascending: false }),
        supabase.from('medication_events').select('*').eq('user_id', user.id).eq('medication_id', medicationId).order('date', { ascending: false }),
        supabase.from('lab_results').select('*').eq('user_id', user.id).order('date', { ascending: false }).limit(100),
        supabase.from('medication_lab_links').select('*').eq('user_id', user.id).eq('medication_id', medicationId),
        supabase.from('doctor_questions').select('*').eq('user_id', user.id).eq('medication_id', medicationId).order('created_at', { ascending: false }),
      ]);

      if (!doseRes.error) {
        setDoseChanges(((doseRes.data as DoseChangeRow[]) ?? []).map((d) => ({ ...d, date: d.date.slice(0, 10) })));
      }
      if (!effectRes.error) {
        setSideEffects(((effectRes.data as SideEffectRow[]) ?? []).map((s) => ({ ...s, date: s.date.slice(0, 10) })));
      }

      if (isMissingTable(eventRes)) {
        setEventsTableReady(false);
        setEvents([]);
      } else {
        setEventsTableReady(true);
        if (!eventRes.error) {
          setEvents(((eventRes.data as TreatmentEventRow[]) ?? []).map((e) => ({ ...e, date: e.date.slice(0, 10) })));
        }
      }

      const labs: LabResult[] = !labRes.error
        ? ((labRes.data as LabResult[]) ?? []).map((r) => ({ ...r, date: r.date.slice(0, 10), value: Number(r.value) }))
        : [];
      setLabResults(labs);

      if (isMissingTable(linkRes)) {
        setLabLinksTableReady(false);
        setLabLinks([]);
      } else {
        setLabLinksTableReady(true);
        if (!linkRes.error) {
          const byId = new Map(labs.map((l) => [l.id, l]));
          const mapped: LabLinkRow[] = [];
          for (const raw of (linkRes.data as { id: string; medication_id: string; lab_result_id: string; note: string | null }[]) ?? []) {
            const lab = byId.get(raw.lab_result_id);
            if (!lab) continue;
            const info = LAB_MARKERS.find((m) => m.key === lab.marker);
            mapped.push({
              ...raw,
              date: lab.date,
              markerLabel: info ? (lang === 'es' ? info.labelEs : info.label) : lab.marker,
              value: lab.value,
              unit: info?.unit ?? '',
            });
          }
          setLabLinks(mapped.sort((a, b) => b.date.localeCompare(a.date)));
        }
      }

      if (isMissingColumn(qRes.error)) {
        setQuestionColReady(false);
        setQuestions([]);
      } else {
        setQuestionColReady(true);
        if (!qRes.error) setQuestions((qRes.data as TreatmentQuestion[]) ?? []);
      }

      const fatal = doseRes.error || effectRes.error;
      if (fatal) setError(true);
    } catch {
      setError(true);
    } finally {
      setLoading(false);
    }
  }, [medicationId, lang]);

  useEffect(() => { void load(); }, [load]);

  const syncPausedColumn = async (nextEvents: TreatmentEventRow[]) => {
    const paused = activePauseDate(nextEvents);
    const { error: err } = await supabase.from('medications').update({ paused_since: paused }).eq('id', medicationId);
    if (err && !isMissingColumn(err)) return;
    window.dispatchEvent(new Event(TREATMENTS_CHANGED_EVENT));
  };

  const addDoseChange = async (dose: string, date: string, weeks: number): Promise<boolean> => {
    const { data: { session } } = await supabase.auth.getSession();
    if (!session?.user) return false;
    const { error: err } = await supabase.from('medication_dose_changes').insert({
      user_id: session.user.id, medication_id: medicationId, date, dose: dose.trim().slice(0, 100), weeks,
    });
    if (err) return false;
    window.dispatchEvent(new Event(TREATMENTS_CHANGED_EVENT));
    await load();
    return true;
  };

  const removeDoseChange = async (id: string): Promise<boolean> => {
    setDoseChanges((prev) => prev.filter((c) => c.id !== id));
    const { error: err } = await supabase.from('medication_dose_changes').delete().eq('id', id);
    if (err) {
      await load();
      return false;
    }
    window.dispatchEvent(new Event(TREATMENTS_CHANGED_EVENT));
    return true;
  };

  const addSideEffect = async (effect: string, severity: number, date: string): Promise<boolean> => {
    const { data: { session } } = await supabase.auth.getSession();
    if (!session?.user) return false;
    const { error: err } = await supabase.from('medication_side_effects').insert({
      user_id: session.user.id, medication_id: medicationId, date, effect, severity,
    });
    if (err) return false;
    await load();
    return true;
  };

  const removeSideEffect = async (id: string): Promise<boolean> => {
    setSideEffects((prev) => prev.filter((r) => r.id !== id));
    const { error: err } = await supabase.from('medication_side_effects').delete().eq('id', id);
    if (err) {
      await load();
      return false;
    }
    return true;
  };

  const addEvent = async (kind: TreatmentEventKind, date: string, feeling: FeelingKey | null, note: string): Promise<boolean> => {
    const { data: { session } } = await supabase.auth.getSession();
    if (!session?.user) return false;
    const { data, error: err } = await supabase.from('medication_events').insert({
      user_id: session.user.id,
      medication_id: medicationId,
      date,
      kind,
      feeling: kind === 'feeling' ? feeling : null,
      note: note.trim().slice(0, 1000) || null,
    }).select('*').single();
    if (err) return false;
    const next = [{ ...(data as TreatmentEventRow), date: (data as TreatmentEventRow).date.slice(0, 10) }, ...events];
    setEvents(next);
    if (kind === 'pause' || kind === 'resume') await syncPausedColumn(next);
    await load();
    return true;
  };

  const removeEvent = async (id: string): Promise<boolean> => {
    const removed = events.find((e) => e.id === id);
    const next = events.filter((e) => e.id !== id);
    setEvents(next);
    const { error: err } = await supabase.from('medication_events').delete().eq('id', id);
    if (err) {
      await load();
      return false;
    }
    if (removed && (removed.kind === 'pause' || removed.kind === 'resume')) await syncPausedColumn(next);
    return true;
  };

  const linkLab = async (labResultId: string, note: string): Promise<boolean> => {
    const { data: { session } } = await supabase.auth.getSession();
    if (!session?.user) return false;
    const { error: err } = await supabase.from('medication_lab_links').insert({
      user_id: session.user.id,
      medication_id: medicationId,
      lab_result_id: labResultId,
      note: note.trim().slice(0, 300) || null,
    });
    if (err) return false;
    await load();
    return true;
  };

  const unlinkLab = async (linkId: string): Promise<boolean> => {
    setLabLinks((prev) => prev.filter((l) => l.id !== linkId));
    const { error: err } = await supabase.from('medication_lab_links').delete().eq('id', linkId);
    if (err) {
      await load();
      return false;
    }
    return true;
  };

  const addQuestion = async (question: string): Promise<boolean> => {
    const trimmed = question.trim();
    if (!trimmed) return false;
    const { data: { session } } = await supabase.auth.getSession();
    if (!session?.user) return false;
    const row: Record<string, unknown> = { user_id: session.user.id, question: trimmed.slice(0, 500) };
    const { error: err } = await supabase.from('doctor_questions').insert(
      questionColReady ? { ...row, medication_id: medicationId } : row,
    );
    if (err) return false;
    window.dispatchEvent(new Event('doctor-questions:changed'));
    await load();
    return true;
  };

  const toggleQuestion = async (id: string, done: boolean): Promise<boolean> => {
    setQuestions((prev) => prev.map((q) => (q.id === id ? { ...q, done } : q)));
    const { error: err } = await supabase.from('doctor_questions').update({ done }).eq('id', id);
    if (err) {
      await load();
      return false;
    }
    window.dispatchEvent(new Event('doctor-questions:changed'));
    return true;
  };

  const removeQuestion = async (id: string): Promise<boolean> => {
    setQuestions((prev) => prev.filter((q) => q.id !== id));
    const { error: err } = await supabase.from('doctor_questions').delete().eq('id', id);
    if (err) {
      await load();
      return false;
    }
    window.dispatchEvent(new Event('doctor-questions:changed'));
    return true;
  };

  return {
    doseChanges,
    sideEffects,
    events,
    labResults,
    labLinks,
    questions,
    eventsTableReady,
    labLinksTableReady,
    questionColReady,
    loading,
    error,
    reload: load,
    addDoseChange,
    removeDoseChange,
    addSideEffect,
    removeSideEffect,
    addEvent,
    removeEvent,
    linkLab,
    unlinkLab,
    addQuestion,
    toggleQuestion,
    removeQuestion,
  };
}
