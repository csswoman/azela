'use client';
import React, { useState } from 'react';
import { Icon } from '@/components/ui/Icon';
import type { Appointment } from '@/lib/pmos/appointments';
import { bringList, daysUntil, lastPastAppointment, nextAppointment } from '@/lib/pmos/appointments';
import { screeningInputFromOverview, screeningPlan, type ScreeningKey } from '@/lib/pmos/screening';
import type { PMOSOverviewData } from '@/hooks/usePMOSOverview';
import { parseLocalDate, toLocalISO } from '@/lib/medications/schedule';
import type { useAppointments } from '@/hooks/useAppointments';
import { LinkArrow, Panel, primaryBtn, type Lang } from './ui';

type Appointments = ReturnType<typeof useAppointments>;

const SCREEN_LABEL: Record<ScreeningKey, { es: string; en: string }> = {
  glucose: { es: 'Control de glucosa de laboratorio (HbA1c, glucosa en ayunas o curva)', en: 'Lab glucose check (HbA1c, fasting glucose or tolerance test)' },
  lipids: { es: 'Perfil lipídico', en: 'Lipid profile' },
  blood_pressure: { es: 'Presión arterial', en: 'Blood pressure' },
  vitamin_b12: { es: 'Vitamina B12 (por la metformina)', en: 'Vitamin B12 (because of metformin)' },
};
const SPECIALTIES = {
  es: ['Ginecología', 'Endocrinología', 'Medicina general'],
  en: ['Gynecology', 'Endocrinology', 'General practice'],
};
const T = {
  es: {
    next: 'Próxima cita', none: 'No tienes una cita agendada. Elige el día y la especialidad.', other: 'Otra', otherDate: 'Otra fecha', otherPh: 'Especialidad',
    save: 'Guardar cita', more: 'Añadir hora, médica y lugar', edit: 'Editar', del: 'Eliminar', cancel: 'Cancelar',
    date: 'Fecha', time: 'Hora', specialty: 'Especialidad', doctor: 'Médica o médico', place: 'Lugar', notes: 'Notas para la cita',
    today: 'Hoy', tomorrow: 'Mañana', inDays: (n: number) => `En ${n} días`, day: 'Día de la cita', spec: 'Especialidad',
    bring: 'Qué llevar', bringSub: 'Controles pendientes o atrasados', bringNone: 'No tienes controles pendientes. Tus preguntas van en el informe.', openLabs: 'Registrar resultados',
    after: 'Después de la cita', afterPh: '¿Qué te dijeron? Cambios de tratamiento, análisis que pidieron…', nextDate: 'Fecha de la siguiente cita (opcional)',
    saveAfter: 'Guardar notas', error: 'No se pudo guardar. Revisa los datos.',
  },
  en: {
    next: 'Next appointment', none: 'You have no appointment scheduled. Pick the day and specialty.', other: 'Other', otherDate: 'Other date', otherPh: 'Specialty',
    save: 'Save appointment', more: 'Add time, doctor and place', edit: 'Edit', del: 'Delete', cancel: 'Cancel',
    date: 'Date', time: 'Time', specialty: 'Specialty', doctor: 'Doctor', place: 'Place', notes: 'Notes for the visit',
    today: 'Today', tomorrow: 'Tomorrow', inDays: (n: number) => `In ${n} days`, day: 'Appointment day', spec: 'Specialty',
    bring: 'What to bring', bringSub: 'Pending or overdue check-ups', bringNone: 'No pending check-ups. Your questions go in the report.', openLabs: 'Log results',
    after: 'After the visit', afterPh: 'What did they say? Treatment changes, tests they ordered…', nextDate: 'Date of the next appointment (optional)',
    saveAfter: 'Save notes', error: 'Could not save. Check the data.',
  },
};
const inputCls = 'bg-secondary text-foreground min-h-11 rounded-xl px-3 py-2 text-sm border border-border min-w-0 focus:outline-none focus:ring-2 focus:ring-primary/40';

