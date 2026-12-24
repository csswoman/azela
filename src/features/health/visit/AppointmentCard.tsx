'use client';

import React, { useState } from 'react';
import { Icon } from '@/components/ui/Icon';
import { Dialog } from '@/components/ui/Dialog';
import { daysUntil, type Appointment } from '@/lib/pmos/appointments';
import { parseLocalDate, toLocalISO } from '@/lib/medications/schedule';
import type { Visit } from './useVisit';
import { DateLeaf, IconPicker, cardBtn, dayNumber, field, longDay, plain, primaryBtn, softBtn, sub, tinted, title, toneVars, weekday, type IconOption } from './ui';

const OTHER = 'other';
const SPECIALTIES: { id: string; icon: string; tone: IconOption['tone']; es: string; en: string }[] = [
  { id: 'gyn', icon: 'spa', tone: 'rosa', es: 'Ginecología', en: 'Gynecology' },
  { id: 'endo', icon: 'biotech', tone: 'lila', es: 'Endocrinología', en: 'Endocrinology' },
  { id: 'general', icon: 'stethoscope', tone: 'agua', es: 'Medicina general', en: 'General practice' },
  { id: OTHER, icon: 'more_horiz', tone: 'durazno', es: 'Otra', en: 'Other' },
];

/** The next five weekdays, starting tomorrow. */
function nextWeekdays(today: string, n = 5): string[] {
  const out: string[] = [];
  const d = parseLocalDate(today);
  while (out.length < n) {
    d.setDate(d.getDate() + 1);
    if (d.getDay() !== 0 && d.getDay() !== 6) out.push(toLocalISO(d));
  }
  return out;
}

export function AppointmentCard({ visit }: { visit: Visit }) {
  const { lang, upcoming } = visit;
  const [editing, setEditing] = useState<Partial<Appointment> | null>(null);
  const [removing, setRemoving] = useState(false);
  return (
    <>
      {upcoming
        ? <Ticket visit={visit} appointment={upcoming} onEdit={() => setEditing(upcoming)} onRemove={() => setRemoving(true)} />
        : <QuickSchedule visit={visit} onMore={setEditing} />}
      {editing && <AppointmentDialog visit={visit} initial={editing} onClose={() => setEditing(null)} />}
      {removing && upcoming && (
        <Dialog role="alertdialog" size="sm" title={lang === 'es' ? '¿Eliminar esta cita?' : 'Delete this appointment?'} onClose={() => setRemoving(false)}
          footer={
            <div className="flex flex-wrap gap-2">
              <button type="button" onClick={() => { setRemoving(false); void visit.removeAppointment(upcoming.id); }} className={primaryBtn}>{lang === 'es' ? 'Eliminar cita' : 'Delete appointment'}</button>
              <button type="button" onClick={() => setRemoving(false)} className={softBtn}>{lang === 'es' ? 'Conservar' : 'Keep'}</button>
            </div>
          }>
          <p className="text-base">{longDay(upcoming.date, lang)}. {lang === 'es' ? 'Tus preguntas se quedan.' : 'Your questions stay.'}</p>
        </Dialog>
      )}
    </>
  );
}

function Ticket({ visit, appointment: a, onEdit, onRemove }: { visit: Visit; appointment: Appointment; onEdit: () => void; onRemove: () => void }) {
  const { lang, today } = visit;
  const es = lang === 'es';
  const n = daysUntil(a.date, today);
  const when = n === 0 ? (es ? 'Hoy' : 'Today') : n === 1 ? (es ? 'Mañana' : 'Tomorrow') : es ? `En ${n} días` : `In ${n} days`;
  return (
    <section style={toneVars('rosa')} className={tinted}>
      <div className="flex flex-wrap items-center gap-4 sm:gap-5">
        <DateLeaf iso={a.date} lang={lang} />
        <div className="flex min-w-[170px] flex-1 flex-col gap-2">
          <h2 className="text-2xl font-semibold leading-tight tracking-tight">{when}{a.time ? (es ? `, a las ${a.time}` : `, at ${a.time}`) : ''}</h2>
          <Details appointment={a} />
          {a.notes && <p className={sub}>{a.notes}</p>}
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={onEdit} className={cardBtn}>{a.time || a.doctor ? (es ? 'Editar' : 'Edit') : (es ? 'Añadir hora y lugar' : 'Add time and place')}</button>
          <button type="button" onClick={onRemove} className={cardBtn}>{es ? 'Eliminar' : 'Delete'}</button>
        </div>
      </div>
    </section>
  );
}

