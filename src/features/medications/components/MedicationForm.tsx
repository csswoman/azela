'use client';
import React, { useState } from 'react';
import { Icon } from '@/components/ui/Icon';
import type { Medication, MedicationInput } from '@/hooks/useMedications';
import { INSTRUCTIONS, toLocalISO } from '@/lib/medications/schedule';
import { field as inputCls, linkBtn, primaryBtn, roundBtn, softBtn } from '@/components/ui/classes';
import { REASON_PRESETS } from '@/lib/medications/treatment';

type Lang = 'es' | 'en';

/** Common PMOS treatments. Hints are general information only, never dosing advice. */
const PRESETS: { es: string; en: string; hintEs?: string; hintEn?: string }[] = [
  { es: 'Metformina', en: 'Metformin', hintEs: 'Suele indicarse con o después de una comida para reducir molestias digestivas.', hintEn: 'Usually prescribed with or after a meal to reduce stomach upset.' },
  { es: 'Mio-inositol', en: 'Myo-inositol' },
  { es: 'Anticonceptivo', en: 'Birth control', hintEs: 'Funciona mejor si lo tomas a la misma hora cada día.', hintEn: 'Works best taken at the same time every day.' },
  { es: 'Espironolactona', en: 'Spironolactone', hintEs: 'Tu médico puede pedirte análisis de potasio durante el tratamiento.', hintEn: 'Your doctor may check your potassium during treatment.' },
  { es: 'Vitamina D', en: 'Vitamin D', hintEs: 'Se absorbe mejor con una comida que contenga algo de grasa.', hintEn: 'Absorbs best with a meal that contains some fat.' },
  { es: 'Ácido fólico', en: 'Folic acid' },
  { es: 'Magnesio', en: 'Magnesium' },
  { es: 'Omega-3', en: 'Omega-3' },
];

// Monday-first display order; values follow Date.getDay() (0 = Sunday).
const WEEKDAYS: { value: number; es: string; en: string }[] = [
  { value: 1, es: 'L', en: 'M' }, { value: 2, es: 'M', en: 'T' }, { value: 3, es: 'X', en: 'W' },
  { value: 4, es: 'J', en: 'T' }, { value: 5, es: 'V', en: 'F' }, { value: 6, es: 'S', en: 'S' }, { value: 0, es: 'D', en: 'S' },
];

