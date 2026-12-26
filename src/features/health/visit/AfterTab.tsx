'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { Icon } from '@/components/ui/Icon';
import { Dialog } from '@/components/ui/Dialog';
import { toLocalISO } from '@/lib/medications/schedule';
import type { Appointment } from '@/lib/pmos/appointments';
import { FOLLOW_UP_ACTIONS, addMonthsISO, type FollowUpActionType } from '@/lib/pmos/visitContinuity';
import { OBSERVATION_KINDS, observationKindLabel, type ObservationKind, type VisitObservation } from '@/lib/pmos/visitObservations';
import { ReportStrip } from './ReportSheet';
import { TaskList } from './TaskList';
import { VisitFeedbackCard } from './VisitFeedbackCard';
import type { Report } from './useReport';
import type { Visit } from './useVisit';
import { ACTION_LOOK, DateLeaf, IconPicker, KIND_LOOK, NO_KIND_LOOK, cardBtn, field, iconBtn, observationLines, plain, primaryBtn, shortDay, softBtn, sub, textLink, tinted, title, toneVars } from './ui';

const dateLabel = 'flex min-w-0 flex-col gap-1.5 text-sm font-semibold';
const kindOptions = (lang: Visit['lang']) => OBSERVATION_KINDS.map((k) => ({ id: k.value, label: k[lang], ...KIND_LOOK[k.value] }));

export function AfterTab({ visit, report, onOpenReport }: { visit: Visit; report: Report; onOpenReport: () => void }) {
  const es = visit.lang === 'es';
  return (
    <div className="grid items-start gap-4 sm:gap-5 lg:grid-cols-2">
      <div className="flex min-w-0 flex-col gap-4 sm:gap-5">
        <VisitFeedbackCard visit={visit} />
        {visit.notesFor && <Summary key={visit.notesFor.id} visit={visit} appointment={visit.notesFor} />}
        <Indications visit={visit} />
      </div>
      <div className="flex min-w-0 flex-col gap-4 sm:gap-5">
        <Tasks visit={visit} />
        <ReportStrip visit={visit} report={report} onOpen={onOpenReport} />
        <Link href="/trends" className={`${textLink} self-start`}>{es ? 'Elige qué guardar desde Patrones' : 'Choose what to save from Patterns'}</Link>
      </div>
    </div>
  );
}

function Summary({ visit, appointment: a }: { visit: Visit; appointment: Appointment }) {
  const { lang, today, notify } = visit;
  const es = lang === 'es';
  const [text, setText] = useState(a.summary ?? '');
  const [next, setNext] = useState('');
  const [saving, setSaving] = useState(false);
  const save = async () => {
    setSaving(true);
    const ok = await visit.saveAppointment({ ...a, summary: text }, a.id);
    const scheduled = ok && next ? await visit.saveAppointment({ date: next, specialty: a.specialty, doctor: a.doctor, place: a.place }) : false;
    setSaving(false);
    if (scheduled) setNext('');
    if (ok && (!next || scheduled)) notify(scheduled ? (es ? 'Resumen y siguiente cita guardados' : 'Summary and next appointment saved') : es ? 'Resumen guardado' : 'Summary saved');
  };
  return (
    <section style={toneVars('rosa')} className={tinted}>
      <div className="flex items-center gap-4">
        <DateLeaf iso={a.date} lang={lang} />
        <div className="min-w-0"><h2 className={title}>{es ? '¿Qué te dijeron?' : 'What did they say?'}</h2><p className={sub}>{[a.specialty, a.doctor].filter(Boolean).join(', ')}</p></div>
      </div>
      <form className="flex flex-col gap-4" onSubmit={(e) => { e.preventDefault(); void save(); }}>
        <textarea rows={3} maxLength={2000} value={text} onChange={(e) => setText(e.target.value)} aria-label={es ? 'Resumen de la cita' : 'Visit summary'}
          placeholder={es ? 'Cambios de tratamiento, análisis que pidieron…' : 'Treatment changes, tests they ordered…'} className={`${field} !bg-card`} />
        <div className="flex flex-wrap items-end gap-3">
          <label className={`${dateLabel} flex-1 basis-44`}>{es ? 'Siguiente cita (opcional)' : 'Next appointment (optional)'}<input type="date" min={today} value={next} onChange={(e) => setNext(e.target.value)} className={`${field} !bg-card font-normal`} /></label>
          <button type="submit" disabled={saving} className={`${primaryBtn} !min-h-12`}>{es ? 'Guardar resumen' : 'Save summary'}</button>
        </div>
      </form>
    </section>
  );
}

