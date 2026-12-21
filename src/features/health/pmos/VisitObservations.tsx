'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { supabase } from '@/lib/supabase';
import {
  formatObservationDate,
  OBSERVATION_KINDS,
  observationFields,
  observationKindLabel,
  observationText,
  type ObservationKind,
  type VisitObservation,
} from '@/lib/pmos/visitObservations';
import { Panel, primaryBtn, type Lang } from './ui';

const inputCls =
  'min-h-11 w-full rounded-xl border border-border bg-secondary px-3 py-2 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-primary/40';

const chipClass = (active: boolean) =>
  `min-h-10 px-3.5 rounded-full text-sm font-semibold border transition-colors ${
    active
      ? 'bg-rosa-soft border-primary/50 text-vino'
      : 'bg-card border-border text-foreground hover:border-primary/40'
  }`;

function KindSelector({
  value,
  onChange,
  lang,
  disabled,
}: {
  value: ObservationKind | null;
  onChange: (kind: ObservationKind) => void;
  lang: Lang;
  disabled?: boolean;
}) {
  const es = lang === 'es';
  return (
    <div role="group" aria-label={es ? 'Tipo de observación' : 'Observation type'} className="flex flex-wrap gap-2">
      {OBSERVATION_KINDS.map((option) => (
        <button
          key={option.value}
          type="button"
          disabled={disabled}
          aria-pressed={value === option.value}
          onClick={() => onChange(option.value)}
          className={chipClass(value === option.value)}
        >
          {option[lang]}
        </button>
      ))}
    </div>
  );
}

function ObservationRow({
  item,
  userId,
  lang,
  onUpdate,
  onRemove,
  onPendingChange,
  onCreateTask,
}: {
  item: VisitObservation;
  userId: string;
  lang: Lang;
  onUpdate: (updated: VisitObservation) => void;
  onRemove: () => void;
  onPendingChange: (pending: boolean) => void;
  onCreateTask?: (obs: VisitObservation) => void;
}) {
  const es = lang === 'es';
  const isClinical = !item.symptom_key;
  const [question, setQuestion] = useState(item.question);
  const [kind, setKind] = useState<ObservationKind | null>(item.kind);
  const [nextDate, setNextDate] = useState(item.next_appointment_date ?? '');
  const [included, setIncluded] = useState(item.include_in_report);
  const [savedState, setSavedState] = useState({
    question: item.question,
    kind: item.kind,
    nextDate: item.next_appointment_date ?? '',
  });
  const [status, setStatus] = useState<'idle' | 'pending' | 'saved' | 'error'>('idle');

  const trimmedQuestion = question.trim();
  const hasChanges =
    trimmedQuestion !== savedState.question
    || kind !== savedState.kind
    || nextDate !== savedState.nextDate;
  const canSave = hasChanges && (!isClinical || trimmedQuestion.length > 0);

  async function persist(action: 'details' | 'consent' | 'remove', include = included) {
    if (status === 'pending') return;
    if (action === 'details' && isClinical && !trimmedQuestion) return;
    setStatus('pending');
    onPendingChange(true);
    try {
      const table = supabase.from('visit_observations');
      const write =
        action === 'remove'
          ? table.delete()
          : action === 'consent'
            ? table.update({ include_in_report: include })
            : table.update({
                question: trimmedQuestion,
                kind,
                next_appointment_date: nextDate || null,
              });
      const { data, error } = await write.eq('id', item.id).eq('user_id', userId).select(observationFields).single();
      if (error) {
        setStatus('error');
        return;
      }
      if (action === 'remove') {
        onRemove();
        return;
      }
      if (action === 'consent') setIncluded(include);
      if (action === 'details') {
        setQuestion(trimmedQuestion);
        setSavedState({ question: trimmedQuestion, kind, nextDate });
      }
      if (data) onUpdate(data as VisitObservation);
      setStatus('saved');
    } catch {
      setStatus('error');
    } finally {
      onPendingChange(false);
    }
  }

  const snapshotLine = observationText(item, lang);
  const kindLabel = observationKindLabel(item.kind, lang);

  return (
    <li className="space-y-3 py-4 first:pt-0">
      <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
        <time dateTime={item.created_at}>{formatObservationDate(item.created_at, lang)}</time>
        {kindLabel && (
          <span className="rounded-full bg-rosa-soft px-2.5 py-0.5 font-semibold text-vino">
            {kindLabel}
          </span>
        )}
        {item.next_appointment_date && (
          <span className="rounded-full bg-secondary px-2.5 py-0.5 font-medium text-foreground">
            {es ? 'Próxima consulta:' : 'Next visit:'} {formatObservationDate(item.next_appointment_date, lang)}
          </span>
        )}
      </div>
      {snapshotLine && <p className="text-sm font-semibold">{snapshotLine}</p>}
      <form
        onSubmit={(event) => {
          event.preventDefault();
          void persist('details');
        }}
        className="flex flex-col gap-3"
      >
        <KindSelector
          value={kind}
          onChange={(nextKind) => {
            setKind(nextKind);
            setStatus('idle');
          }}
          lang={lang}
          disabled={status === 'pending'}
        />
        <label className="flex flex-col gap-1 text-sm font-medium">
          {isClinical
            ? (es ? 'Observación' : 'Observation')
            : (es ? 'Pregunta u observación (opcional)' : 'Question or observation (optional)')}
          <input
            value={question}
            onChange={(event) => {
              setQuestion(event.target.value);
              setStatus('idle');
            }}
            maxLength={500}
            disabled={status === 'pending'}
            className={inputCls}
          />
        </label>
        <label className="flex flex-col gap-1 text-sm font-medium">
          {es ? 'Fecha de próxima consulta (opcional)' : 'Next appointment date (optional)'}
          <input
            type="date"
            value={nextDate}
            onChange={(event) => {
              setNextDate(event.target.value);
              setStatus('idle');
            }}
            disabled={status === 'pending'}
            className={`${inputCls} max-w-56`}
          />
        </label>
        <label className="inline-flex min-h-10 items-center gap-2 self-start text-sm">
          <input
            type="checkbox"
            checked={included}
            disabled={status === 'pending'}
            className="size-4 accent-primary"
            onChange={(event) => void persist('consent', event.target.checked)}
          />
          {es ? 'Incluir en PDF' : 'Include in PDF'}
        </label>
        <div className="flex flex-wrap gap-x-4">
          <button type="submit" disabled={status === 'pending' || !canSave} className={`${primaryBtn} disabled:opacity-50`}>
            {es ? 'Guardar cambios' : 'Save changes'}
          </button>
          <button
            type="button"
            disabled={status === 'pending'}
            onClick={() => void persist('remove')}
            className="min-h-10 px-2 text-sm font-semibold text-muted-foreground hover:text-destructive"
          >
            {es ? 'Eliminar' : 'Remove'}
          </button>
          {onCreateTask && item.question.trim() && (
            <button
              type="button"
              disabled={status === 'pending'}
              onClick={() => onCreateTask(item)}
              className="min-h-10 px-2 text-sm font-semibold text-vino hover:underline"
            >
              {es ? 'Convertir en tarea' : 'Turn into task'}
            </button>
          )}
        </div>
        {status === 'pending' && <p role="status" className="text-sm text-muted-foreground">{es ? 'Guardando…' : 'Saving…'}</p>}
        {status === 'saved' && <p role="status" className="text-sm text-muted-foreground">{es ? 'Cambios guardados.' : 'Changes saved.'}</p>}
        {status === 'error' && (
          <p role="alert" className="text-sm text-destructive">
            {es ? 'No pudimos guardar el cambio. Vuelve a intentarlo.' : 'Could not save the change. Try again.'}
          </p>
        )}
      </form>
    </li>
  );
}