const AppointmentForm: React.FC<{ lang: Lang; initial?: Partial<Appointment>; onSave: (f: Partial<Appointment> & { date: string }) => Promise<boolean>; onCancel: () => void }> = ({ lang, initial, onSave, onCancel }) => {
  const t = T[lang];
  const [f, setF] = useState({ date: initial?.date ?? '', time: initial?.time ?? '', specialty: initial?.specialty ?? '', doctor: initial?.doctor ?? '', place: initial?.place ?? '', notes: initial?.notes ?? '' });
  const [error, setError] = useState(false);
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setF({ ...f, [k]: e.target.value });
  return (
    <form className="flex flex-col gap-3" onSubmit={async (e) => {
      e.preventDefault();
      if (!f.date) return;
      const ok = await onSave({ ...f, time: f.time || null });
      setError(!ok);
      if (ok) onCancel();
    }}>
      <div className="grid grid-cols-2 gap-3">
        <label className="flex flex-col gap-1 text-sm font-medium text-muted-foreground">{t.date}<input type="date" required value={f.date} onChange={set('date')} className={inputCls} /></label>
        <label className="flex flex-col gap-1 text-sm font-medium text-muted-foreground">{t.time}<input type="time" value={f.time} onChange={set('time')} className={inputCls} /></label>
        <label className="flex flex-col gap-1 text-sm font-medium text-muted-foreground">{t.specialty}<input value={f.specialty} maxLength={100} onChange={set('specialty')} className={inputCls} /></label>
        <label className="flex flex-col gap-1 text-sm font-medium text-muted-foreground">{t.doctor}<input value={f.doctor} maxLength={150} onChange={set('doctor')} className={inputCls} /></label>
      </div>
      <label className="flex flex-col gap-1 text-sm font-medium text-muted-foreground">{t.place}<input value={f.place} maxLength={200} onChange={set('place')} className={inputCls} /></label>
      <label className="flex flex-col gap-1 text-sm font-medium text-muted-foreground">{t.notes}<textarea value={f.notes} maxLength={2000} rows={2} onChange={set('notes')} className={inputCls} /></label>
      {error && <p role="alert" className="text-sm text-destructive">{t.error}</p>}
      <div className="flex gap-2">
        <button type="submit" className={primaryBtn}>{t.save}</button>
        <button type="button" onClick={onCancel} className="min-h-11 px-6 rounded-full font-semibold text-sm text-muted-foreground hover:text-foreground">{t.cancel}</button>
      </div>
    </form>
  );
};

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

/** Quick picker: day chips and specialty chips. */
const QuickSchedule: React.FC<{ lang: Lang; today: string; onSave: (f: Partial<Appointment> & { date: string }) => Promise<boolean>; onMore: (f: Partial<Appointment>) => void }> = ({ lang, today, onSave, onMore }) => {
  const t = T[lang];
  const days = nextWeekdays(today);
  const [date, setDate] = useState(days[0]);
  const [customDate, setCustomDate] = useState(false);
  const [spec, setSpec] = useState(SPECIALTIES[lang][1]);
  const [otherSpec, setOtherSpec] = useState('');
  const [error, setError] = useState(false);
  const isOther = !SPECIALTIES[lang].includes(spec);
  const specialty = isOther ? otherSpec.trim() : spec;
  const loc = lang === 'es' ? 'es-MX' : 'en-US';
  const chip = (on: boolean) => `transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary ${on ? 'bg-foreground text-background' : 'bg-secondary text-foreground hover:bg-rosa-soft'}`;
  return (
    <div className="flex flex-col gap-4">
      <p className="text-sm text-muted-foreground">{t.none}</p>
      <div role="group" aria-label={t.day} className="grid grid-cols-3 sm:grid-cols-6 gap-2">
        {days.map((d) => {
          const dt = parseLocalDate(d);
          const on = !customDate && date === d;
          return (
            <button key={d} type="button" aria-pressed={on} onClick={() => { setDate(d); setCustomDate(false); }}
              className={`flex flex-col items-center justify-center gap-0.5 min-h-20 rounded-2xl ${chip(on)}`}>
              <span className={`text-sm ${on ? 'text-background/80' : 'text-muted-foreground'}`}>{dt.toLocaleDateString(loc, { weekday: 'short' }).replace('.', '')}</span>
              <span className="text-2xl font-semibold tabular-nums">{dt.getDate()}</span>
            </button>
          );
        })}
        <button type="button" aria-pressed={customDate} onClick={() => setCustomDate(true)}
          className={`flex flex-col items-center justify-center gap-0.5 min-h-20 rounded-2xl px-2 text-sm font-semibold ${chip(customDate)}`}>
          <Icon name="calendar_month" size={20} /> {t.otherDate}
        </button>
      </div>
      {customDate && (
        <input type="date" min={today} value={date} onChange={(e) => setDate(e.target.value)} aria-label={t.date} className={`${inputCls} max-w-56`} />
      )}
      <div role="group" aria-label={t.spec} className="flex flex-wrap gap-2">
        {[...SPECIALTIES[lang], t.other].map((s) => {
          const on = s === t.other ? isOther : spec === s;
          return (
            <button key={s} type="button" aria-pressed={on} onClick={() => setSpec(s === t.other ? otherSpec || t.other : s)}
              className={`min-h-11 px-4 rounded-full text-sm font-semibold border transition-colors ${on ? 'bg-rosa-soft border-primary/50 text-vino' : 'bg-card border-border text-foreground hover:border-primary/40'}`}>
              {s}
            </button>
          );
        })}
      </div>
      {isOther && (
        <input value={otherSpec} maxLength={100} onChange={(e) => { setOtherSpec(e.target.value); setSpec(e.target.value || t.other); }} placeholder={t.otherPh} aria-label={t.otherPh} className={`${inputCls} max-w-72`} />
      )}
      <div className="flex flex-wrap items-center gap-3">
        <button type="button" disabled={!date} onClick={async () => setError(!(await onSave({ date, specialty: specialty || null })))} className={primaryBtn}>{t.save}</button>
        <button type="button" onClick={() => onMore({ date, specialty: specialty || null })} className="min-h-11 px-2 text-sm font-semibold text-vino hover:underline">{t.more}</button>
      </div>
      {error && <p role="alert" className="text-sm text-destructive">{t.error}</p>}
    </div>
  );
};

