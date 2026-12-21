'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { Icon } from '@/components/ui/Icon';
import type { PMOSOverviewData } from '@/hooks/usePMOSOverview';
import type { Appointment } from '@/lib/pmos/appointments';
import type { VisitObservation } from '@/lib/pmos/visitObservations';
import { formatObservationDate, observationKindLabel } from '@/lib/pmos/visitObservations';
import { LAB_MARKERS, effectiveRange, formatRange, markerStatus } from '@/lib/pmos/metrics';
import { parseLocalDate } from '@/lib/medications/schedule';
import {
  CONCERN_OPTIONS,
  FOLLOW_UP_ACTIONS,
  addMonthsISO,
  summarizeChangesSince,
  trackingHrefForTask,
  type FollowUpActionType,
  type Lang,
  type QuestionMeta,
  type VisitFollowUpTask,
} from '@/lib/pmos/visitContinuity';
import { Panel, primaryBtn } from './ui';

export interface VisitQuestionItem {
  id: string;
  question: string;
  answer: string | null;
  done: boolean;
  created_at: string;
  appointment_id?: string | null;
}

const inputCls =
  'min-h-11 w-full rounded-xl border border-border bg-secondary px-3 py-2 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-primary/40';

const fmtDate = (iso: string, lang: Lang) =>
  parseLocalDate(iso.slice(0, 10)).toLocaleDateString(lang === 'es' ? 'es-MX' : 'en-US', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).replace('.', '');

/** Selector of main concerns for the current consultation. */
export const ConcernsSelector: React.FC<{
  lang: Lang;
  selected: string[];
  onToggle: (id: string) => void;
}> = ({ lang, selected, onToggle }) => {
  const es = lang === 'es';
  return (
    <Panel
      icon="priority_high"
      title={es ? 'Qué te preocupa más' : 'Top concerns'}
      subtitle={
        es
          ? 'Marca los temas principales para tenerlos a mano al empezar la consulta.'
          : 'Select the main topics to keep top of mind when your visit starts.'
      }
    >
      <div role="group" aria-label={es ? 'Problemas principales' : 'Top concerns'} className="flex flex-wrap gap-2">
        {CONCERN_OPTIONS.map((c) => {
          const active = selected.includes(c.id);
          return (
            <button
              key={c.id}
              type="button"
              aria-pressed={active}
              onClick={() => onToggle(c.id)}
              className={`min-h-10 px-4 rounded-full text-sm font-semibold border transition-colors ${
                active
                  ? 'bg-rosa-soft border-primary/50 text-vino'
                  : 'bg-secondary border-transparent text-foreground hover:border-primary/40'
              }`}
            >
              {c[lang]}
            </button>
          );
        })}
      </div>
    </Panel>
  );
};

