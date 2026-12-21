'use client';

import { useState } from 'react';
import Link from 'next/link';
import { supabase } from '@/lib/supabase';
import { observationText, type ObservationSnapshot } from '@/lib/pmos/visitObservations';
import { symptomName } from './format';
import type { SymptomStat } from '@/lib/cycle/patterns';

export function SaveVisitObservation({ userId, lang, symptom, from, to, hideNumbers = false, onCancel }: {
  userId: string;
  lang: 'es' | 'en';
  symptom: SymptomStat;
  from: string;
  to: string;
  hideNumbers?: boolean;
  onCancel: () => void;
}) {
  const es = lang === 'es';
  const [question, setQuestion] = useState('');
  const [status, setStatus] = useState<'idle' | 'saving' | 'saved' | 'exists' | 'error'>('idle');
  const snapshot: ObservationSnapshot = {
    symptom_key: symptom.key,
    start_date: from,
    end_date: to,
    days_present: symptom.days,
    days_evaluated: symptom.evaluatedDays,
  };

  return (
    <form className="flex flex-col gap-3 border-t border-border pt-4" onSubmit={async (event) => {
      event.preventDefault();
      if (status === 'saving' || status === 'saved' || status === 'exists') return;
      setStatus('saving');
      try {
        const { data, error } = await supabase.from('visit_observations').upsert({
          ...snapshot, user_id: userId, question: question.trim(),
        }, { onConflict: 'user_id,symptom_key,start_date,end_date', ignoreDuplicates: true }).select('id');
        setStatus(error ? 'error' : data?.length ? 'saved' : 'exists');
      } catch {
        setStatus('error');
      }
    }}>
      {!hideNumbers && (snapshot.days_present > 0 || snapshot.days_evaluated > 0) && (
        <p className="text-sm font-semibold">{observationText(snapshot, lang)}</p>
      )}
      {status === 'saved' || status === 'exists' ? (
        <div className="flex flex-wrap items-center gap-x-4">
          <p role="status" className="text-sm">{status === 'exists'
            ? (es ? 'Ya guardaste este síntoma para estas fechas. Puedes editar la pregunta en Mi consulta.' : 'You already saved this symptom for these dates. You can edit the question in My visit.')
            : (es ? 'Guardada en Mi consulta.' : 'Saved in My visit.')}</p>
          <Link href="/visit#visit-observations" className="inline-flex min-h-10 items-center text-sm font-semibold text-primary underline underline-offset-4">
            {es ? 'Ir a Mi consulta' : 'Go to My visit'}
          </Link>
          <button type="button" onClick={onCancel} className="min-h-10 text-sm font-semibold">{es ? 'Cerrar' : 'Close'}</button>
        </div>
      ) : (
        <>
          <label className="flex flex-col gap-1 text-sm font-medium">
            {es ? 'Pregunta para tu consulta (opcional)' : 'Question for your visit (optional)'}
            <input value={question} onChange={(event) => setQuestion(event.target.value)} maxLength={500} disabled={status === 'saving'}
              placeholder={es ? `¿Qué quiero preguntar sobre ${symptomName(symptom.key, lang).toLowerCase()}?` : `What do I want to ask about ${symptomName(symptom.key, lang).toLowerCase()}?`}
              className="w-full min-h-11 rounded-xl border border-border bg-secondary px-3 text-sm" />
          </label>
          <div className="flex flex-wrap items-center gap-3">
            <button type="submit" disabled={status === 'saving'} className="min-h-11 rounded-full bg-primary px-4 text-sm font-semibold text-primary-foreground disabled:opacity-60">
              {status === 'saving' ? (es ? 'Guardando…' : 'Saving…') : (es ? 'Guardar observación' : 'Save observation')}
            </button>
            <button type="button" disabled={status === 'saving'} onClick={onCancel} className="min-h-11 px-2 text-sm font-semibold">{es ? 'Cancelar' : 'Cancel'}</button>
          </div>
          {status === 'error' && <p role="alert" className="text-sm text-destructive">{es ? 'No pudimos guardar la observación. Vuelve a intentarlo.' : 'Could not save the observation. Try again.'}</p>}
        </>
      )}
    </form>
  );
}