function Indications({ visit }: { visit: Visit }) {
  const { lang, observations, notify } = visit;
  const es = lang === 'es';
  const [kind, setKind] = useState<ObservationKind>('general_indication');
  const [text, setText] = useState('');
  const [next, setNext] = useState('');
  const [include, setInclude] = useState(false);
  const [saving, setSaving] = useState(false);
  const [editing, setEditing] = useState<VisitObservation | null>(null);
  const add = async () => {
    if (!text.trim() || saving) return;
    setSaving(true);
    if (await observations.add({ question: text.trim(), kind, next_appointment_date: next || null, include_in_report: include })) {
      setText(''); setNext(''); setInclude(false); setKind('general_indication');
      notify(es ? 'Indicación guardada' : 'Indication saved');
    }
    setSaving(false);
  };
  return (
    <section id="visit-observations" className={`${plain} scroll-mt-4`}>
      <div><h2 className={title}>{es ? 'Anota cada indicación' : 'Write down each indication'}</h2><p className={sub}>{es ? '¿De qué tipo es?' : 'What kind is it?'}</p></div>
      <form className="flex flex-col gap-4" onSubmit={(e) => { e.preventDefault(); void add(); }}>
        <IconPicker label={es ? 'Tipo de indicación' : 'Kind of indication'} options={kindOptions(lang)} selected={[kind]} onPick={(k) => setKind(k as ObservationKind)} className="grid-cols-4" disabled={saving} />
        <textarea rows={2} maxLength={500} value={text} disabled={saving} onChange={(e) => setText(e.target.value)} aria-label={es ? 'Indicación' : 'Indication'}
          placeholder={es ? 'Ej. Endocrinóloga aumentó metformina a 850 mg' : 'e.g. Endocrinologist increased metformin to 850 mg'} className={field} />
        <div className="flex flex-wrap items-end gap-x-5 gap-y-2">
          <label className={`${dateLabel} flex-1 basis-44`}>{es ? 'Próxima consulta (opcional)' : 'Next visit (optional)'}<input type="date" value={next} disabled={saving} onChange={(e) => setNext(e.target.value)} className={`${field} font-normal`} /></label>
          <label className="inline-flex min-h-12 items-center gap-2.5 text-[15px] cursor-pointer"><input type="checkbox" checked={include} disabled={saving} onChange={(e) => setInclude(e.target.checked)} className="size-5 accent-primary" />{es ? 'Incluir en el informe' : 'Include in the report'}</label>
        </div>
        <button type="submit" disabled={saving || !text.trim()} className={`${primaryBtn} self-start`}>{saving ? (es ? 'Guardando…' : 'Saving…') : es ? 'Guardar indicación' : 'Save indication'}</button>
      </form>
      {observations.status === 'loading' && <p role="status" className={sub}>{es ? 'Cargando indicaciones…' : 'Loading indications…'}</p>}
      {observations.status === 'error' && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-3xl bg-rosa-soft px-4 py-2">
          <p role="alert" className="text-sm text-vino">{es ? 'No pudimos cargar tus indicaciones.' : 'Could not load your indications.'}</p>
          <button type="button" onClick={() => void observations.reload()} className={cardBtn}>{es ? 'Reintentar' : 'Retry'}</button>
        </div>
      )}
      {observations.items.length > 0 && <ul className="flex flex-col gap-2.5">{observations.items.map((o) => <Indication key={o.id} visit={visit} observation={o} onEdit={() => setEditing(o)} />)}</ul>}
      {editing && <EditDialog visit={visit} observation={editing} onClose={() => setEditing(null)} />}
    </section>
  );
}

