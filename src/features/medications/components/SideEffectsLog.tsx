'use client';
import { TREATMENTS_CHANGED_EVENT } from '@/lib/pmos/treatmentComparison';
import React, { useCallback, useEffect, useState } from 'react';
import { Icon } from '@/components/ui/Icon';
import { supabase } from '@/lib/supabase';
import type { Medication } from '@/hooks/useMedications';
import {
  CYCLE_PHASE_LABELS, effectLabel, effectOptions, locateSideEffectCycle, SEVERITY_LABELS,
} from '@/lib/pmos/sideEffects';
import { usesHormonalContraception } from '@/features/setup/onboarding';
import { useOnboardingAnswers } from '@/hooks/useOnboardingAnswers';
import { field, linkBtn, primaryBtn, softBtn } from '@/components/ui/classes';
import { parseLocalDate, toLocalISO } from '@/lib/medications/schedule';
type Lang = 'es' | 'en';
interface DoseChange { id: string; medication_id: string; date: string; dose: string; weeks: number }
interface Row { id: string; medication_id: string; date: string; effect: string; severity: number }
const chipCls = (on: boolean) => `min-h-11 cursor-pointer rounded-full border-[1.5px] px-3.5 text-sm transition-colors ${on ? 'border-rosa bg-rosa-soft font-semibold text-vino' : 'border-transparent bg-secondary font-medium text-foreground hover:bg-segmented'}`;
const fieldLabel = 'flex min-w-0 flex-col gap-1.5 text-sm font-medium text-foreground';
const T = {
  es: { log: 'Registrar molestia', save: 'Guardar', cancel: 'Cancelar', severity: 'Intensidad', history: 'Últimos registros', del: 'Eliminar',
    note: 'Es para llevar a tu consulta. No cambies la dosis por tu cuenta.', error: 'No se pudo guardar.',
    change: 'Registrar cambio de dosis', newDose: 'Nueva dosis', since: 'Desde', watch: 'Semanas a observar', changes: 'Cambios de dosis', changeNote: 'Anota la dosis que te indicó tu médico y cuántas semanas quieres vigilar los efectos.' },
  en: { log: 'Log a side effect', save: 'Save', cancel: 'Cancel', severity: 'Severity', history: 'Recent entries', del: 'Delete',
    note: 'This is to bring to your appointment. Do not change the dose on your own.', error: 'Could not save.',
    change: 'Log a dose change', newDose: 'New dose', since: 'From', watch: 'Weeks to watch', changes: 'Dose changes', changeNote: 'Enter the dose your doctor prescribed and for how many weeks you want to watch for side effects.' },
};
/** Side-effect log per active medication. Hidden when the table does not exist yet. */
export const SideEffectsLog: React.FC<{ lang: Lang; medications: Medication[] }> = ({ lang, medications }) => {
  const t = T[lang];
  const [rows, setRows] = useState<Row[]>([]);
  const [available, setAvailable] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [savingChange, setSavingChange] = useState(false);
  const [open, setOpen] = useState<string | null>(null);
  const [effect, setEffect] = useState('');
  const [severity, setSeverity] = useState(1);
  const [error, setError] = useState(false);
  const [changes, setChanges] = useState<DoseChange[]>([]);
  const [changeFor, setChangeFor] = useState<string | null>(null);
  const [cf, setCf] = useState({ dose: '', date: toLocalISO(new Date()), weeks: '8' });
  const [periodRuns, setPeriodRuns] = useState<{ start_date: string; end_date: string | null }[]>([]);
  const [cycleLength, setCycleLength] = useState<number | null>(null);
  const answers = useOnboardingAnswers();
  const hormonal = usesHormonalContraception(answers);
  const load = useCallback(async () => {
    const { data: { session } } = await supabase.auth.getSession();
    if (!session?.user) return;
    const [effects, doses, periods, cfg] = await Promise.all([
      supabase.from('medication_side_effects').select('*').eq('user_id', session.user.id).order('date', { ascending: false }).limit(100),
      supabase.from('medication_dose_changes').select('*').eq('user_id', session.user.id).order('date', { ascending: false }),
      supabase.from('periods').select('start_date,end_date').eq('user_id', session.user.id).order('start_date', { ascending: false }).limit(24),
      supabase.from('cycle_config').select('cycle_length').eq('user_id', session.user.id).limit(1),
    ]);
    setAvailable(!effects.error && !doses.error);
    if (!effects.error) setRows(((effects.data as Row[]) ?? []).map((r) => ({ ...r, date: r.date.slice(0, 10) })));
    if (!doses.error) setChanges(((doses.data as DoseChange[]) ?? []).map((c) => ({ ...c, date: c.date.slice(0, 10) })));
    if (!periods.error) {
      setPeriodRuns(((periods.data as { start_date: string; end_date: string | null }[]) ?? []).map((p) => ({
        start_date: p.start_date.slice(0, 10),
        end_date: p.end_date ? p.end_date.slice(0, 10) : null,
      })));
    }
    if (!cfg.error) setCycleLength((cfg.data?.[0] as { cycle_length?: number | null } | undefined)?.cycle_length ?? null);
    setLoaded(true);
  }, []);
  useEffect(() => { load(); }, [load]);
  const active = medications.filter((m) => m.active !== false);
  if (active.length === 0) return null;
  if (!loaded) return <p role="status" className="text-sm text-muted-foreground">{lang === 'es' ? 'Cargando cambios…' : 'Loading changes…'}</p>;
  if (!available) return <p role="status" className="text-sm text-muted-foreground">{lang === 'es' ? 'No pudimos cargar los cambios. Revisa tu conexión.' : 'Could not load changes. Check your connection.'}</p>;
  const save = async (med: Medication) => {
    const { data: { session } } = await supabase.auth.getSession();
    if (!session?.user || !effect) return;
    const { error: err } = await supabase.from('medication_side_effects').insert({
      user_id: session.user.id, medication_id: med.id, date: toLocalISO(new Date()), effect, severity,
    });
    setError(!!err);
    if (!err) { setOpen(null); setEffect(''); setSeverity(1); await load(); }
  };
  const saveChange = async (med: Medication) => {
    if (savingChange) return;
    setSavingChange(true);
    try {
      const { data: { session } } = await supabase.auth.getSession();
      const weeks = Math.round(Number(cf.weeks));
      if (!session?.user || !cf.dose.trim() || !cf.date || !(weeks >= 1 && weeks <= 26)) { setError(true); return; }
      const { error: err } = await supabase.from('medication_dose_changes').insert({
        user_id: session.user.id, medication_id: med.id, date: cf.date, dose: cf.dose.trim().slice(0, 100), weeks,
      });
      setError(!!err);
      if (err) return;
      window.dispatchEvent(new Event(TREATMENTS_CHANGED_EVENT));
      setChangeFor(null);
      setCf({ dose: '', date: toLocalISO(new Date()), weeks: '8' });
      await load();
    } catch {
      setError(true);
    } finally {
      setSavingChange(false);
    }
  };
  const removeChange = async (id: string) => {
    setChanges((prev) => prev.filter((c) => c.id !== id));
    await supabase.from('medication_dose_changes').delete().eq('id', id);
    window.dispatchEvent(new Event(TREATMENTS_CHANGED_EVENT));
  };
  const remove = async (id: string) => {
    setRows((prev) => prev.filter((r) => r.id !== id));
    await supabase.from('medication_side_effects').delete().eq('id', id);
  };
  return (
    <div className="flex flex-col gap-7">
      {active.map((med) => {
        const own = rows.filter((r) => r.medication_id === med.id).slice(0, 5);
        const doses = changes.filter((c) => c.medication_id === med.id).slice(0, 4);
        const periodStarts = periodRuns.map((p) => p.start_date);
        const todayIso = toLocalISO(new Date());
        const locale = lang === 'es' ? 'es-MX' : 'en-US';
        return (
          <section key={med.id} aria-label={med.name} className="flex flex-col gap-3">
            <h3 className="text-base font-semibold text-foreground">{med.name} {med.dose && <span className="text-sm font-normal text-muted-foreground">{med.dose}</span>}</h3>
            {open !== med.id && changeFor !== med.id && (
              <div className="flex flex-wrap gap-2">
                <button type="button" onClick={() => { setOpen(med.id); setChangeFor(null); setEffect(''); setError(false); }} className={softBtn}>{t.log}</button>
                <button type="button" onClick={() => { setChangeFor(med.id); setOpen(null); setError(false); }} className={softBtn}>{t.change}</button>
              </div>
            )}
            {changeFor === med.id && (
              <form className="flex flex-col gap-3" onSubmit={(e) => { e.preventDefault(); saveChange(med); }}>
                <p className="text-sm text-muted-foreground">{t.changeNote}</p>
                <div className="grid grid-cols-2 gap-3">
                  <label className={`${fieldLabel} col-span-2`}>{t.newDose}
                    <input required maxLength={100} value={cf.dose} onChange={(e) => setCf({ ...cf, dose: e.target.value })} className={field} /></label>
                  <label className={fieldLabel}>{t.since}
                    <input required type="date" value={cf.date} onChange={(e) => setCf({ ...cf, date: e.target.value })} className={field} /></label>
                  <label className={fieldLabel}>{t.watch}
                    <input required type="number" min={1} max={26} value={cf.weeks} onChange={(e) => setCf({ ...cf, weeks: e.target.value })} className={field} /></label>
                </div>
                {error && <p role="alert" className="text-sm font-medium text-destructive">{t.error}</p>}
                <div className="flex gap-2">
                  <button type="submit" disabled={savingChange} className={primaryBtn}>{t.save}</button>
                  <button type="button" onClick={() => setChangeFor(null)} className={softBtn}>{t.cancel}</button>
                </div>
              </form>
            )}
            {open === med.id && (
              <div className="flex flex-col gap-3">
                <div className="flex flex-wrap gap-1.5">
                  {effectOptions(med.name).map((k) => (
                    <button key={k} type="button" onClick={() => setEffect(k)} aria-pressed={effect === k} className={chipCls(effect === k)}>{effectLabel(k, lang)}</button>
                  ))}
                </div>
                <div role="group" aria-label={t.severity} className="flex flex-wrap items-center gap-1.5">
                  <span className="mr-1 text-sm font-semibold text-foreground">{t.severity}</span>
                  {([1, 2, 3] as const).map((s) => (
                    <button key={s} type="button" onClick={() => setSeverity(s)} aria-pressed={severity === s} className={chipCls(severity === s)}>{SEVERITY_LABELS[s][lang]}</button>
                  ))}
                </div>
                {error && <p role="alert" className="text-sm font-medium text-destructive">{t.error}</p>}
                <div className="flex gap-2">
                  <button type="button" disabled={!effect} onClick={() => save(med)} className={primaryBtn}>{t.save}</button>
                  <button type="button" onClick={() => setOpen(null)} className={softBtn}>{t.cancel}</button>
                </div>
              </div>
            )}
            {doses.length > 0 && (
              <Entries title={t.changes} del={t.del} onRemove={removeChange} items={doses.map((c) => ({
                id: c.id, name: c.dose,
                note: `${lang === 'es' ? 'Desde el' : 'From'} ${parseLocalDate(c.date).toLocaleDateString(locale, { day: 'numeric', month: 'short', year: 'numeric' })}, ${c.weeks} ${lang === 'es' ? 'semanas a observar' : 'weeks to watch'}`,
              }))} />
            )}
            {own.length > 0 && (
              <Entries title={t.history} del={t.del} onRemove={remove} items={own.map((r) => {
                const loc = locateSideEffectCycle(r.date, { periodStarts, periodRuns, configuredCycleLength: cycleLength, hormonal, today: todayIso });
                return {
                  id: r.id, name: effectLabel(r.effect, lang),
                  note: [
                    SEVERITY_LABELS[r.severity as 1 | 2 | 3]?.[lang],
                    parseLocalDate(r.date).toLocaleDateString(locale, { day: 'numeric', month: 'short' }),
                    loc && `${lang === 'es' ? 'día' : 'cycle day'} ${loc.cycleDay}${lang === 'es' ? ' del ciclo' : ''}${loc.phase ? `, ${CYCLE_PHASE_LABELS[loc.phase][lang].toLowerCase()}` : ''}`,
                  ].filter(Boolean).join(', '),
                };
              })} />
            )}
          </section>
        );
      })}
      <p className="text-sm text-muted-foreground">{t.note}</p>
    </div>
  );
};

/** Saved entries, each one with its delete button. */
const Entries: React.FC<{ title: string; del: string; items: { id: string; name: string; note: string }[]; onRemove: (id: string) => void }> = ({ title, del, items, onRemove }) => (
  <div className="flex flex-col gap-1.5">
    <h4 className="text-sm text-muted-foreground">{title}</h4>
    <ul className="flex flex-col gap-1.5">
      {items.map((i) => (
        <li key={i.id} className="flex items-center justify-between gap-3 rounded-[20px] bg-secondary py-2 pl-4 pr-2">
          <p className="min-w-0 text-sm text-muted-foreground"><b className="block text-[15px] font-semibold text-foreground">{i.name}</b>{i.note}</p>
          <button type="button" onClick={() => onRemove(i.id)} aria-label={`${del}: ${i.name}`} className={`${linkBtn} size-11 shrink-0 justify-center !text-muted-foreground hover:!text-destructive`}><Icon name="delete" size={18} /></button>
        </li>
      ))}
    </ul>
  </div>
);

export default SideEffectsLog;