export function VisitObservations({
  userId,
  lang,
  onPendingChange,
  onCreateTask,
  onLoaded,
}: {
  userId: string;
  lang: Lang;
  onPendingChange: (pending: boolean) => void;
  onCreateTask?: (obs: VisitObservation) => void;
  onLoaded?: (items: VisitObservation[]) => void;
}) {
  const es = lang === 'es';
  const [items, setItems] = useState<VisitObservation[]>([]);
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const [attempt, setAttempt] = useState(0);
  const [kind, setKind] = useState<ObservationKind>('general_indication');
  const [text, setText] = useState('');
  const [nextDate, setNextDate] = useState('');
  const [includeInPdf, setIncludeInPdf] = useState(false);
  const [createStatus, setCreateStatus] = useState<'idle' | 'saving' | 'error'>('idle');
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
        const { data, error } = await supabase
          .from('visit_observations')
          .select(observationFields)
          .eq('user_id', userId)
          .order('created_at', { ascending: false });
        if (!active) return;
        if (error) {
          setStatus('error');
          return;
        }
        const loaded = (data as VisitObservation[]) ?? [];
        setItems(loaded);
        onLoaded?.(loaded);
        setStatus('ready');
      } catch {
        if (active) setStatus('error');
      }
    }
    void load();
    return () => {
      active = false;
    };
  }, [userId, attempt]);

  async function handleCreate(event: React.FormEvent) {
    event.preventDefault();
    const note = text.trim();
    if (!note || createStatus === 'saving') return;
    setCreateStatus('saving');
    onPendingChange(true);
    try {
      const { data, error } = await supabase
        .from('visit_observations')
        .insert({
          user_id: userId,
          question: note,
          kind,
          next_appointment_date: nextDate || null,
          include_in_report: includeInPdf,
        })
        .select(observationFields)
        .single();
      if (error || !data) {
        setCreateStatus('error');
        return;
      }
      setItems((previous) => {
        const next = [data as VisitObservation, ...previous];
        onLoaded?.(next);
        return next;
      });
      setText('');
      setNextDate('');
      setIncludeInPdf(false);
      setKind('general_indication');
      setCreateStatus('idle');
    } catch {
      setCreateStatus('error');
    } finally {
      onPendingChange(false);
    }
  }

  return (
    <div ref={sectionRef} id="visit-observations" className="scroll-mt-4">
      <Panel
        icon="bookmark"
        title={es ? 'Observaciones de la consulta' : 'Visit observations'}
        subtitle={
          es
            ? 'Registra ajustes de medicación, estudios solicitados, indicaciones o derivaciones.'
            : 'Record medication changes, requested studies, instructions, or referrals.'
        }
      >
        <form onSubmit={handleCreate} className="flex flex-col gap-3 rounded-2xl bg-secondary/50 p-4 border border-border">
          <KindSelector value={kind} onChange={setKind} lang={lang} disabled={createStatus === 'saving'} />
          <label className="flex flex-col gap-1 text-sm font-medium">
            {es ? 'Observación clínica' : 'Clinical observation'}
            <textarea
              value={text}
              onChange={(event) => {
                setText(event.target.value);
                if (createStatus === 'error') setCreateStatus('idle');
              }}
              maxLength={500}
              rows={2}
              disabled={createStatus === 'saving'}
              placeholder={
                es
                  ? 'Ej. Endocrinóloga aumentó metformina a 850 mg'
                  : 'e.g. Endocrinologist increased metformin to 850 mg'
              }
              className={inputCls}
            />
          </label>
          <div className="flex flex-wrap items-end justify-between gap-3">
            <label className="flex flex-col gap-1 text-sm font-medium">
              {es ? 'Próxima consulta (opcional)' : 'Next appointment (optional)'}
              <input
                type="date"
                value={nextDate}
                onChange={(event) => setNextDate(event.target.value)}
                disabled={createStatus === 'saving'}
                className={`${inputCls} max-w-56`}
              />
            </label>
            <label className="inline-flex min-h-11 items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={includeInPdf}
                disabled={createStatus === 'saving'}
                onChange={(event) => setIncludeInPdf(event.target.checked)}
                className="size-4 accent-primary"
              />
              {es ? 'Incluir en PDF' : 'Include in PDF'}
            </label>
          </div>
          {createStatus === 'error' && (
            <p role="alert" className="text-sm text-destructive">
              {es ? 'No pudimos guardar la observación. Vuelve a intentarlo.' : 'Could not save the observation. Try again.'}
            </p>
          )}
          <div className="flex flex-wrap items-center gap-3">
            <button type="submit" disabled={createStatus === 'saving' || !text.trim()} className={primaryBtn}>
              {createStatus === 'saving' ? (es ? 'Guardando…' : 'Saving…') : (es ? 'Guardar observación' : 'Save observation')}
            </button>
          </div>
        </form>

        {status === 'loading' ? (
          <p role="status" className="text-sm text-muted-foreground">
            {es ? 'Cargando observaciones…' : 'Loading observations…'}
          </p>
        ) : status === 'error' ? (
          <div className="text-sm">
            <p role="alert">{es ? 'No pudimos cargar tus observaciones.' : 'Could not load your observations.'}</p>
            <button
              type="button"
              className="min-h-10 font-semibold text-vino underline"
              onClick={() => {
                setStatus('loading');
                setAttempt((n) => n + 1);
              }}
            >
              {es ? 'Reintentar' : 'Retry'}
            </button>
          </div>
        ) : items.length > 0 ? (
          <ul className="divide-y divide-border">
            {items.map((item) => (
              <ObservationRow
                key={item.id}
                item={item}
                userId={userId}
                lang={lang}
                onPendingChange={onPendingChange}
                onCreateTask={onCreateTask}
                onUpdate={(updated) =>
                  setItems((previous) => {
                    const next = previous.map((row) => (row.id === updated.id ? updated : row));
                    onLoaded?.(next);
                    return next;
                  })
                }
                onRemove={() => setItems((previous) => {
                  const next = previous.filter((row) => row.id !== item.id);
                  onLoaded?.(next);
                  return next;
                })}
              />
            ))}
          </ul>
        ) : (
          <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-muted-foreground">
            <p>{es ? 'Aún no tienes observaciones registradas.' : 'No observations recorded yet.'}</p>
            <Link href="/trends" className="inline-flex min-h-10 items-center font-semibold text-vino underline underline-offset-4">
              {es ? 'Elige qué guardar desde Mis patrones' : 'Choose what to save from My patterns'}
            </Link>
          </div>
        )}
      </Panel>
    </div>
  );
}
