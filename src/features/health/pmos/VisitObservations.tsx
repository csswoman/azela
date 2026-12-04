'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { supabase } from '@/lib/supabase';
import { observationFields, observationText, type VisitObservation } from '@/lib/pmos/visitObservations';
import { Panel, primaryBtn, type Lang } from './ui';

function ObservationRow({ item, userId, lang, onRemove, onPendingChange }: {
  item: VisitObservation;
  userId: string;
  lang: Lang;
  onRemove: () => void;
  onPendingChange: (pending: boolean) => void;
}) {
  const es = lang === 'es';
  const [question, setQuestion] = useState(item.question);
  const [included, setIncluded] = useState(item.include_in_report);
  const [savedQuestion, setSavedQuestion] = useState(item.question);
  const [status, setStatus] = useState<'idle' | 'pending' | 'saved' | 'error'>('idle');

  async function persist(action: 'question' | 'consent' | 'remove', include = included) {
    if (status === 'pending') return;
    setStatus('pending');
    onPendingChange(true);
    try {
      const table = supabase.from('visit_observations');
      const write = action === 'remove' ? table.delete()
        : action === 'consent' ? table.update({ include_in_report: include }) : table.update({ question: question.trim() });
      const { error } = await write.eq('id', item.id).eq('user_id', userId).select('id').single();
      if (error) { setStatus('error'); return; }
      if (action === 'remove') { onRemove(); return; }
      if (action === 'consent') setIncluded(include);
      if (action === 'question') {
        setSavedQuestion(question.trim());
        setQuestion(question.trim());
      }
      setStatus('saved');
    } catch {
      setStatus('error');
    } finally {
      onPendingChange(false);
    }
  }

  return (
    <li className="space-y-3 py-4 first:pt-0">
      <p className="text-sm font-semibold">{observationText(item, lang)}</p>
      <form onSubmit={(event) => { event.preventDefault(); void persist('question'); }} className="flex flex-col gap-2">
        <label className="flex flex-col gap-1 text-sm font-medium">
          {es ? 'Pregunta (opcional)' : 'Question (optional)'}
          <input value={question} onChange={(event) => { setQuestion(event.target.value); setStatus('idle'); }}
            maxLength={500} disabled={status === 'pending'} className="min-h-11 w-full rounded-xl border border-border bg-secondary px-3 text-sm" />
        </label>
        <label className="inline-flex min-h-10 items-center gap-2 self-start text-sm">
          <input type="checkbox" checked={included} disabled={status === 'pending'} className="size-4 accent-primary"
            onChange={(event) => void persist('consent', event.target.checked)} />
          {es ? 'Incluir en la sección de preguntas del PDF' : 'Include in the questions section of the PDF'}
        </label>
        <div className="flex flex-wrap gap-x-4">
          <button type="submit" disabled={status === 'pending' || question.trim() === savedQuestion}
            className={`${primaryBtn} disabled:opacity-50`}>{es ? 'Guardar cambios' : 'Save changes'}</button>
          <button type="button" disabled={status === 'pending'} onClick={() => void persist('remove')}
            className="min-h-10 px-2 text-sm font-semibold text-muted-foreground hover:text-destructive">
            {es ? 'Eliminar' : 'Remove'}
          </button>
        </div>
        {status === 'pending' && <p role="status" className="text-sm text-muted-foreground">{es ? 'Guardando…' : 'Saving…'}</p>}
        {status === 'saved' && <p role="status" className="text-sm text-muted-foreground">{es ? 'Cambios guardados.' : 'Changes saved.'}</p>}
        {status === 'error' && <p role="alert" className="text-sm text-destructive">{es ? 'No pudimos guardar el cambio. Vuelve a intentarlo.' : 'Could not save the change. Try again.'}</p>}
      </form>
    </li>
  );
}

export function VisitObservations({ userId, lang, onPendingChange }: { userId: string; lang: Lang; onPendingChange: (pending: boolean) => void }) {
  const es = lang === 'es';
  const [items, setItems] = useState<VisitObservation[]>([]);
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const [attempt, setAttempt] = useState(0);
  const sectionRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (status === 'ready' && window.location.hash === '#visit-observations') {
      sectionRef.current?.scrollIntoView({ block: 'start' });
    }
  }, [status]);

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const { data, error } = await supabase.from('visit_observations').select(observationFields)
          .eq('user_id', userId).order('created_at', { ascending: false });
        if (!active) return;
        if (error) { setStatus('error'); return; }
        setItems(data ?? []);
        setStatus('ready');
      } catch {
        if (active) setStatus('error');
      }
    }
    void load();
    return () => { active = false; };
  }, [userId, attempt]);

  return (
    <div ref={sectionRef} id="visit-observations" className="scroll-mt-4">
      <Panel icon="bookmark" title={es ? 'Observaciones guardadas' : 'Saved observations'}>
        {status === 'loading' ? <p role="status" className="text-sm text-muted-foreground">{es ? 'Cargando observaciones…' : 'Loading observations…'}</p>
          : status === 'error' ? (
            <div className="text-sm">
              <p role="alert">{es ? 'No pudimos cargar tus observaciones.' : 'Could not load your observations.'}</p>
              <button type="button" className="min-h-10 font-semibold text-vino underline" onClick={() => { setStatus('loading'); setAttempt((n) => n + 1); }}>
                {es ? 'Reintentar' : 'Retry'}
              </button>
            </div>
          ) : items.length > 0 ? (
            <ul className="divide-y divide-border">
              {items.map((item) => (
                <ObservationRow key={item.id} item={item} userId={userId} lang={lang} onPendingChange={onPendingChange}
                  onRemove={() => setItems((previous) => previous.filter((row) => row.id !== item.id))} />
              ))}
            </ul>
          ) : (
            <Link href="/trends" className="inline-flex min-h-10 items-center text-sm font-semibold text-vino underline underline-offset-4">
              {es ? 'Elige qué guardar desde Mis patrones' : 'Choose what to save from My patterns'}
            </Link>
          )}
      </Panel>
    </div>
  );
}