const T = {
  es: {
    name: 'Nombre', namePh: 'Ej.: Metformina',
    dose: 'Dosis', dosePh: 'Ej.: 500 mg, 1 cápsula', doses: 'Tomas del día', instruction: 'Indicación',
    noInstruction: 'Sin indicación', addDose: 'Agregar otra toma', removeDose: 'Quitar toma',
    days: '¿Qué días?', everyDay: 'Todos los días', specificDays: 'Días específicos', start: 'Empecé el tratamiento el',
    notes: 'Indicación de tu médico', notesPh: 'Ej.: tomar después del almuerzo con un vaso de agua; no tomar junto con lácteos.',
    reminders: 'Recordarme con una notificación', save: 'Guardar', saving: 'Guardando…', cancel: 'Cancelar',
    errName: 'Escribe el nombre del medicamento.', errTimes: 'Cada toma necesita una hora distinta.', errDays: 'Elige al menos un día.',
    doctor: 'Sigue siempre la indicación de tu médico.',
    pack: 'Paquete con descanso', packActive: 'Días con pastilla', packBreak: 'Días de descanso',
    packStart: 'Día 1 del paquete actual', packHelp: 'En los días de descanso no se programan tomas ni recordatorios. Si tu paquete trae pastillas de placebo y te las tomas, usa 28 + 0.',
    more: 'Indicación, motivo e inventario', stockTitle: 'Inventario', stock: 'Unidades que te quedan', perDose: 'Unidades por toma', alertDays: 'Avisarme a los (días)',
    stockHelp: 'Se descuenta sola cada vez que marcas una toma. Te avisamos para que pidas receta o compres a tiempo.',
    errPack: 'Revisa los días del paquete y su fecha de inicio.',
    induction: 'Es para inducir la ovulación (por ejemplo letrozol)', inductionFrom: 'Del día del ciclo', inductionTo: 'Al día del ciclo',
    inductionHelp: 'Así podrás ver en ese ciclo la medicación, la temperatura, la LH y la prueba de embarazo juntas. La pauta la marca tu médica.',
    errInduction: 'Escribe días del ciclo entre 1 y 15, con el primero antes del último.',
    reason: 'Motivo', reasonPh: 'Ej.: Indicado por mi especialista',
    nextReview: 'Próxima revisión',
  },
  en: {
    name: 'Name', namePh: 'e.g. Metformin',
    dose: 'Dose', dosePh: 'e.g. 500 mg, 1 capsule', doses: 'Daily intakes', instruction: 'Instruction',
    noInstruction: 'No instruction', addDose: 'Add another intake', removeDose: 'Remove intake',
    days: 'Which days?', everyDay: 'Every day', specificDays: 'Specific days', start: 'Treatment started on',
    notes: "Your doctor's instructions", notesPh: 'e.g. take after lunch with a glass of water; avoid taking with dairy.',
    reminders: 'Remind me with a notification', save: 'Save', saving: 'Saving…', cancel: 'Cancel',
    errName: 'Enter the medication name.', errTimes: 'Each intake needs a different time.', errDays: 'Pick at least one day.',
    doctor: "Always follow your doctor's instructions.",
    pack: 'Pill pack with break', packActive: 'Pill days', packBreak: 'Break days',
    packStart: 'Day 1 of the current pack', packHelp: 'No doses or reminders are scheduled on break days. If your pack has placebo pills you take, use 28 + 0.',
    more: 'Instructions, reason and stock', stockTitle: 'Stock', stock: 'Units left', perDose: 'Units per dose', alertDays: 'Alert me at (days)',
    stockHelp: 'It goes down automatically each time you mark a dose. We warn you in time to get a refill.',
    errPack: 'Check the pack days and start date.',
    induction: 'It is for inducing ovulation (for example letrozole)', inductionFrom: 'From cycle day', inductionTo: 'To cycle day',
    inductionHelp: 'This lets you see medication, temperature, LH and pregnancy test together for that cycle. Your doctor sets the schedule.',
    errInduction: 'Enter cycle days between 1 and 15, the first before the last.',
    reason: 'Reason', reasonPh: 'e.g. Prescribed by my specialist',
    nextReview: 'Next review',
  },
};

interface Row { time: string; instruction: string }

interface Props {
  lang: Lang;
  initial?: Medication | null;
  onSave: (input: MedicationInput) => Promise<void>;
  onCancel: () => void;
}

const labelCls = 'text-[15px] font-semibold text-foreground';
const smallLabel = 'flex min-w-0 flex-col justify-end gap-1.5 text-sm font-medium leading-tight text-foreground';
const chipCls = (on: boolean) => `min-h-11 cursor-pointer rounded-full border-[1.5px] px-3.5 text-sm transition-colors ${on ? 'border-rosa bg-rosa-soft font-semibold text-vino' : 'border-transparent bg-secondary font-medium text-foreground hover:bg-segmented'}`;
const fieldset = 'm-0 flex min-w-0 flex-col gap-2.5 border-0 p-0';

/** A yes or no setting on its own row. */
const SwitchRow: React.FC<{ on: boolean; onChange: (v: boolean) => void; children: React.ReactNode }> = ({ on, onChange, children }) => (
  <button type="button" role="switch" aria-checked={on} onClick={() => onChange(!on)} className="flex min-h-12 w-full cursor-pointer items-center justify-between gap-4 rounded-2xl text-left text-[15px] font-medium text-foreground focus-visible:outline focus-visible:outline-2 focus-visible:outline-ring">
    <span>{children}</span>
    <span aria-hidden="true" className={`flex h-[30px] w-[50px] shrink-0 items-center rounded-full transition-colors ${on ? 'bg-primary' : 'bg-muted-foreground'}`}>
      <span className={`size-6 rounded-full bg-card transition-transform ${on ? 'translate-x-[23px]' : 'translate-x-[3px]'}`} />
    </span>
  </button>
);