function Indication({ visit, observation: o, onEdit }: { visit: Visit; observation: VisitObservation; onEdit: () => void }) {
  const { lang, today, hideNumbers, notify, tasks, observations } = visit;
  const es = lang === 'es';
  const [busy, setBusy] = useState(false);
  const look = o.kind ? KIND_LOOK[o.kind] : NO_KIND_LOOK;
  const { main, detail } = observationLines(o, lang, hideNumbers);
  const run = async (action: () => Promise<boolean>, done?: string) => { setBusy(true); const ok = await action(); setBusy(false); if (ok && done) notify(done); };
  return (
    <li style={toneVars(look.tone)} className="flex flex-col gap-2 rounded-3xl rounded-tl-md bg-[var(--c1)] p-3.5">
      <div className="flex items-center gap-2 text-[13px] font-semibold text-[var(--ct)]">
        <Icon name={look.icon} size={18} />{observationKindLabel(o.kind, lang) ?? (o.symptom_key ? (es ? 'Desde Patrones' : 'From Patterns') : es ? 'Nota' : 'Note')}
        <time dateTime={o.created_at} className="ml-auto font-normal text-muted-foreground">{shortDay(toLocalISO(new Date(o.created_at)), lang, today)}</time>
      </div>
      <p className="text-[15px] font-medium leading-snug [overflow-wrap:anywhere]">{main}</p>
      {detail && <p className={sub}>{detail}</p>}
      {o.next_appointment_date && <p className={sub}>{es ? 'Próxima consulta' : 'Next visit'}: {shortDay(o.next_appointment_date, lang, today)}</p>}
      <div className="flex flex-wrap items-center gap-2">
        {tasks.some((t) => t.sourceObservationId === o.id) ? <span className={sub}>{es ? 'Ya está en tus tareas' : 'Already in your tasks'}</span>
          : o.question.trim() && <button type="button" onClick={() => { visit.taskFromObservation(o); notify(es ? 'Tarea añadida' : 'Task added'); }} className={cardBtn}>{es ? 'Convertir en tarea' : 'Turn into task'}</button>}
        <button type="button" aria-pressed={o.include_in_report} disabled={busy} onClick={() => void run(() => observations.update(o.id, { include_in_report: !o.include_in_report }))} className={cardBtn}>
          <Icon name={o.include_in_report ? 'check' : 'add'} size={17} />{o.include_in_report ? (es ? 'En el informe' : 'In the report') : (es ? 'Al informe' : 'Add to report')}
        </button>
        <span className="ml-auto flex">
          <button type="button" disabled={busy} onClick={onEdit} aria-label={`${es ? 'Editar' : 'Edit'}: ${main}`} className={iconBtn}><Icon name="edit" size={18} /></button>
          <button type="button" disabled={busy} onClick={() => void run(() => observations.remove(o.id), es ? 'Indicación eliminada' : 'Indication deleted')} aria-label={`${es ? 'Eliminar' : 'Delete'}: ${main}`} className={iconBtn}><Icon name="close" size={18} /></button>
        </span>
      </div>
    </li>
  );
}

function EditDialog({ visit, observation: o, onClose }: { visit: Visit; observation: VisitObservation; onClose: () => void }) {
  const { lang, notify } = visit;
  const es = lang === 'es';
  const [kind, setKind] = useState(o.kind);
  const [text, setText] = useState(o.question);
  const [next, setNext] = useState(o.next_appointment_date ?? '');
  const [status, setStatus] = useState<'idle' | 'saving' | 'error'>('idle');
  // What comes from Patterns already says something without a note.
  const canSave = Boolean(o.symptom_key) || text.trim().length > 0;
  return (
    <Dialog title={es ? 'Editar indicación' : 'Edit indication'} onClose={onClose}>
      <form className="flex flex-col gap-4" onSubmit={async (e) => {
        e.preventDefault();
        if (!canSave) return;
        setStatus('saving');
        if (!(await visit.observations.update(o.id, { question: text.trim(), kind, next_appointment_date: next || null }))) { setStatus('error'); return; }
        notify(es ? 'Cambios guardados' : 'Changes saved');
        onClose();
      }}>
        <IconPicker label={es ? 'Tipo de indicación' : 'Kind of indication'} options={kindOptions(lang)} selected={kind ? [kind] : []} onPick={(k) => setKind(k as ObservationKind)} className="grid-cols-4" />
        <label className={dateLabel}>{o.symptom_key ? (es ? 'Pregunta u observación (opcional)' : 'Question or observation (optional)') : es ? 'Indicación' : 'Indication'}
          <textarea rows={2} maxLength={500} value={text} onChange={(e) => setText(e.target.value)} className={`${field} font-normal`} />
        </label>
        <label className={dateLabel}>{es ? 'Próxima consulta (opcional)' : 'Next visit (optional)'}<input type="date" value={next} onChange={(e) => setNext(e.target.value)} className={`${field} font-normal`} /></label>
        {status === 'error' && <p role="alert" className="text-sm text-destructive">{es ? 'No pudimos guardar el cambio. Vuelve a intentarlo.' : 'Could not save the change. Try again.'}</p>}
        <div className="flex flex-wrap gap-2">
          <button type="submit" disabled={!canSave || status === 'saving'} className={primaryBtn}>{es ? 'Guardar cambios' : 'Save changes'}</button>
          <button type="button" onClick={onClose} className={softBtn}>{es ? 'Cancelar' : 'Cancel'}</button>
        </div>
      </form>
    </Dialog>
  );
}

