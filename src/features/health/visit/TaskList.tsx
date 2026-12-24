'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { Icon } from '@/components/ui/Icon';
import { Dialog } from '@/components/ui/Dialog';
import { LAB_MARKERS } from '@/lib/pmos/metrics';
import { FOLLOW_UP_ACTIONS, addMonthsISO, type VisitFollowUpTask } from '@/lib/pmos/visitContinuity';
import type { Visit } from './useVisit';
import { ACTION_LOOK, Bubble, CheckButton, field, iconBtn, primaryBtn, shortDay, softBtn, sub, taskHref, toneVars } from './ui';

const actionBtn = 'inline-flex items-center justify-center min-h-11 px-4 rounded-full bg-[var(--c1)] text-[var(--ct)] text-sm font-semibold whitespace-nowrap hover:opacity-85 cursor-pointer';

const labName = (marker: string, lang: Visit['lang']) => {
  const info = LAB_MARKERS.find((m) => m.key === marker);
  return info ? (lang === 'es' ? info.labelEs : info.label) : marker;
};

/** Checklist of what she has to do. `compact` leaves out the shortcuts and the delete button. */
export function TaskList({ visit, tasks, compact }: { visit: Visit; tasks: VisitFollowUpTask[]; compact?: boolean }) {
  const { lang, today } = visit;
  const es = lang === 'es';
  const [dialog, setDialog] = useState<{ kind: 'schedule' | 'lab'; id: string } | null>(null);
  const open = dialog && tasks.find((t) => t.id === dialog.id);
  const detail = (t: VisitFollowUpTask) => {
    if (t.linkedLabKey) { const [marker, date] = t.linkedLabKey.split(':'); return `${labName(marker, lang)}, ${shortDay(date, lang, today)}`; }
    if (t.dueDate) return es ? `Para el ${shortDay(t.dueDate, lang, today)}` : `By ${shortDay(t.dueDate, lang, today)}`;
    return es ? 'Sin fecha' : 'No date';
  };
  const action = (t: VisitFollowUpTask) => {
    if (compact || t.done) return null;
    const label = t.linkedLabKey ? (es ? 'Cambiar' : 'Change') : t.actionType === 'reminder' ? (es ? 'Registrar cuando lo tengas' : 'Log when ready') : FOLLOW_UP_ACTIONS[t.actionType].cta[lang];
    const href = taskHref(t);
    return (
      <span className="max-sm:order-last max-sm:w-full max-sm:pl-11">
        {href ? <Link href={href} className={actionBtn}>{label}</Link>
          : <button type="button" onClick={() => setDialog({ kind: t.actionType === 'appointment' ? 'schedule' : 'lab', id: t.id })} className={actionBtn}>{label}</button>}
      </span>
    );
  };
  return (
    <>
      <ul className="flex flex-col gap-2">
        {tasks.map((t) => (
          <li key={t.id} style={toneVars(ACTION_LOOK[t.actionType].tone)} className="flex flex-wrap items-center gap-x-2 gap-y-1 rounded-[22px] bg-secondary px-3 py-2">
            <CheckButton done={t.done} onClick={() => visit.patchTask(t.id, { done: !t.done })}
              label={`${t.done ? (es ? 'Marcar pendiente' : 'Mark pending') : (es ? 'Marcar completada' : 'Mark done')}: ${t.title}`} />
            <div className="min-w-0 flex-1 py-1">
              <p className={`text-[15px] font-semibold leading-snug [overflow-wrap:anywhere] ${t.done ? 'text-muted-foreground line-through' : ''}`}>{t.title}</p>
              <p className="flex items-center gap-1.5 text-[13px] text-muted-foreground"><Icon name={ACTION_LOOK[t.actionType].icon} size={15} className="shrink-0 text-[var(--ct)]" />{detail(t)}</p>
            </div>
            {action(t)}
            {!compact && <button type="button" onClick={() => visit.removeTask(t.id)} aria-label={`${es ? 'Eliminar tarea' : 'Remove task'}: ${t.title}`} className={iconBtn}><Icon name="close" size={18} /></button>}
          </li>
        ))}
      </ul>
      {open && dialog.kind === 'schedule' && <ScheduleDialog visit={visit} task={open} onClose={() => setDialog(null)} />}
      {open && dialog.kind === 'lab' && <LabDialog visit={visit} task={open} onClose={() => setDialog(null)} />}
    </>
  );
}

