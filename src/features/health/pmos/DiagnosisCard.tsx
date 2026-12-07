'use client';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { InfoTooltip } from '@/components/ui/InfoTooltip';
import { Icon } from '@/components/ui/Icon';
import { supabase } from '@/lib/supabase';
import {
  exclusionChecks, logEvidence, phenotype, PHENOTYPE_INFO,
  type DiagnosisCriteria, type EvidenceKey, type ExclusionKey,
} from '@/lib/pmos/diagnosis';
import { FG_THRESHOLD } from '@/lib/pmos/wellbeing';
import { cycleHealthFlags } from '@/lib/cycle/cycleAnalysis';
import type { PMOSOverviewData } from '@/hooks/usePMOSOverview';
import type { LabMarker } from '@/lib/pmos/metrics';
import { parseLocalDate, toLocalISO } from '@/lib/medications/schedule';
import { Panel, fmtShort, primaryBtn, type Lang, type PanelDisclosure } from './ui';

type Kind = 'ultrasound' | 'procedure' | 'other';
interface HealthEvent { id: string; date: string; kind: Kind; summary: string }
interface Diagnosis extends DiagnosisCriteria { diagnosed_on: string | null; notes: string | null }
const EMPTY: Diagnosis = { diagnosed_on: null, irregular_cycles: false, clinical_hyperandrogenism: false, biochemical_hyperandrogenism: false, polycystic_ovaries: false, notes: null };