export const MedicationForm: React.FC<Props> = ({ lang, initial, onSave, onCancel }) => {
  const t = T[lang];
  const [name, setName] = useState(initial?.name ?? '');
  const [dose, setDose] = useState(initial?.dose ?? '');
  const [rows, setRows] = useState<Row[]>(
    initial?.times.length
      ? initial.times.map((time) => ({ time, instruction: initial.time_instructions?.[time] ?? '' }))
      : [{ time: '08:30', instruction: '' }],
  );
  const initialDays = initial?.days_of_week && initial.days_of_week.length > 0 ? initial.days_of_week : null;
  type Mode = 'daily' | 'days' | 'pack';
  const [mode, setMode] = useState<Mode>(initial?.pack_active_days ? 'pack' : initialDays ? 'days' : 'daily');
  const specific = mode === 'days';
  const [packActive, setPackActive] = useState(String(initial?.pack_active_days ?? 21));
  const [packBreak, setPackBreak] = useState(String(initial?.pack_break_days ?? 7));
  const [packStart, setPackStart] = useState(initial?.pack_start_date ?? toLocalISO(new Date()));
  const [stock, setStock] = useState(initial?.stock != null ? String(initial.stock) : '');
  const [perDose, setPerDose] = useState(String(initial?.units_per_dose ?? 1));
  const [alertDays, setAlertDays] = useState(String(initial?.refill_alert_days ?? 7));
  const [days, setDays] = useState<number[]>(initialDays ?? [1, 2, 3, 4, 5, 6, 0]);
  const [startDate, setStartDate] = useState(initial?.start_date ?? (initial ? '' : toLocalISO(new Date())));
  const [reason, setReason] = useState(initial?.reason ?? '');
  const [nextReviewDate, setNextReviewDate] = useState(initial?.next_review_date ?? '');
  const [notes, setNotes] = useState(initial?.notes ?? '');
  const [reminders, setReminders] = useState(initial?.reminders ?? true);
  const initialInduction = initial?.is_ovulation_induction && initial.induction_cycle_days?.length ? initial.induction_cycle_days : null;
  const [induction, setInduction] = useState(!!initialInduction);
  const [indFrom, setIndFrom] = useState(String(initialInduction ? Math.min(...initialInduction) : 3));
  const [indTo, setIndTo] = useState(String(initialInduction ? Math.max(...initialInduction) : 7));
  // Editing opens the optional part, so nothing already saved stays out of sight.
  const [moreOpen, setMoreOpen] = useState(!!initial);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const preset = PRESETS.find((p) => p.es.toLowerCase() === name.trim().toLowerCase() || p.en.toLowerCase() === name.trim().toLowerCase());
  const hint = preset ? (lang === 'es' ? preset.hintEs : preset.hintEn) : undefined;

  const updateRow = (i: number, patch: Partial<Row>) => setRows((rs) => rs.map((r, j) => (j === i ? { ...r, ...patch } : r)));

  const pickInstruction = (i: number, key: string) => {
    const suggested = INSTRUCTIONS.find((x) => x.key === key)?.time;
    // Picking "after lunch" also proposes a matching time; it stays editable.
    updateRow(i, suggested ? { instruction: key, time: suggested } : { instruction: key });
  };

  const submit = async () => {
    const times = rows.map((r) => r.time);
    if (!name.trim()) return setError(t.errName);
    if (times.some((x) => !x) || new Set(times).size !== times.length) return setError(t.errTimes);
    if (specific && days.length === 0) return setError(t.errDays);
    const active = Number(packActive), brk = Number(packBreak);
    if (mode === 'pack' && (!(active >= 1 && active <= 90) || !(brk >= 0 && brk <= 30) || !packStart)) return setError(t.errPack);
    const from = Math.round(Number(indFrom)), to = Math.round(Number(indTo));
    if (induction && !(from >= 1 && to <= 15 && from <= to)) return (setMoreOpen(true), setError(t.errInduction));
    const stockNum = stock.trim() === '' ? null : Number(stock.replace(',', '.'));
    const perDoseNum = Number(perDose.replace(',', '.')) > 0 ? Number(perDose.replace(',', '.')) : 1;
    setError(null);
    setSaving(true);
    try {
      await onSave({
        name: name.trim(),
        dose: dose.trim(),
        times,
        reminders,
        notes: notes.trim(),
        days_of_week: specific ? days : null,
        time_instructions: Object.fromEntries(rows.filter((r) => r.instruction).map((r) => [r.time, r.instruction])),
        start_date: startDate || null,
        pack: mode === 'pack' ? { active, break: brk, start: packStart } : null,
        stock: stockNum != null && Number.isFinite(stockNum) && stockNum >= 0 ? stockNum : null,
        units_per_dose: perDoseNum,
        refill_alert_days: Math.min(60, Math.max(0, Math.round(Number(alertDays) || 0))),
        induction: induction ? { from, to } : null,
        reason: reason.trim() || null,
        next_review_date: nextReviewDate || null,
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <form className="flex flex-col gap-6" onSubmit={(e) => { e.preventDefault(); void submit(); }} noValidate>
      <div className="flex flex-col gap-2.5">
        <label htmlFor="med-name" className={labelCls}>{t.name}</label>
        {!initial && (
          <div className="flex flex-wrap gap-1.5">
            {PRESETS.map((p) => (
              <button key={p.en} type="button" aria-pressed={name === p[lang]} onClick={() => setName(p[lang])} className={chipCls(name === p[lang])}>{p[lang]}</button>
            ))}
          </div>
        )}
        <input id="med-name" value={name} onChange={(e) => setName(e.target.value)} placeholder={t.namePh} className={inputCls} />
        {hint && <p className="text-sm text-muted-foreground">{hint} {t.doctor}</p>}
      </div>

      <div className="flex flex-col gap-2.5">
        <label htmlFor="med-dose" className={labelCls}>{t.dose}</label>
        <input id="med-dose" value={dose} onChange={(e) => setDose(e.target.value)} placeholder={t.dosePh} className={inputCls} />
      </div>

      <fieldset className={fieldset}>
        <legend className={`${labelCls} mb-2.5 p-0`}>{t.doses}</legend>
        {rows.map((r, i) => (
          <div key={i} className="grid grid-cols-[116px_minmax(0,1fr)_auto] items-center gap-2">
            <input type="time" value={r.time} aria-label={`${t.doses} ${i + 1}`} onChange={(e) => updateRow(i, { time: e.target.value })} className={`${inputCls} !px-2.5`} />
            <select value={r.instruction} aria-label={`${t.instruction} ${i + 1}`} onChange={(e) => pickInstruction(i, e.target.value)} className={`${inputCls} border-0 !px-3`}>
              <option value="">{t.noInstruction}</option>
              {INSTRUCTIONS.map((x) => <option key={x.key} value={x.key}>{x[lang]}</option>)}
            </select>
            {rows.length > 1 && (
              <button type="button" onClick={() => setRows(rows.filter((_, j) => j !== i))} aria-label={`${t.removeDose} ${i + 1}`} className={roundBtn}><Icon name="close" size={18} /></button>
            )}
          </div>
        ))}
        <button type="button" onClick={() => setRows([...rows, { time: '20:30', instruction: '' }])} className={`${linkBtn} self-start`}><Icon name="add" size={16} />{t.addDose}</button>
      </fieldset>

      <fieldset className={fieldset}>
        <legend className={`${labelCls} mb-2.5 p-0`}>{t.days}</legend>
        <div className="flex flex-wrap gap-1.5">
          {([['daily', t.everyDay], ['days', t.specificDays], ['pack', t.pack]] as const).map(([v, label]) => (
            <button key={v} type="button" onClick={() => setMode(v)} aria-pressed={mode === v} className={chipCls(mode === v)}>{label}</button>
          ))}
        </div>
        {mode === 'pack' && (
          <div className="flex flex-col gap-3">
            <div className="flex flex-wrap gap-1.5">
              {[[21, 7], [24, 4], [28, 0]].map(([a, b]) => {
                const on = Number(packActive) === a && Number(packBreak) === b;
                return <button key={`${a}-${b}`} type="button" aria-pressed={on} onClick={() => { setPackActive(String(a)); setPackBreak(String(b)); }} className={chipCls(on)}>{a} + {b}</button>;
              })}
            </div>
            <div className="grid grid-cols-2 gap-3">
              <label className={smallLabel}>{t.packActive}<input inputMode="numeric" value={packActive} onChange={(e) => setPackActive(e.target.value)} className={inputCls} /></label>
              <label className={smallLabel}>{t.packBreak}<input inputMode="numeric" value={packBreak} onChange={(e) => setPackBreak(e.target.value)} className={inputCls} /></label>
              <label className={`${smallLabel} col-span-2`}>{t.packStart}<input type="date" value={packStart} onChange={(e) => setPackStart(e.target.value)} className={inputCls} /></label>
            </div>
            <p className="text-sm text-muted-foreground">{t.packHelp}</p>
          </div>
        )}
        {specific && (
          <div className="flex justify-between gap-1 sm:justify-start sm:gap-1.5">
            {WEEKDAYS.map((d) => {
              const on = days.includes(d.value);
              return (
                <button key={d.value} type="button" aria-pressed={on} aria-label={new Date(2023, 0, 1 + d.value).toLocaleDateString(lang, { weekday: 'long' })}
                  onClick={() => setDays(on ? days.filter((x) => x !== d.value) : [...days, d.value])} className={`${chipCls(on)} w-11 !px-0`}>{d[lang]}</button>
              );
            })}
          </div>
        )}
        <label className={`${smallLabel} mt-1`}>{t.start}<input type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} className={inputCls} /></label>
      </fieldset>

      <SwitchRow on={reminders} onChange={setReminders}>{t.reminders}</SwitchRow>

      <details open={moreOpen} onToggle={(e) => setMoreOpen(e.currentTarget.open)} className="group">
        <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between gap-3 rounded-2xl text-[15px] font-semibold text-foreground focus-visible:outline focus-visible:outline-2 focus-visible:outline-ring [&::-webkit-details-marker]:hidden">
          {t.more}<Icon name="expand_more" size={20} className="transition-transform group-open:rotate-180" />
        </summary>
        <div className="flex flex-col gap-6 pt-3">
          <div className="flex flex-col gap-2.5">
            <label htmlFor="med-notes" className={labelCls}>{t.notes}</label>
            <textarea id="med-notes" value={notes} onChange={(e) => setNotes(e.target.value)} placeholder={t.notesPh} rows={3} className={`${inputCls} resize-y py-3`} />
          </div>
          <div className="flex flex-col gap-2.5">
            <label htmlFor="med-reason" className={labelCls}>{t.reason}</label>
            <div className="flex flex-wrap gap-1.5">
              {REASON_PRESETS.map((p) => {
                const on = reason === p[lang];
                return <button key={p.en} type="button" aria-pressed={on} onClick={() => setReason(on ? '' : p[lang])} className={chipCls(on)}>{p[lang]}</button>;
              })}
            </div>
            <input id="med-reason" value={reason} onChange={(e) => setReason(e.target.value)} maxLength={200} placeholder={t.reasonPh} className={inputCls} />
          </div>
          <div className="flex flex-col gap-2.5">
            <label htmlFor="med-review" className={labelCls}>{t.nextReview}</label>
            <input id="med-review" type="date" value={nextReviewDate} onChange={(e) => setNextReviewDate(e.target.value)} className={inputCls} />
          </div>
          <fieldset className={fieldset}>
            <legend className={`${labelCls} mb-2.5 p-0`}>{t.stockTitle}</legend>
            <div className="grid grid-cols-3 gap-2.5">
              <label className={smallLabel}>{t.stock}<input inputMode="decimal" value={stock} onChange={(e) => setStock(e.target.value)} placeholder="30" className={inputCls} /></label>
              <label className={smallLabel}>{t.perDose}<input inputMode="decimal" value={perDose} onChange={(e) => setPerDose(e.target.value)} className={inputCls} /></label>
              <label className={smallLabel}>{t.alertDays}<input inputMode="numeric" value={alertDays} onChange={(e) => setAlertDays(e.target.value)} className={inputCls} /></label>
            </div>
            <p className="text-sm text-muted-foreground">{t.stockHelp}</p>
          </fieldset>
          <div className="flex flex-col gap-2.5">
            <SwitchRow on={induction} onChange={setInduction}>{t.induction}</SwitchRow>
            {induction && (
              <>
                <div className="grid grid-cols-2 gap-3">
                  <label className={smallLabel}>{t.inductionFrom}<input inputMode="numeric" value={indFrom} onChange={(e) => setIndFrom(e.target.value)} className={inputCls} /></label>
                  <label className={smallLabel}>{t.inductionTo}<input inputMode="numeric" value={indTo} onChange={(e) => setIndTo(e.target.value)} className={inputCls} /></label>
                </div>
                <p className="text-sm text-muted-foreground">{t.inductionHelp}</p>
              </>
            )}
          </div>
        </div>
      </details>

      {error && <p role="alert" className="text-sm font-semibold text-destructive">{error}</p>}

      <div className="flex gap-2">
        <button type="submit" disabled={saving} className={`${primaryBtn} flex-1`}>{saving ? t.saving : t.save}</button>
        <button type="button" onClick={onCancel} className={softBtn}>{t.cancel}</button>
      </div>
    </form>
  );
};

export default MedicationForm;