/** Who, where and when, each with its icon. */
export function Details({ appointment: a, time }: { appointment: Appointment; time?: boolean }) {
  const items = [time ? [a.time, 'schedule'] : [a.specialty, 'stethoscope'], [a.doctor, 'person'], [a.place, 'place']].filter(([text]) => text) as [string, string][];
  if (!items.length) return null;
  return (
    <ul className="flex flex-wrap gap-x-4 gap-y-1 text-sm text-foreground">
      {items.map(([text, icon]) => <li key={icon} className="flex min-w-0 items-center gap-1.5"><Icon name={icon} size={17} className="shrink-0 text-vino" />{text}</li>)}
    </ul>
  );
}

function QuickSchedule({ visit, onMore }: { visit: Visit; onMore: (a: Partial<Appointment>) => void }) {
  const { lang, today, notify } = visit;
  const es = lang === 'es';
  const days = nextWeekdays(today);
  const [day, setDay] = useState(days[0]);
  const [custom, setCustom] = useState<string | null>(null);
  const [spec, setSpec] = useState('endo');
  const [other, setOther] = useState('');
  const [saving, setSaving] = useState(false);
  const date = custom ?? day;
  const specialty = (spec === OTHER ? other.trim() : SPECIALTIES.find((s) => s.id === spec)![lang]) || null;
  const box = (on: boolean) => `flex min-h-[78px] min-w-0 flex-col items-center justify-center gap-0.5 rounded-[20px] text-sm transition-colors cursor-pointer ${on ? 'bg-foreground text-background' : 'bg-secondary text-muted-foreground hover:bg-segmented'}`;
  const save = async () => {
    if (!date || date < today) { notify(es ? 'Elige una fecha de hoy en adelante' : 'Pick a date from today on'); return; }
    setSaving(true);
    if (await visit.saveAppointment({ date, specialty })) notify(es ? 'Cita guardada' : 'Appointment saved');
    setSaving(false);
  };
  return (
    <section className={plain}>
      <h2 className={title}>{es ? '¿Cuándo es tu cita?' : 'When is your appointment?'}</h2>
      <div className="flex flex-col gap-2">
        <div role="group" aria-label={es ? 'Día de la cita' : 'Appointment day'} className="grid grid-cols-3 gap-2 sm:grid-cols-6">
          {days.map((d) => {
            const on = custom === null && day === d;
            return (
              <button key={d} type="button" aria-pressed={on} aria-label={longDay(d, lang)} onClick={() => { setDay(d); setCustom(null); }} className={box(on)}>
                {weekday(d, lang)}<b className={`text-2xl font-semibold leading-none ${on ? '' : 'text-foreground'}`}>{dayNumber(d)}</b>
              </button>
            );
          })}
          <button type="button" aria-pressed={custom !== null} onClick={() => setCustom(custom ?? '')} className={box(custom !== null)}><Icon name="calendar_month" size={22} />{es ? 'Otra fecha' : 'Other date'}</button>
        </div>
        {custom !== null && <input type="date" min={today} value={custom} onChange={(e) => setCustom(e.target.value)} aria-label={es ? 'Fecha de la cita' : 'Appointment date'} className={`${field} sm:max-w-60`} />}
      </div>
      <IconPicker label={es ? 'Especialidad' : 'Specialty'} options={SPECIALTIES.map((s) => ({ ...s, label: s[lang] }))} selected={[spec]} onPick={setSpec} className="grid-cols-2 min-[480px]:grid-cols-4" />
      {spec === OTHER && <input value={other} maxLength={100} onChange={(e) => setOther(e.target.value)} placeholder={es ? 'Especialidad' : 'Specialty'} aria-label={es ? 'Especialidad' : 'Specialty'} className={`${field} sm:max-w-80`} />}
      <div className="flex flex-wrap gap-2">
        <button type="button" disabled={saving} onClick={() => void save()} className={primaryBtn}>{es ? 'Guardar cita' : 'Save appointment'}</button>
        <button type="button" onClick={() => onMore({ date, specialty })} className={softBtn}>{es ? 'Añadir hora, médica y lugar' : 'Add time, doctor and place'}</button>
      </div>
    </section>
  );
}