const CRITERIA: { key: keyof DiagnosisCriteria; es: string; en: string; descEs: string; descEn: string; shortEs: string; shortEn: string }[] = [
  { key: 'irregular_cycles', es: 'Ciclos irregulares o sin ovulación', en: 'Irregular cycles or no ovulation',
    descEs: 'Ciclos de más de 35 días o menos de 8 al año', descEn: 'Cycles over 35 days or fewer than 8 a year',
    shortEs: 'ciclos irregulares', shortEn: 'irregular cycles' },
  { key: 'clinical_hyperandrogenism', es: 'Signos de exceso de andrógenos', en: 'Signs of androgen excess',
    descEs: 'Vello en zonas típicas masculinas, acné', descEn: 'Hair in typically male areas, acne',
    shortEs: 'signos de exceso de andrógenos', shortEn: 'signs of androgen excess' },
  { key: 'biochemical_hyperandrogenism', es: 'Andrógenos altos en análisis', en: 'High androgens on labs',
    descEs: 'Testosterona o índice de andrógenos libres elevados', descEn: 'High testosterone or free androgen index',
    shortEs: 'andrógenos altos', shortEn: 'high androgens' },
  { key: 'polycystic_ovaries', es: 'Ovarios poliquísticos en ecografía', en: 'Polycystic ovaries on ultrasound',
    descEs: 'O AMH alta, en adultas', descEn: 'Or high AMH, in adults',
    shortEs: 'AMH alta', shortEn: 'high AMH' },
];
const EVIDENCE: Record<EvidenceKey, { es: string; en: string }> = {
  cycle_pattern: { es: 'largos, cortos o poco frecuentes', en: 'long, short or infrequent' },
  testosterone: { es: 'tu testosterona total más reciente está alta', en: 'your latest total testosterone is high' },
  fai: { es: 'tu índice de andrógenos libres calculado es alto', en: 'your calculated free androgen index is high' },
  ferriman_gallwey: { es: `tu puntaje de Ferriman-Gallwey es ${FG_THRESHOLD} o más`, en: `your Ferriman-Gallwey score is ${FG_THRESHOLD} or more` },
  amh: { es: 'tu AMH más reciente está alta (solo cuenta en adultas, 8 años o más después de tu primera regla)', en: 'your latest AMH is high (only counts in adults, 8 or more years after your first period)' },
};
const EXCLUSION: Record<ExclusionKey, { es: string; en: string }> = {
  tsh: { es: 'TSH (tiroides)', en: 'TSH (thyroid)' },
  prolactin: { es: 'Prolactina', en: 'Prolactin' },
  ohp17: { es: '17-OH progesterona', en: '17-OH progesterone' },
};
const KINDS: Record<Kind, { es: string; en: string }> = {
  ultrasound: { es: 'Ecografía', en: 'Ultrasound' }, procedure: { es: 'Procedimiento', en: 'Procedure' }, other: { es: 'Otro', en: 'Other' },
};
const T = {
  es: {
    title: 'Mi diagnóstico', sub: 'Toca lo que te dijo tu médica. La app solo nombra el fenotipo con lo que marques: no diagnostica.',
    pheno: (p: string) => `Fenotipo ${p}`, noPheno: 'Marca al menos dos criterios', noPhenoSub: 'Con dos criterios o más verás el fenotipo que corresponde.',
    logShows: (c: string) => `Tu registro muestra ${c}:`, confirm: 'Si tu médica lo confirmó, márcalo.', mark: 'Marcar',
    exclusions: 'Otras causas descartadas', exclusionsNote: 'Para el diagnóstico también se revisan otras causas con síntomas parecidos: tiroides, prolactina e hiperplasia suprarrenal.',
    exMissing: 'Sin registrar · Añadir', exOk: 'En rango', exAbnormal: 'Fuera de rango',
    events: 'Ecografías y eventos', add: 'Añadir', none: 'Aún no hay eventos.', evPh: 'Por ejemplo: “ovarios con 14 folículos”', save: 'Guardar', cancel: 'Cancelar',
    diagnosedOn: 'Fecha del diagnóstico:', addDate: 'Añadir fecha', addNote: 'Añadir nota', notePh: 'Nota sobre tu diagnóstico', del: 'Eliminar',
    error: 'No se pudo guardar. Revisa tu conexión.', date: 'Fecha', type: 'Tipo',
    saving: 'Guardando…', saved: 'Guardado', autosave: 'Se guarda solo',
  },
  en: {
    title: 'My diagnosis', sub: 'Tap what your doctor told you. The app only names the phenotype from what you tick: it does not diagnose.',
    pheno: (p: string) => `Phenotype ${p}`, noPheno: 'Tick at least two criteria', noPhenoSub: 'With two or more criteria you will see the matching phenotype.',
    logShows: (c: string) => `Your log shows ${c}:`, confirm: 'If your doctor confirmed it, tick it.', mark: 'Tick',
    exclusions: 'Other causes ruled out', exclusionsNote: 'Diagnosis also checks other causes with similar symptoms: thyroid, prolactin and adrenal hyperplasia.',
    exMissing: 'Not logged · Add', exOk: 'In range', exAbnormal: 'Out of range',
    events: 'Ultrasounds and events', add: 'Add', none: 'No events yet.', evPh: 'For example: “ovaries with 14 follicles”', save: 'Save', cancel: 'Cancel',
    diagnosedOn: 'Diagnosis date:', addDate: 'Add date', addNote: 'Add note', notePh: 'Note about your diagnosis', del: 'Delete',
    error: 'Could not save. Check your connection.', date: 'Date', type: 'Type',
    saving: 'Saving…', saved: 'Saved', autosave: 'Saves automatically',
  },
};
const inputCls = 'bg-card text-foreground min-h-10 rounded-xl px-3 py-2 text-sm border border-border min-w-0 focus:outline-none focus:ring-2 focus:ring-primary/40';