export const NextAppointmentCard: React.FC<{ lang: Lang; today: string; appts: Appointments }> = ({ lang, today, appts }) => {
  const t = T[lang];
  const { items, save, remove } = appts;
  const [editing, setEditing] = useState<{ id?: string; initial?: Partial<Appointment> } | null>(null);
  const next = nextAppointment(items, today);
  const count = next ? daysUntil(next.date, today) : 0;
  const fmt = (iso: string) => parseLocalDate(iso).toLocaleDateString(lang === 'es' ? 'es-MX' : 'en-US', { weekday: 'long', day: 'numeric', month: 'long' });
  return (
    <Panel icon="event_upcoming" title={t.next}>
      {editing ? (
        <AppointmentForm lang={lang} initial={editing.initial} onSave={(f) => save(f, editing.id)} onCancel={() => setEditing(null)} />
      ) : next ? (
        <div className="rounded-2xl bg-secondary p-5 flex flex-col gap-1">
          <p className="text-sm font-semibold text-vino">{count === 0 ? t.today : count === 1 ? t.tomorrow : t.inDays(count)}</p>
          <p className="text-xl text-foreground font-semibold capitalize">{fmt(next.date)}{next.time ? ` · ${next.time}` : ''}</p>
          <p className="text-sm text-muted-foreground">{[next.specialty, next.doctor, next.place].filter(Boolean).join(' · ')}</p>
          {next.notes && <p className="text-sm text-foreground">{next.notes}</p>}
          <div className="flex gap-4 pt-1">
            <button type="button" onClick={() => setEditing({ id: next.id, initial: next })} className="inline-flex items-center min-h-10 text-sm font-semibold text-vino hover:underline">{t.edit}</button>
            <button type="button" onClick={() => remove(next.id)} className="inline-flex items-center min-h-10 text-sm font-semibold text-destructive hover:underline">{t.del}</button>
          </div>
        </div>
      ) : (
        <QuickSchedule lang={lang} today={today} onSave={(f) => save(f)} onMore={(f) => setEditing({ initial: f })} />
      )}
    </Panel>
  );
};

export const BringCard: React.FC<{ lang: Lang; data: PMOSOverviewData | null; questions: { question: string; done: boolean }[]; onOpenLabs?: () => void }> = ({ lang, data, questions, onOpenLabs }) => {
  const t = T[lang];
  const plan = data ? screeningPlan(screeningInputFromOverview(data), data.today) : [];
  const bring = bringList(plan, questions);
  return (
    <Panel icon="task_alt" title={t.bring} subtitle={t.bringSub}>
      {bring.screenings.length === 0 ? <p className="text-sm text-muted-foreground">{t.bringNone}</p> : (
        <ul className="flex flex-col gap-2">
          {bring.screenings.map((k) => (
            <li key={k} className="flex items-start gap-3 rounded-2xl bg-secondary px-4 py-3 text-base text-foreground">
              <Icon name="more_horiz" size={20} className="mt-0.5 shrink-0 text-vino" />
              {SCREEN_LABEL[k][lang]}
            </li>
          ))}
        </ul>
      )}
      {onOpenLabs && bring.screenings.length > 0 && (
        <button type="button" onClick={onOpenLabs} className="self-start text-sm font-semibold text-vino hover:underline"><LinkArrow>{t.openLabs}</LinkArrow></button>
      )}
    </Panel>
  );
};

export const AfterVisitCard: React.FC<{ lang: Lang; today: string; appts: Appointments }> = ({ lang, today, appts }) => {
  const t = T[lang];
  const { items, save } = appts;
  const [summary, setSummary] = useState<Record<string, string>>({});
  const [followUp, setFollowUp] = useState('');
  const next = nextAppointment(items, today);
  const last = lastPastAppointment(items, today);
  const show = last && daysUntil(last.date, today) >= -30 && !(next && next.date < today);
  if (!show || !last) return null;
  const fmt = (iso: string) => parseLocalDate(iso).toLocaleDateString(lang === 'es' ? 'es-MX' : 'en-US', { day: 'numeric', month: 'long' });
  return (
    <Panel icon="edit_note" title={`${t.after} · ${fmt(last.date)}`}>
      <textarea value={summary[last.id] ?? last.summary ?? ''} onChange={(e) => setSummary({ ...summary, [last.id]: e.target.value })}
        placeholder={t.afterPh} maxLength={2000} rows={3} aria-label={t.after} className={inputCls} />
      <label className="flex flex-col gap-1 text-sm font-medium text-muted-foreground">{t.nextDate}
        <input type="date" min={today} value={followUp} onChange={(e) => setFollowUp(e.target.value)} className={`${inputCls} max-w-56`} />
      </label>
      <button type="button" onClick={async () => {
        await save({ ...last, summary: summary[last.id] ?? last.summary }, last.id);
        if (followUp) { await save({ date: followUp, specialty: last.specialty, doctor: last.doctor, place: last.place }); setFollowUp(''); }
      }} className={`${primaryBtn} self-start`}>{t.saveAfter}</button>
    </Panel>
  );
};