function AppointmentDialog({ visit, initial, onClose }: { visit: Visit; initial: Partial<Appointment>; onClose: () => void }) {
  const { lang, today, notify } = visit;
  const es = lang === 'es';
  const [f, setF] = useState({ date: initial.date ?? '', time: initial.time ?? '', specialty: initial.specialty ?? '', doctor: initial.doctor ?? '', place: initial.place ?? '', notes: initial.notes ?? '' });
  const [status, setStatus] = useState<'idle' | 'saving' | 'error'>('idle');
  const input = (key: 'date' | 'time' | 'specialty' | 'doctor' | 'place', label: string, props: React.InputHTMLAttributes<HTMLInputElement> = {}) => (
    <label className="flex min-w-0 flex-col gap-1.5 text-sm font-semibold">{label}
      <input value={f[key]} onChange={(e) => setF({ ...f, [key]: e.target.value })} className={`${field} font-normal`} {...props} />
    </label>
  );
  return (
    <Dialog title={es ? 'Tu cita' : 'Your appointment'} onClose={onClose}
      footer={
        <div className="flex flex-wrap gap-2">
          <button type="submit" form="appointment-form" disabled={status === 'saving'} className={primaryBtn}>{es ? 'Guardar cita' : 'Save appointment'}</button>
          <button type="button" onClick={onClose} className={softBtn}>{es ? 'Cancelar' : 'Cancel'}</button>
        </div>
      }>
      <form id="appointment-form" className="flex flex-col gap-4" onSubmit={async (e) => {
        e.preventDefault();
        setStatus('saving');
        const ok = await visit.saveAppointment({ ...f, time: f.time || null, summary: initial.summary }, initial.id);
        if (!ok) { setStatus('error'); return; }
        notify(es ? 'Cita guardada' : 'Appointment saved');
        onClose();
      }}>
        <div className="grid gap-4 sm:grid-cols-2">
          {input('date', es ? 'Fecha' : 'Date', { type: 'date', required: true, min: today })}
          {input('time', es ? 'Hora' : 'Time', { type: 'time' })}
          {input('specialty', es ? 'Especialidad' : 'Specialty', { maxLength: 100 })}
          {input('doctor', es ? 'Médica o médico' : 'Doctor', { maxLength: 150 })}
        </div>
        {input('place', es ? 'Lugar' : 'Place', { maxLength: 200 })}
        <label className="flex flex-col gap-1.5 text-sm font-semibold">{es ? 'Notas para la cita' : 'Notes for the visit'}
          <textarea rows={2} maxLength={2000} value={f.notes} onChange={(e) => setF({ ...f, notes: e.target.value })} className={`${field} font-normal`} />
        </label>
        {status === 'error' && <p role="alert" className="text-sm text-destructive">{es ? 'No se pudo guardar. Revisa los datos.' : 'Could not save. Check the data.'}</p>}
      </form>
    </Dialog>
  );
}