/** Compact summary of recorded changes since the previous consultation. */
export const ChangesSinceLastVisitCard: React.FC<{
  lang: Lang;
  data: PMOSOverviewData | null;
  lastVisit: Appointment | null;
  hideNumbers: boolean;
}> = ({ lang, data, lastVisit, hideNumbers }) => {
  const es = lang === 'es';
  if (!data || !lastVisit) return null;
  const changes = summarizeChangesSince(data, lastVisit.date, lang, hideNumbers);
  return (
    <Panel
      icon="history"
      title={es ? 'Cambios desde tu última cita' : 'Changes since your last visit'}
      subtitle={
        es
          ? `Comparando registros desde el ${fmtDate(lastVisit.date, lang)}.`
          : `Comparing logs since ${fmtDate(lastVisit.date, lang)}.`
      }
    >
      {changes.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          {es
            ? 'No hay nuevos registros de análisis, ciclos, dosis o síntomas desde esa fecha.'
            : 'No new lab, cycle, dose, or symptom records since that date.'}
        </p>
      ) : (
        <ul className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          {changes.map((item) => {
            const body = (
              <>
                <span className="size-10 shrink-0 rounded-full bg-rosa-soft text-vino flex items-center justify-center" aria-hidden="true">
                  <Icon name={item.icon} size={18} />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-semibold text-foreground">{item.label}</span>
                  <span className="block text-xs text-muted-foreground">{item.detail}</span>
                </span>
              </>
            );
            return (
              <li key={item.id}>
                {item.href ? (
                  <Link href={item.href} className="flex items-center gap-3 rounded-2xl bg-secondary p-3.5 hover:bg-rosa-soft/40 transition-colors">
                    {body}
                  </Link>
                ) : (
                  <div className="flex items-center gap-3 rounded-2xl bg-secondary p-3.5">{body}</div>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </Panel>
  );
};

/** Simplified, large-type mode designed to be used during the medical consultation. */
export const DuringVisitMode: React.FC<{
  lang: Lang;
  data: PMOSOverviewData | null;
  hideNumbers: boolean;
  concerns: string[];
  questions: VisitQuestionItem[];
  questionMeta: Record<string, QuestionMeta>;
  lastVisit: Appointment | null;
  onUpdateQuestion: (id: string, patch: Partial<VisitQuestionItem>) => Promise<void>;
  onAddObservation: (text: string) => Promise<boolean>;
  onExit: () => void;
}> = ({
  lang,
  data,
  hideNumbers,
  concerns,
  questions,
  questionMeta,
  lastVisit,
  onUpdateQuestion,
  onAddObservation,
  onExit,
}) => {
  const es = lang === 'es';
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [savedId, setSavedId] = useState<string | null>(null);
  const [showResults, setShowResults] = useState(false);
  const [quickNote, setQuickNote] = useState('');
  const [noteStatus, setNoteStatus] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle');

  const concernLabels = concerns
    .map((id) => CONCERN_OPTIONS.find((c) => c.id === id)?.[lang])
    .filter(Boolean) as string[];

  const latestLabs = (() => {
    if (!data) return [];
    const map = new Map<string, PMOSOverviewData['labs'][number]>();
    for (const l of [...data.labs].sort((a, b) => a.date.localeCompare(b.date))) {
      map.set(l.marker, l);
    }
    return Array.from(map.values()).slice(0, 10);
  })();

  const activeMeds = data?.medications.filter((m) => m.active !== false) ?? [];

  const saveAnswer = async (item: VisitQuestionItem) => {
    const val = (answers[item.id] ?? item.answer ?? '').trim();
    await onUpdateQuestion(item.id, { answer: val || null });
    setSavedId(item.id);
    window.setTimeout(() => setSavedId((curr) => (curr === item.id ? null : curr)), 2000);
  };

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-card bg-card p-4 sm:p-5">
        <div className="min-w-0">
          <p className="text-xs font-semibold uppercase tracking-wider text-vino">
            {es ? 'Modo simplificado' : 'Simplified mode'}
          </p>
          <h2 className="text-xl sm:text-2xl font-semibold text-foreground">
            {es ? 'Durante la consulta' : 'During your visit'}
          </h2>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setShowResults((v) => !v)}
            aria-expanded={showResults}
            className="inline-flex min-h-11 items-center gap-2 rounded-full bg-rosa-soft px-4 text-sm font-semibold text-vino"
          >
            <Icon name="science" size={18} />
            {showResults
              ? (es ? 'Ocultar resultados' : 'Hide results')
              : (es ? 'Resultados anteriores' : 'Previous results')}
          </button>
          <button
            type="button"
            onClick={onExit}
            className="inline-flex min-h-11 items-center gap-1.5 rounded-full bg-secondary px-4 text-sm font-semibold text-foreground"
          >
            {es ? 'Salir' : 'Exit'}
          </button>
        </div>
      </div>

      {concernLabels.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 rounded-2xl bg-card px-4 py-3">
          <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            {es ? 'Temas clave:' : 'Key topics:'}
          </span>
          {concernLabels.map((label) => (
            <span key={label} className="rounded-full bg-rosa-soft px-3 py-1 text-xs font-semibold text-vino">
              {label}
            </span>
          ))}
        </div>
      )}

      {showResults && (
        <Panel
          icon="science"
          title={es ? 'Resultados anteriores' : 'Previous results'}
          subtitle={es ? 'Acceso rápido durante la consulta.' : 'Quick access during the visit.'}
        >
          {activeMeds.length > 0 && (
            <div className="flex flex-col gap-1.5">
              <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                {es ? 'Medicación activa' : 'Active medication'}
              </p>
              <div className="flex flex-wrap gap-2">
                {activeMeds.map((m) => (
                  <span key={m.id} className="rounded-full bg-secondary px-3 py-1.5 text-sm font-semibold text-foreground">
                    {m.name}{!hideNumbers && m.dose ? ` · ${m.dose}` : ''}
                  </span>
                ))}
              </div>
            </div>
          )}

          {latestLabs.length > 0 ? (
            <ul className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {latestLabs.map((l) => {
                const info = LAB_MARKERS.find((m) => m.key === l.marker);
                const status = info ? markerStatus(info, l.value, { low: l.ref_low ?? null, high: l.ref_high ?? null }) : 'none';
                const range = info ? effectiveRange(info, { low: l.ref_low ?? null, high: l.ref_high ?? null }) : null;
                const rangeStr = range ? formatRange(range.low, range.high, '', lang) : '';
                return (
                  <li key={`${l.marker}-${l.date}`} className="flex items-start justify-between gap-3 rounded-2xl bg-secondary p-3.5">
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-foreground">{info ? (es ? info.labelEs : info.label) : l.marker}</p>
                      <p className="text-xs text-muted-foreground">{fmtDate(l.date, lang)}{rangeStr && !hideNumbers ? ` · ${rangeStr}` : ''}</p>
                    </div>
                    <div className="text-right shrink-0">
                      {!hideNumbers && (
                        <p className="text-base font-semibold text-foreground tabular-nums">
                          {l.value} {info?.unit ?? ''}
                        </p>
                      )}
                      {status !== 'none' && (
                        <span className={`text-xs font-semibold ${status === 'ok' ? 'text-verde-ink' : 'text-vino'}`}>
                          {status === 'ok'
                            ? (es ? 'En rango' : 'In range')
                            : status === 'high'
                              ? (es ? 'Por encima' : 'Above')
                              : (es ? 'Por debajo' : 'Below')}
                        </span>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          ) : (
            <p className="text-sm text-muted-foreground">
              {es ? 'Aún no tienes análisis registrados.' : 'No lab results logged yet.'}
            </p>
          )}

          {lastVisit?.summary && (
            <div className="rounded-2xl bg-secondary/70 p-3.5">
              <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                {es ? `Resumen anterior (${fmtDate(lastVisit.date, lang)})` : `Previous summary (${fmtDate(lastVisit.date, lang)})`}
              </p>
              <p className="mt-1 text-sm text-foreground">{lastVisit.summary}</p>
            </div>
          )}
        </Panel>
      )}

      {questions.length === 0 ? (
        <Panel icon="help" title={es ? 'Sin preguntas todavía' : 'No questions yet'}>
          <p className="text-sm text-muted-foreground">
            {es ? 'Vuelve a "Preparar" para añadir preguntas antes de entrar.' : 'Switch back to "Prepare" to add questions before going in.'}
          </p>
        </Panel>
      ) : (
        <ul className="flex flex-col gap-4">
          {questions.map((item, idx) => {
            const isHigh = questionMeta[item.id]?.priority === 'high';
            const value = answers[item.id] ?? item.answer ?? '';
            return (
              <li
                key={item.id}
                className={`rounded-card bg-card p-5 sm:p-7 flex flex-col gap-4 border ${
                  item.done ? 'border-border opacity-75' : isHigh ? 'border-primary/40' : 'border-transparent'
                }`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2 mb-1.5">
                      <span className="text-xs font-semibold text-muted-foreground tabular-nums">
                        {es ? `Pregunta ${idx + 1}` : `Question ${idx + 1}`}
                      </span>
                      {isHigh && (
                        <span className="rounded-full bg-rosa-soft px-2.5 py-0.5 text-xs font-semibold text-vino">
                          {es ? 'Prioridad alta' : 'High priority'}
                        </span>
                      )}
                    </div>
                    <p className={`text-xl sm:text-2xl font-semibold leading-snug text-foreground ${item.done ? 'line-through text-muted-foreground' : ''}`}>
                      {item.question}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => void onUpdateQuestion(item.id, { done: !item.done })}
                    aria-label={item.done ? (es ? 'Reabrir' : 'Reopen') : (es ? 'Marcar como respondida' : 'Mark as answered')}
                    className={`size-11 shrink-0 rounded-full flex items-center justify-center border-2 transition-colors ${
                      item.done
                        ? 'bg-verde border-verde text-white dark:text-[#2A1A22]'
                        : 'bg-card border-border-empty text-muted-foreground hover:border-primary'
                    }`}
                  >
                    <Icon name="check" size={20} />
                  </button>
                </div>
                <textarea
                  value={value}
                  rows={3}
                  onChange={(e) => setAnswers((prev) => ({ ...prev, [item.id]: e.target.value }))}
                  onBlur={() => void saveAnswer(item)}
                  placeholder={es ? 'Escribe aquí la respuesta o indicación de tu médica…' : 'Write your doctor’s answer or note here…'}
                  aria-label={`${es ? 'Respuesta para' : 'Answer for'} ${item.question}`}
                  className="w-full rounded-2xl bg-secondary px-4 py-3 text-base text-foreground focus:outline-none focus:ring-2 focus:ring-primary/40"
                />
                <div className="flex items-center justify-between gap-2">
                  <span role="status" className="text-xs text-muted-foreground">
                    {savedId === item.id ? (es ? 'Respuesta guardada.' : 'Answer saved.') : ''}
                  </span>
                  <button
                    type="button"
                    onClick={() => void saveAnswer(item)}
                    className="min-h-10 rounded-full bg-secondary px-4 text-sm font-semibold text-foreground hover:bg-rosa-soft hover:text-vino transition-colors"
                  >
                    {es ? 'Guardar respuesta' : 'Save answer'}
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      )}

      <Panel
        icon="edit_note"
        title={es ? 'Anotar indicación rápida' : 'Quick note'}
        subtitle={es ? 'Guárdala como observación para convertirla en tarea al salir.' : 'Save it as an observation to turn into a task afterward.'}
      >
        <form
          className="flex flex-col sm:flex-row gap-2"
          onSubmit={async (e) => {
            e.preventDefault();
            const clean = quickNote.trim();
            if (!clean) return;
            setNoteStatus('saving');
            const ok = await onAddObservation(clean);
            if (ok) {
              setQuickNote('');
              setNoteStatus('saved');
              window.setTimeout(() => setNoteStatus('idle'), 2500);
            } else {
              setNoteStatus('error');
            }
          }}
        >
          <input
            value={quickNote}
            onChange={(e) => setQuickNote(e.target.value)}
            maxLength={500}
            placeholder={es ? 'Ej. Repetir HbA1c en 3 meses' : 'e.g. Repeat HbA1c in 3 months'}
            className="flex-1 min-w-0 min-h-12 rounded-full bg-secondary px-5 text-base text-foreground focus:outline-none focus:ring-2 focus:ring-primary/40"
          />
          <button type="submit" disabled={noteStatus === 'saving' || !quickNote.trim()} className={`${primaryBtn} min-h-12`}>
            {noteStatus === 'saving' ? (es ? 'Guardando…' : 'Saving…') : (es ? 'Guardar' : 'Save')}
          </button>
        </form>
        {noteStatus === 'saved' && <p role="status" className="text-sm text-verde-ink">{es ? 'Guardada en Observaciones.' : 'Saved to Observations.'}</p>}
        {noteStatus === 'error' && <p role="alert" className="text-sm text-destructive">{es ? 'No se pudo guardar.' : 'Could not save.'}</p>}
      </Panel>
    </div>
  );
};

/** Post-consultation concrete tasks and quick converters. */
export const FollowUpTasksCard: React.FC<{
  lang: Lang;
  today: string;
  appointmentId: string | null;
  tasks: VisitFollowUpTask[];
  labs: PMOSOverviewData['labs'];
  hideNumbers: boolean;
  onAddTask: (task: Omit<VisitFollowUpTask, 'id' | 'createdAt' | 'done'>) => void;
  onToggleTask: (id: string) => void;
  onRemoveTask: (id: string) => void;
  onLinkLab: (id: string, labKey: string | null) => void;
  onScheduleAppointment: (date: string, note: string) => Promise<boolean>;
}> = ({
  lang,
  today,
  appointmentId,
  tasks,
  labs,
  hideNumbers,
  onAddTask,
  onToggleTask,
  onRemoveTask,
  onLinkLab,
  onScheduleAppointment,
}) => {
  const es = lang === 'es';
  const [title, setTitle] = useState('');
  const [actionType, setActionType] = useState<FollowUpActionType>('reminder');
  const [dueDate, setDueDate] = useState('');
  const [schedulingId, setSchedulingId] = useState<string | null>(null);
  const [scheduleDate, setScheduleDate] = useState(addMonthsISO(today, 3));
  const [scheduleMsg, setScheduleMsg] = useState<string | null>(null);

  const visibleLabs = [...labs].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 12);

  return (
    <Panel
      icon="checklist"
      title={es ? 'Acciones después de la consulta' : 'Post-visit actions'}
      subtitle={
        es
          ? 'Convierte cada indicación en una tarea concreta. Lo que quede pendiente aparecerá en tu próxima cita.'
          : 'Turn each indication into a concrete task. Anything left open carries into your next visit.'
      }
    >
      <form
        className="flex flex-col gap-3 rounded-2xl bg-secondary/60 p-4 border border-border"
        onSubmit={(e) => {
          e.preventDefault();
          const clean = title.trim();
          if (!clean) return;
          onAddTask({
            appointmentId,
            title: clean,
            actionType,
            dueDate: dueDate || (actionType === 'appointment' ? addMonthsISO(today, 3) : null),
          });
          setTitle('');
          setDueDate('');
        }}
      >
        <div className="flex flex-wrap gap-2">
          {(Object.keys(FOLLOW_UP_ACTIONS) as FollowUpActionType[]).map((type) => {
            const meta = FOLLOW_UP_ACTIONS[type];
            const active = actionType === type;
            return (
              <button
                key={type}
                type="button"
                aria-pressed={active}
                onClick={() => setActionType(type)}
                className={`inline-flex items-center gap-1.5 min-h-10 rounded-full px-3.5 text-sm font-semibold border transition-colors ${
                  active
                    ? 'bg-rosa-soft border-primary/50 text-vino'
                    : 'bg-card border-border text-foreground hover:border-primary/40'
                }`}
              >
                <Icon name={meta.icon} size={16} />
                {meta.cta[lang]}
              </button>
            );
          })}
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-[minmax(0,1fr)_auto] gap-2">
          <input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            maxLength={200}
            placeholder={FOLLOW_UP_ACTIONS[actionType].label[lang]}
            className={inputCls}
          />
          <input
            type="date"
            value={dueDate}
            onChange={(e) => setDueDate(e.target.value)}
            aria-label={es ? 'Fecha sugerida' : 'Suggested date'}
            className={`${inputCls} sm:w-44`}
          />
        </div>
        <button type="submit" disabled={!title.trim()} className={`${primaryBtn} self-start`}>
          {es ? 'Añadir tarea' : 'Add task'}
        </button>
      </form>

      {scheduleMsg && <p role="status" className="text-sm text-verde-ink">{scheduleMsg}</p>}

      {tasks.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          {es
            ? 'Aún no tienes tareas de seguimiento. Puedes añadir una arriba o convertir una observación.'
            : 'No follow-up tasks yet. Add one above or convert an observation.'}
        </p>
      ) : (
        <ul className="flex flex-col gap-2.5">
          {tasks.map((task) => {
            const meta = FOLLOW_UP_ACTIONS[task.actionType];
            const trackingHref = trackingHrefForTask(task.title);
            return (
              <li key={task.id} className="rounded-2xl bg-secondary p-4 flex flex-col gap-2.5">
                <div className="flex items-start gap-3">
                  <button
                    type="button"
                    onClick={() => onToggleTask(task.id)}
                    aria-label={task.done ? (es ? 'Marcar pendiente' : 'Mark pending') : (es ? 'Marcar completada' : 'Mark done')}
                    className={`size-7 mt-0.5 shrink-0 rounded-full flex items-center justify-center border-2 transition-colors ${
                      task.done
                        ? 'bg-verde border-verde text-white dark:text-[#2A1A22]'
                        : 'bg-card border-border-empty hover:border-primary'
                    }`}
                  >
                    {task.done && <Icon name="check" size={14} />}
                  </button>
                  <div className="min-w-0 flex-1">
                    <p className={`text-base font-semibold ${task.done ? 'line-through text-muted-foreground' : 'text-foreground'}`}>
                      {task.title}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {meta.cta[lang]}
                      {task.dueDate ? ` · ${fmtDate(task.dueDate, lang)}` : ''}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onRemoveTask(task.id)}
                    aria-label={es ? 'Eliminar tarea' : 'Remove task'}
                    className="size-9 shrink-0 inline-flex items-center justify-center rounded-full text-muted-foreground hover:text-destructive hover:bg-card"
                  >
                    <Icon name="close" size={16} />
                  </button>
                </div>

                <div className="flex flex-wrap items-center gap-2 pl-10">
                  {task.actionType === 'medication' && (
                    <Link href="/medications" className="inline-flex min-h-9 items-center gap-1.5 rounded-full bg-card px-3.5 text-xs font-semibold text-vino hover:bg-rosa-soft">
                      <Icon name="medication" size={15} /> {meta.cta[lang]}
                    </Link>
                  )}
                  {task.actionType === 'tracking' && (
                    <Link href={trackingHref} className="inline-flex min-h-9 items-center gap-1.5 rounded-full bg-card px-3.5 text-xs font-semibold text-vino hover:bg-rosa-soft">
                      <Icon name="monitoring" size={15} /> {meta.cta[lang]}
                    </Link>
                  )}
                  {task.actionType === 'reminder' && (
                    <Link href="/pmos?tab=labs" className="inline-flex min-h-9 items-center gap-1.5 rounded-full bg-card px-3.5 text-xs font-semibold text-vino hover:bg-rosa-soft">
                      <Icon name="science" size={15} /> {es ? 'Registrar cuando lo tengas' : 'Log when ready'}
                    </Link>
                  )}
                  {task.actionType === 'appointment' && !task.done && (
                    schedulingId === task.id ? (
                      <div className="flex flex-wrap items-center gap-2">
                        <input
                          type="date"
                          min={today}
                          value={scheduleDate}
                          onChange={(e) => setScheduleDate(e.target.value)}
                          className="min-h-9 rounded-full bg-card px-3 text-xs border border-border"
                        />
                        <button
                          type="button"
                          onClick={async () => {
                            const ok = await onScheduleAppointment(scheduleDate, task.title);
                            if (ok) {
                              onToggleTask(task.id);
                              setSchedulingId(null);
                              setScheduleMsg(es ? `Cita agendada para el ${fmtDate(scheduleDate, lang)}.` : `Appointment scheduled for ${fmtDate(scheduleDate, lang)}.`);
                            }
                          }}
                          className="min-h-9 rounded-full bg-primary px-3.5 text-xs font-semibold text-primary-foreground"
                        >
                          {es ? 'Confirmar cita' : 'Confirm visit'}
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => {
                          setScheduleDate(task.dueDate && task.dueDate >= today ? task.dueDate : addMonthsISO(today, 3));
                          setSchedulingId(task.id);
                        }}
                        className="inline-flex min-h-9 items-center gap-1.5 rounded-full bg-card px-3.5 text-xs font-semibold text-vino hover:bg-rosa-soft"
                      >
                        <Icon name="calendar_month" size={15} /> {meta.cta[lang]}
                      </button>
                    )
                  )}
                  {task.actionType === 'link_lab' && (
                    <div className="flex flex-wrap items-center gap-2">
                      {visibleLabs.length > 0 ? (
                        <select
                          value={task.linkedLabKey ?? ''}
                          onChange={(e) => onLinkLab(task.id, e.target.value || null)}
                          aria-label={es ? 'Vincular análisis' : 'Link lab result'}
                          className="min-h-9 rounded-full bg-card px-3 text-xs border border-border text-foreground"
                        >
                          <option value="">{es ? 'Elegir análisis…' : 'Choose lab result…'}</option>
                          {visibleLabs.map((l) => {
                            const info = LAB_MARKERS.find((m) => m.key === l.marker);
                            const key = `${l.marker}:${l.date}`;
                            const name = info ? (es ? info.labelEs : info.label) : l.marker;
                            const val = hideNumbers ? '' : ` · ${l.value}${info?.unit ? ` ${info.unit}` : ''}`;
                            return (
                              <option key={key} value={key}>
                                {name}{val} ({fmtDate(l.date, lang)})
                              </option>
                            );
                          })}
                        </select>
                      ) : (
                        <Link href="/pmos?tab=labs" className="inline-flex min-h-9 items-center gap-1.5 rounded-full bg-card px-3.5 text-xs font-semibold text-vino hover:bg-rosa-soft">
                          <Icon name="science" size={15} /> {es ? 'Añadir análisis primero' : 'Add lab result first'}
                        </Link>
                      )}
                    </div>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </Panel>
  );
};

/** Chronological history per consultation with linked questions, observations and pending tasks. */
export const VisitHistoryList: React.FC<{
  lang: Lang;
  today: string;
  appointments: Appointment[];
  questions: VisitQuestionItem[];
  observations: VisitObservation[];
  tasks: VisitFollowUpTask[];
  concernsByVisit: Record<string, string[]>;
  onToggleTask: (id: string) => void;
}> = ({ lang, today, appointments, questions, observations, tasks, concernsByVisit, onToggleTask }) => {
  const es = lang === 'es';
  const sorted = [...appointments].sort((a, b) => b.date.localeCompare(a.date));

  if (sorted.length === 0) {
    return (
      <Panel icon="history" title={es ? 'Historial de consultas' : 'Visit history'}>
        <p className="text-sm text-muted-foreground">
          {es
            ? 'Cuando agendes o registres citas, aquí verás el historial de cada consulta y qué quedó pendiente.'
            : 'Once you schedule visits, each consultation history and pending items will appear here.'}
        </p>
      </Panel>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      {sorted.map((appt) => {
        const isPast = appt.date < today;
        const linkedQuestions = questions.filter((q) => q.appointment_id === appt.id);
        const linkedTasks = tasks.filter((t) => t.appointmentId === appt.id);
        const pendingTasks = linkedTasks.filter((t) => !t.done);
        const concernLabels = (concernsByVisit[appt.id] ?? [])
          .map((id) => CONCERN_OPTIONS.find((c) => c.id === id)?.[lang])
          .filter(Boolean) as string[];
        const visitObs = observations.filter((o) => {
          const d = o.created_at.slice(0, 10);
          return d === appt.date;
        });

        return (
          <Panel
            key={appt.id}
            icon={isPast ? 'event_available' : 'event_upcoming'}
            title={fmtDate(appt.date, lang)}
            subtitle={[appt.specialty, appt.doctor, appt.place].filter(Boolean).join(' · ') || undefined}
            action={
              pendingTasks.length > 0 ? (
                <span className="rounded-full bg-rosa-soft px-3 py-1 text-xs font-semibold text-vino">
                  {es ? `${pendingTasks.length} pendiente${pendingTasks.length === 1 ? '' : 's'}` : `${pendingTasks.length} pending`}
                </span>
              ) : (
                <span className="rounded-full bg-secondary px-3 py-1 text-xs font-semibold text-muted-foreground">
                  {isPast ? (es ? 'Pasada' : 'Past') : (es ? 'Próxima' : 'Upcoming')}
                </span>
              )
            }
          >
            {concernLabels.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {concernLabels.map((label) => (
                  <span key={label} className="rounded-full bg-rosa-soft/70 px-3 py-1 text-xs font-semibold text-vino">
                    {label}
                  </span>
                ))}
              </div>
            )}

            {(appt.summary || appt.notes) && (
              <p className="rounded-2xl bg-secondary p-3.5 text-sm text-foreground">
                {appt.summary || appt.notes}
              </p>
            )}

            {linkedQuestions.length > 0 && (
              <div className="flex flex-col gap-2">
                <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  {es ? 'Preguntas' : 'Questions'}
                </p>
                <ul className="flex flex-col gap-2">
                  {linkedQuestions.map((q) => (
                    <li key={q.id} className="rounded-xl bg-secondary/70 px-3.5 py-2.5 text-sm">
                      <p className="font-semibold text-foreground">{q.question}</p>
                      {q.answer && <p className="mt-1 text-muted-foreground">{q.answer}</p>}
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {visitObs.length > 0 && (
              <div className="flex flex-col gap-2">
                <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  {es ? 'Observaciones' : 'Observations'}
                </p>
                <ul className="flex flex-col gap-1.5">
                  {visitObs.map((o) => (
                    <li key={o.id} className="text-sm text-foreground">
                      <span className="font-semibold text-vino">{observationKindLabel(o.kind, lang) ?? (es ? 'Nota' : 'Note')}:</span>{' '}
                      {o.question}
                      {o.next_appointment_date ? ` (${formatObservationDate(o.next_appointment_date, lang)})` : ''}
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {linkedTasks.length > 0 && (
              <div className="flex flex-col gap-2">
                <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  {es ? 'Seguimiento' : 'Follow-up'}
                </p>
                <ul className="flex flex-col gap-2">
                  {linkedTasks.map((t) => (
                    <li key={t.id} className="flex items-center gap-3 text-sm">
                      <button
                        type="button"
                        onClick={() => onToggleTask(t.id)}
                        aria-label={t.done ? (es ? 'Reabrir tarea' : 'Reopen task') : (es ? 'Completar tarea' : 'Complete task')}
                        className={`size-6 shrink-0 rounded-full flex items-center justify-center border-2 ${
                          t.done ? 'bg-verde border-verde text-white dark:text-[#2A1A22]' : 'border-border-empty bg-card'
                        }`}
                      >
                        {t.done && <Icon name="check" size={12} />}
                      </button>
                      <span className={t.done ? 'line-through text-muted-foreground' : 'text-foreground'}>{t.title}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </Panel>
        );
      })}
    </div>
  );
};