/** Diagnosis criteria, ruled-out causes and ultrasounds. Hidden when the tables do not exist yet. */
export const DiagnosisCard: React.FC<{ lang: Lang; data?: PMOSOverviewData | null; onOpenLabs?: (marker: LabMarker) => void; disclosure?: PanelDisclosure }> = ({ lang, data, onOpenLabs, disclosure }) => {
  const t = T[lang];
  const evidence = useMemo(() => data ? logEvidence({
    cycleFlags: data.gapsExpected ? [] : cycleHealthFlags(data.periodRuns, parseLocalDate(data.today), data.signs, data.pregnancies),
    labs: data.labs, hirsutism: data.hirsutism,
  }) : {}, [data]);
  const exclusions = useMemo(() => data ? exclusionChecks(data.labs) : [], [data]);
  const [available, setAvailable] = useState(false);
  const [dx, setDx] = useState<Diagnosis>(EMPTY);
  const [events, setEvents] = useState<HealthEvent[]>([]);
  const [error, setError] = useState(false);
  const [saveState, setSaveState] = useState<'idle' | 'saving' | 'saved'>('idle');
  const [evOpen, setEvOpen] = useState(false);
  const [ev, setEv] = useState<{ date: string; kind: Kind; summary: string }>({ date: toLocalISO(new Date()), kind: 'ultrasound', summary: '' });
  const [editing, setEditing] = useState<'date' | 'note' | null>(null);
  const [noteDraft, setNoteDraft] = useState('');

  const load = useCallback(async () => {
    const { data: { session } } = await supabase.auth.getSession();
    if (!session?.user) return;
    const uid = session.user.id;
    const [d, e] = await Promise.all([
      supabase.from('pmos_diagnosis').select('*').eq('user_id', uid).maybeSingle(),
      supabase.from('health_events').select('*').eq('user_id', uid).order('date', { ascending: false }),
    ]);
    if (d.error || e.error) return;
    setAvailable(true);
    if (d.data) setDx({ ...EMPTY, ...(d.data as Diagnosis), diagnosed_on: (d.data as Diagnosis).diagnosed_on?.slice(0, 10) ?? null });
    setEvents(((e.data as HealthEvent[]) ?? []).map((x) => ({ ...x, date: x.date.slice(0, 10) })));
  }, []);
  useEffect(() => { load(); }, [load]);
  if (!available) return null;

  const p = phenotype(dx);

  /** Every change is saved right away; there is no separate save button. */
  const persist = async (next: Diagnosis) => {
    setDx(next);
    setSaveState('saving');
    const { data: { session } } = await supabase.auth.getSession();
    if (!session?.user) { setSaveState('idle'); return; }
    const { error: err } = await supabase.from('pmos_diagnosis').upsert({
      user_id: session.user.id, diagnosed_on: next.diagnosed_on || null, irregular_cycles: next.irregular_cycles,
      clinical_hyperandrogenism: next.clinical_hyperandrogenism, biochemical_hyperandrogenism: next.biochemical_hyperandrogenism,
      polycystic_ovaries: next.polycystic_ovaries, notes: next.notes?.trim().slice(0, 2000) || null, updated_at: new Date().toISOString(),
    });
    setError(!!err);
    setSaveState(err ? 'idle' : 'saved');
  };
  const addEvent = async () => {
    const summary = ev.summary.trim();
    if (!summary || !ev.date) return;
    const { data: { session } } = await supabase.auth.getSession();
    if (!session?.user) return;
    const { error: err } = await supabase.from('health_events').insert({ user_id: session.user.id, date: ev.date, kind: ev.kind, summary: summary.slice(0, 500) });
    if (err) { setError(true); return; }
    setEv({ ...ev, summary: '' }); setEvOpen(false); await load();
  };
  const removeEvent = async (id: string) => {
    setEvents((prev) => prev.filter((x) => x.id !== id));
    await supabase.from('health_events').delete().eq('id', id);
  };

  const suggestions = CRITERIA.filter((c) => !dx[c.key] && evidence[c.key]?.length);

  const summaryBadge = p ? t.pheno(p) : (lang === 'es' ? 'Sin completar' : 'Incomplete');

  return (
    <Panel icon="verified" title={t.title} subtitle={t.sub}
      disclosure={disclosure ? { ...disclosure, summary: disclosure.summary ?? summaryBadge } : undefined}
      action={
        <span role="status" aria-live="polite" className={`inline-flex items-center gap-1 text-sm ${saveState === 'saved' ? 'text-verde-ink' : 'text-muted-foreground'}`}>
          {saveState === 'saving' && t.saving}
          {saveState === 'saved' && <><Icon name="check_circle" size={16} /> {t.saved}</>}
          {saveState === 'idle' && <span className="max-sm:hidden">{t.autosave}</span>}
        </span>
      }>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        {CRITERIA.map((c) => (
          <label key={c.key} className="flex items-start gap-3 rounded-2xl bg-secondary p-4 cursor-pointer transition-colors hover:bg-rosa-soft/60 has-[:checked]:bg-rosa-soft has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-primary">
            <input type="checkbox" className="peer sr-only" checked={dx[c.key]} onChange={(e) => persist({ ...dx, [c.key]: e.target.checked })} />
            <span className="mt-0.5 size-6 shrink-0 rounded-lg border-2 border-border-empty bg-card flex items-center justify-center text-primary-foreground peer-checked:bg-primary peer-checked:border-primary" aria-hidden="true">
              {dx[c.key] && <Icon name="check" size={14} weight="bold" />}
            </span>
            <span className="flex flex-col gap-0.5 min-w-0">
              <span className="text-base font-semibold text-foreground">{c[lang]}</span>
              <span className="text-sm text-muted-foreground">{lang === 'es' ? c.descEs : c.descEn}</span>
            </span>
          </label>
        ))}
      </div>

      <div className="flex items-start gap-3 rounded-2xl bg-secondary p-4">
        <Icon name={p ? 'verified' : 'more_horiz'} size={22} className={`mt-0.5 shrink-0 ${p ? 'text-vino' : 'text-muted-foreground'}`} />
        <div className="flex flex-col gap-0.5">
          <p className="text-base font-semibold text-foreground">{p ? t.pheno(p) : t.noPheno}</p>
          <p className="text-sm text-muted-foreground">{p ? PHENOTYPE_INFO[p][lang] : t.noPhenoSub}</p>
        </div>
      </div>

      {suggestions.map((c) => (
        <div key={c.key} className="flex flex-col sm:flex-row sm:items-center gap-3 rounded-2xl border border-dashed border-primary/40 p-4">
          <Icon name="auto_awesome" size={20} className="shrink-0 text-primary" />
          <p className="flex-1 text-sm text-foreground text-pretty">
            <strong className="font-semibold">{t.logShows(lang === 'es' ? c.shortEs : c.shortEn)}</strong>{' '}
            {evidence[c.key]!.map((e) => EVIDENCE[e][lang]).join('; ')}. {t.confirm}
          </p>
          <button type="button" onClick={() => persist({ ...dx, [c.key]: true })}
            className="self-start sm:self-center shrink-0 inline-flex items-center min-h-11 px-5 rounded-full bg-rosa-soft text-vino text-sm font-semibold hover:bg-primary hover:text-primary-foreground transition-colors">
            {t.mark}
          </button>
        </div>
      ))}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        <div className="rounded-2xl bg-secondary p-4 flex flex-col gap-3">
          <p className="text-base font-semibold text-foreground flex items-center gap-1">{t.exclusions}<InfoTooltip label={t.exclusions}>{t.exclusionsNote}</InfoTooltip></p>
          <ul className="flex flex-col gap-2">
            {exclusions.map((x) => (
              <li key={x.key} className="flex items-center justify-between gap-3 rounded-xl bg-card px-3 py-2.5 text-sm">
                <span className="text-foreground">{EXCLUSION[x.key][lang]}</span>
                {x.status === 'missing' ? (
                  <button type="button" onClick={() => onOpenLabs?.(x.key)}
                    className="shrink-0 inline-flex items-center min-h-9 px-3 rounded-full bg-secondary text-muted-foreground text-sm font-semibold hover:text-vino">
                    {t.exMissing}
                  </button>
                ) : (
                  <span className={`shrink-0 text-sm font-semibold rounded-full px-3 py-1.5 ${x.status === 'abnormal' ? 'bg-durazno-soft text-durazno-ink' : 'bg-verde-soft text-verde-ink'}`}>
                    {x.status === 'abnormal' ? t.exAbnormal : t.exOk}
                  </span>
                )}
              </li>
            ))}
          </ul>
        </div>

        <div className="rounded-2xl bg-secondary p-4 flex flex-col gap-3">
          <div className="flex items-center justify-between gap-2">
            <p className="text-base font-semibold text-foreground">{t.events}</p>
            {!evOpen && (
              <button type="button" onClick={() => setEvOpen(true)} className="inline-flex items-center gap-1.5 min-h-10 px-4 rounded-full bg-card text-foreground text-sm font-semibold hover:text-vino">
                <Icon name="add" size={16} /> {t.add}
              </button>
            )}
          </div>
          {evOpen && (
            <form className="flex flex-col gap-2" onSubmit={(e) => { e.preventDefault(); addEvent(); }}>
              <div className="grid grid-cols-2 gap-2">
                <input type="date" value={ev.date} max={toLocalISO(new Date())} onChange={(e) => setEv({ ...ev, date: e.target.value })} aria-label={t.date} className={inputCls} />
                <select value={ev.kind} onChange={(e) => setEv({ ...ev, kind: e.target.value as Kind })} aria-label={t.type} className={inputCls}>
                  {(Object.keys(KINDS) as Kind[]).map((k) => <option key={k} value={k}>{KINDS[k][lang]}</option>)}
                </select>
              </div>
              <input value={ev.summary} maxLength={500} onChange={(e) => setEv({ ...ev, summary: e.target.value })} placeholder={t.evPh} aria-label={t.evPh} className={inputCls} />
              <div className="flex gap-2">
                <button type="submit" className={`${primaryBtn} !min-h-10`}>{t.save}</button>
                <button type="button" onClick={() => setEvOpen(false)} className="min-h-10 px-4 rounded-full text-sm font-semibold text-muted-foreground hover:text-foreground">{t.cancel}</button>
              </div>
            </form>
          )}
          {events.length === 0 ? (!evOpen && <p className="text-sm text-muted-foreground">{t.none}</p>) : (
            <ul className="flex flex-col gap-2">
              {events.map((x) => (
                <li key={x.id} className="flex items-start justify-between gap-2 rounded-xl bg-card px-3 py-2 text-sm">
                  <span className="min-w-0"><span className="font-semibold text-foreground">{fmtShort(x.date, lang)} · {KINDS[x.kind][lang]}</span><span className="block text-muted-foreground">{x.summary}</span></span>
                  <button type="button" onClick={() => removeEvent(x.id)} aria-label={`${t.del}: ${x.summary}`} className="size-9 -mr-1 inline-flex items-center justify-center rounded-full text-muted-foreground hover:text-destructive hover:bg-secondary shrink-0"><Icon name="close" size={16} /></button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
        <Icon name="calendar_month" size={18} />
        <span>{t.diagnosedOn}</span>
        {editing === 'date' ? (
          <input type="date" autoFocus value={dx.diagnosed_on ?? ''} max={toLocalISO(new Date())} aria-label={t.diagnosedOn}
            onChange={(e) => persist({ ...dx, diagnosed_on: e.target.value || null })} onBlur={() => setEditing(null)} className={inputCls} />
        ) : (
          <button type="button" onClick={() => setEditing('date')} className="inline-flex items-center min-h-10 px-4 rounded-full bg-secondary text-foreground font-semibold hover:text-vino">
            {dx.diagnosed_on ? fmtShort(dx.diagnosed_on, lang) : t.addDate}
          </button>
        )}
        {editing === 'note' ? (
          <form className="flex flex-1 min-w-60 gap-2" onSubmit={(e) => { e.preventDefault(); persist({ ...dx, notes: noteDraft }); setEditing(null); }}>
            <input autoFocus value={noteDraft} maxLength={2000} onChange={(e) => setNoteDraft(e.target.value)} placeholder={t.notePh} aria-label={t.notePh} className={`${inputCls} flex-1`} />
            <button type="submit" className={`${primaryBtn} !min-h-10`}>{t.save}</button>
          </form>
        ) : (
          <button type="button" onClick={() => { setNoteDraft(dx.notes ?? ''); setEditing('note'); }}
            className="inline-flex items-center min-h-10 px-4 rounded-full bg-secondary text-foreground font-semibold hover:text-vino max-w-full">
            <span className="truncate">{dx.notes?.trim() ? dx.notes : t.addNote}</span>
          </button>
        )}
      </div>
      {error && <p role="alert" className="text-sm text-destructive">{t.error}</p>}
    </Panel>
  );
};
export default DiagnosisCard;