function ScheduleDialog({ visit, task, onClose }: { visit: Visit; task: VisitFollowUpTask; onClose: () => void }) {
  const { lang, today, lastVisit, upcoming, notify } = visit;
  const es = lang === 'es';
  const [date, setDate] = useState(task.dueDate && task.dueDate >= today ? task.dueDate : addMonthsISO(today, 3));
  const [status, setStatus] = useState<'idle' | 'saving' | 'error'>('idle');
  const from = lastVisit ?? upcoming;
  return (
    <Dialog size="sm" title={es ? 'Agendar cita' : 'Schedule visit'} onClose={onClose}>
      <form className="flex flex-col gap-4" onSubmit={async (e) => {
        e.preventDefault();
        setStatus('saving');
        if (!(await visit.saveAppointment({ date, specialty: from?.specialty, doctor: from?.doctor, place: from?.place, notes: task.title }))) { setStatus('error'); return; }
        visit.patchTask(task.id, { done: true });
        notify(es ? `Cita agendada para el ${shortDay(date, lang, today)}` : `Appointment scheduled for ${shortDay(date, lang, today)}`);
        onClose();
      }}>
        <p className="text-base">{task.title}</p>
        <label className="flex flex-col gap-1.5 text-sm font-semibold">{es ? 'Fecha' : 'Date'}
          <input type="date" required min={today} value={date} onChange={(e) => setDate(e.target.value)} className={`${field} font-normal`} />
        </label>
        {status === 'error' && <p role="alert" className="text-sm text-destructive">{es ? 'No se pudo guardar. Vuelve a intentarlo.' : 'Could not save. Try again.'}</p>}
        <button type="submit" disabled={status === 'saving'} className={`${primaryBtn} self-start`}>{es ? 'Confirmar cita' : 'Confirm visit'}</button>
      </form>
    </Dialog>
  );
}

function LabDialog({ visit, task, onClose }: { visit: Visit; task: VisitFollowUpTask; onClose: () => void }) {
  const { lang, today, data, hideNumbers } = visit;
  const es = lang === 'es';
  const labs = [...(data?.labs ?? [])].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 12);
  const link = (key: string | null) => { visit.patchTask(task.id, { linkedLabKey: key }); onClose(); };
  return (
    <Dialog title={es ? 'Vincular análisis' : 'Link lab result'} description={task.title} onClose={onClose}>
      {labs.length === 0 ? (
        <>
          <p className={sub}>{es ? 'Aún no tienes análisis registrados.' : 'No lab results logged yet.'}</p>
          <Link href="/pmos?tab=labs" className={`${primaryBtn} self-start`}>{es ? 'Registrar resultados' : 'Log results'}</Link>
        </>
      ) : (
        <ul style={toneVars('agua')} className="flex flex-col gap-2">
          {labs.map((l) => {
            const key = `${l.marker}:${l.date.slice(0, 10)}`;
            const on = task.linkedLabKey === key;
            const unit = LAB_MARKERS.find((m) => m.key === l.marker)?.unit;
            return (
              <li key={key}>
                <button type="button" aria-pressed={on} onClick={() => link(on ? null : key)}
                  className={`flex w-full items-center gap-3 rounded-[22px] p-3 text-left cursor-pointer ${on ? 'bg-rosa-soft ring-[1.5px] ring-inset ring-rosa' : 'bg-secondary hover:bg-segmented'}`}>
                  <Bubble icon="science" />
                  <span className="min-w-0 flex-1"><span className="block font-semibold">{labName(l.marker, lang)}</span>
                    <span className="block text-sm text-muted-foreground">{hideNumbers ? '' : `${l.value}${unit ? ` ${unit}` : ''}, `}{shortDay(l.date, lang, today)}</span></span>
                  {on && <Icon name="check" size={20} />}
                </button>
              </li>
            );
          })}
        </ul>
      )}
      {task.linkedLabKey && <button type="button" onClick={() => link(null)} className={`${softBtn} self-start`}>{es ? 'Quitar vínculo' : 'Remove link'}</button>}
    </Dialog>
  );
}