function Tasks({ visit }: { visit: Visit }) {
  const { lang, today, tasks } = visit;
  const es = lang === 'es';
  const [type, setType] = useState<FollowUpActionType | null>(null);
  const [text, setText] = useState('');
  const [due, setDue] = useState('');
  const open = tasks.filter((t) => !t.done);
  const options = (Object.keys(FOLLOW_UP_ACTIONS) as FollowUpActionType[]).map((id) => ({ id, label: FOLLOW_UP_ACTIONS[id].cta[lang], ...ACTION_LOOK[id] }));
  return (
    <section className={plain}>
      <div>
        <h2 className={title}>{open.length ? (es ? `Te toca hacer ${open.length} ${open.length === 1 ? 'cosa' : 'cosas'}` : `You have ${open.length} ${open.length === 1 ? 'thing' : 'things'} to do`) : es ? 'Lo que te toca hacer' : 'What you have to do'}</h2>
        <p className={sub}>{es ? 'Lo que quede sin hacer aparecerá al preparar tu próxima cita.' : 'Anything left open shows up when you prepare your next visit.'}</p>
      </div>
      {tasks.length ? <TaskList visit={visit} tasks={[...open, ...tasks.filter((t) => t.done)]} />
        : <p className="rounded-[22px] border-2 border-dashed border-muted-foreground/40 p-4 text-center text-[15px] text-muted-foreground">{es ? 'Aún no tienes tareas. Convierte una indicación o elige aquí qué quieres hacer.' : 'No tasks yet. Turn an indication into one or choose here what you want to do.'}</p>}
      <h3 className="text-base font-semibold">{es ? 'Añadir una tarea' : 'Add a task'}</h3>
      <IconPicker label={es ? 'Tipo de tarea' : 'Kind of task'} options={options} selected={type ? [type] : []} onPick={(id) => setType(type === id ? null : (id as FollowUpActionType))} className="grid-cols-3 sm:grid-cols-5" />
      {type && (
        <form className="flex flex-col gap-3" onSubmit={(e) => {
          e.preventDefault();
          if (!text.trim()) return;
          visit.addTask({ title: text.trim(), actionType: type, dueDate: due || (type === 'appointment' ? addMonthsISO(today, 3) : null) });
          setText(''); setDue(''); setType(null);
        }}>
          <input autoFocus value={text} maxLength={200} onChange={(e) => setText(e.target.value)} placeholder={FOLLOW_UP_ACTIONS[type].label[lang]} aria-label={es ? 'Tarea' : 'Task'} className={field} />
          <div className="flex flex-wrap items-end gap-3">
            <label className={`${dateLabel} flex-1 basis-44`}>{es ? '¿Para cuándo? (opcional)' : 'By when? (optional)'}<input type="date" value={due} onChange={(e) => setDue(e.target.value)} className={`${field} font-normal`} /></label>
            <button type="submit" disabled={!text.trim()} className={`${primaryBtn} !min-h-12`}>{es ? 'Añadir tarea' : 'Add task'}</button>
          </div>
        </form>
      )}
    </section>
  );
}
