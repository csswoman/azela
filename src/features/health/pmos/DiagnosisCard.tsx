'use client';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Dialog } from '@/components/ui/Dialog';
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
import { card, field, linkBtn, primaryBtn, roundBtn, softBtn } from '@/components/ui/classes';
import { CardHead, fmtShort, type Lang } from './ui';
import { TONES, type Tone } from './visuals';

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
    title: 'Mi diagnóstico', sub: 'Toca lo que te dijo tu médica. La app solo nombra el fenotipo: no diagnostica.', more: 'Ver criterios, causas y eventos', less: 'Ocultar criterios y eventos', evidence: 'Tu registro lo muestra', whatIs: 'Qué es',
    pheno: (p: string) => `Fenotipo ${p}`, noPheno: 'Marca al menos dos criterios', noPhenoSub: 'Con dos criterios o más verás el fenotipo que corresponde.',
    logShows: (c: string) => `Tu registro muestra ${c}:`, confirm: 'Si tu médica lo confirmó, márcalo.',
    exclusions: 'Otras causas descartadas', exclusionsNote: 'Para el diagnóstico también se revisan otras causas con síntomas parecidos: tiroides, prolactina e hiperplasia suprarrenal.',
    exMissing: 'Añadir', exOk: 'En rango', exAbnormal: 'Fuera de rango',
    events: 'Ecografías y eventos', add: 'Añadir', none: 'Aún no hay eventos.', evPh: 'Por ejemplo: “ovarios con 14 folículos”', save: 'Guardar', cancel: 'Cancelar',
    diagnosedOn: 'Fecha del diagnóstico', shortDate: 'Fecha', shortNote: 'Nota', notePh: 'Nota sobre tu diagnóstico', del: 'Eliminar',
    error: 'No se pudo guardar. Revisa tu conexión.', date: 'Fecha', type: 'Tipo',
    saving: 'Guardando…', saved: 'Guardado', autosave: 'Se guarda solo',
  },
  en: {
    title: 'My diagnosis', sub: 'Tap what your doctor told you. The app only names the phenotype: it does not diagnose.', more: 'See criteria, causes and events', less: 'Hide criteria and events', evidence: 'Your log shows it', whatIs: 'What it is',
    pheno: (p: string) => `Phenotype ${p}`, noPheno: 'Tick at least two criteria', noPhenoSub: 'With two or more criteria you will see the matching phenotype.',
    logShows: (c: string) => `Your log shows ${c}:`, confirm: 'If your doctor confirmed it, tick it.',
    exclusions: 'Other causes ruled out', exclusionsNote: 'Diagnosis also checks other causes with similar symptoms: thyroid, prolactin and adrenal hyperplasia.',
    exMissing: 'Add', exOk: 'In range', exAbnormal: 'Out of range',
    events: 'Ultrasounds and events', add: 'Add', none: 'No events yet.', evPh: 'For example: “ovaries with 14 follicles”', save: 'Save', cancel: 'Cancel',
    diagnosedOn: 'Diagnosis date', shortDate: 'Date', shortNote: 'Note', notePh: 'Note about your diagnosis', del: 'Delete',
    error: 'Could not save. Check your connection.', date: 'Date', type: 'Type',
    saving: 'Saving…', saved: 'Saved', autosave: 'Saves automatically',
  },
};
const TILE_TONE: Record<keyof DiagnosisCriteria, Tone> = { irregular_cycles: 'rosa', clinical_hyperandrogenism: 'durazno', biochemical_hyperandrogenism: 'durazno', polycystic_ovaries: 'lila' };
const EXCLUSION_ICON: Record<ExclusionKey, string> = { tsh: 'neck', prolactin: 'water_drop', ohp17: 'biotech' };
const KIND_ICON: Record<Kind, string> = { ultrasound: 'monitor_heart', procedure: 'medical_services', other: 'event' };

/** The three Rotterdam criteria as circles; the overlap that applies names the phenotype. */
const PhenotypeVenn: React.FC<{ lang: Lang; dx: DiagnosisCriteria; label: string }> = ({ lang, dx, label }) => {
  const es = lang === 'es';
  const p = phenotype(dx);
  const circles: { x: number; y: number; tone: Tone; on: boolean; name: string; tx: number; ty: number }[] = [
    { x: 114, y: 96, tone: 'rosa', on: dx.irregular_cycles, name: es ? 'Ciclos' : 'Cycles', tx: 82, ty: 70 },
    { x: 206, y: 96, tone: 'durazno', on: dx.clinical_hyperandrogenism || dx.biochemical_hyperandrogenism, name: es ? 'Andrógenos' : 'Androgens', tx: 233, ty: 66 },
    { x: 160, y: 174, tone: 'lila', on: dx.polycystic_ovaries, name: es ? 'Ovarios' : 'Ovaries', tx: 160, ty: 222 },
  ];
  const letters = [['A', 160, 128], ['B', 160, 72], ['D', 114, 152], ['C', 206, 152]] as const;
  return (
    <svg viewBox="0 0 320 256" role="img" aria-label={label} className="block w-full max-w-[280px] md:max-w-[340px] mx-auto text-[13px] font-semibold">
      {circles.map((c) => <circle key={c.name} cx={c.x} cy={c.y} r="78" fill={TONES[c.tone].color} fillOpacity={c.on ? 0.62 : 0.13} stroke={TONES[c.tone].color} strokeWidth="2.5" className="transition-[fill-opacity] motion-reduce:transition-none" />)}
      {circles.map((c) => <text key={c.name} x={c.tx} y={c.ty} textAnchor="middle" className="fill-foreground">{c.name}</text>)}
      {letters.map(([l, x, y]) => (
        <g key={l}>
          {p === l && <circle cx={x} cy={y} r="21" className="fill-foreground" />}
          <text x={x} y={y + 7} textAnchor="middle" className={`text-xl ${p === l ? 'fill-background' : 'fill-foreground opacity-60'}`}>{l}</text>
        </g>
      ))}
    </svg>
  );
};

/** Diagnosis criteria, ruled-out causes and ultrasounds. Hidden when the tables do not exist yet. */
export const DiagnosisCard: React.FC<{ lang: Lang; data?: PMOSOverviewData | null; onOpenLabs?: (marker: LabMarker) => void; className?: string }> = ({ lang, data, onOpenLabs, className = '' }) => {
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
  const [draft, setDraft] = useState('');
  /** Phones start with the diagram; the rest opens on request. */
  const [expanded, setExpanded] = useState(false);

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
    setEv({ ...ev, summary: '' }); setEvOpen(false); setError(false); await load();
  };
  const removeEvent = async (id: string) => {
    const { error: err } = await supabase.from('health_events').delete().eq('id', id);
    setError(!!err);
    if (!err) setEvents((prev) => prev.filter((x) => x.id !== id));
  };

  const suggestions = CRITERIA.filter((c) => !dx[c.key] && evidence[c.key]?.length);
  const extra = expanded ? '' : 'max-md:hidden';
  const editField = (key: 'date' | 'note') => { setDraft((key === 'date' ? dx.diagnosed_on : dx.notes) ?? ''); setEditing(key); };
  const small = 'flex items-center gap-2.5 min-h-16 rounded-[20px] bg-secondary px-3 py-2.5 text-left text-sm font-semibold text-foreground cursor-pointer hover:bg-segmented transition-colors min-w-0';

  return (
    <section aria-labelledby="pmos-diagnosis" className={`${card} flex flex-col gap-5 ${className}`}>
      <CardHead id="pmos-diagnosis" title={t.title} note={t.sub} action={
        <span role="status" aria-live="polite" className={`inline-flex items-center gap-1 text-sm ${saveState === 'saved' ? 'text-verde-ink' : 'text-muted-foreground'}`}>
          {saveState === 'saving' && t.saving}
          {saveState === 'saved' && <><Icon name="check_circle" size={16} />{t.saved}</>}
          {saveState === 'idle' && <span className="max-sm:hidden">{t.autosave}</span>}
        </span>
      } />
      <div className="grid gap-4 md:gap-6 md:grid-cols-[minmax(0,0.8fr)_minmax(0,1.2fr)] xl:grid-cols-[minmax(0,0.75fr)_minmax(0,1.15fr)_minmax(0,1.1fr)] xl:gap-8 md:items-center">
        <PhenotypeVenn lang={lang} dx={dx} label={p ? `${t.pheno(p)}: ${PHENOTYPE_INFO[p][lang]}` : t.noPheno} />

        <div className="flex flex-col gap-2 min-w-0">
          <div role="group" aria-label={lang === 'es' ? 'Criterios' : 'Criteria'} className={`grid grid-cols-2 gap-2 ${extra}`}>
            {CRITERIA.map((c) => {
              const on = dx[c.key];
              const tone = TONES[TILE_TONE[c.key]];
              return (
                <button key={c.key} type="button" aria-pressed={on} onClick={() => void persist({ ...dx, [c.key]: !on })}
                  className={`flex flex-col items-start gap-1 rounded-[22px] p-3.5 text-left text-[15px] font-semibold leading-tight text-foreground transition-colors cursor-pointer focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary ${on ? tone.soft : 'bg-secondary hover:bg-segmented'}`}>
                  <span aria-hidden="true" className={`mb-1 size-[26px] rounded-full grid place-items-center ${on ? `${tone.solid} text-white dark:text-[#2A1A22]` : 'border-2 border-muted-foreground'}`}>{on && <Icon name="check" size={16} weight="bold" />}</span>
                  {c[lang]}
                  <span className="text-[13px] font-normal leading-snug text-muted-foreground">{lang === 'es' ? c.descEs : c.descEn}</span>
                  {!on && !!evidence[c.key]?.length && <span className="flex items-center gap-1 text-[13px] text-durazno-ink"><Icon name="auto_awesome" size={15} className="shrink-0" />{t.evidence}</span>}
                </button>
              );
            })}
          </div>
          <div className="flex items-center gap-3 rounded-[22px] bg-secondary px-3.5 py-3">
            <span aria-hidden="true" className="size-12 shrink-0 rounded-full bg-card grid place-items-center text-2xl font-semibold text-vino">{p ?? '?'}</span>
            <div className="text-sm text-foreground text-pretty">
              <p className="text-base font-semibold">{p ? t.pheno(p) : t.noPheno}</p>
              <p className="text-muted-foreground">{p ? PHENOTYPE_INFO[p][lang] : t.noPhenoSub}</p>
            </div>
          </div>
          {suggestions.map((c) => (
            <p key={c.key} className="text-sm text-muted-foreground text-pretty">
              <b className="font-semibold text-foreground">{t.logShows(lang === 'es' ? c.shortEs : c.shortEn)}</b> {evidence[c.key]!.map((e) => EVIDENCE[e][lang]).join('; ')}. {t.confirm}
            </p>
          ))}
          <button type="button" aria-expanded={expanded} onClick={() => setExpanded((v) => !v)} className={`${softBtn} w-full md:hidden`}>{expanded ? t.less : t.more}</button>
        </div>

        <div className={`grid gap-4 md:col-span-2 md:grid-cols-2 md:gap-6 xl:col-span-1 xl:grid-cols-1 xl:gap-3 min-w-0 ${extra}`}>
          <div>
            <h3 className="flex items-center min-h-11 text-base font-semibold text-foreground">{t.exclusions}<InfoTooltip label={t.exclusions}>{t.exclusionsNote}</InfoTooltip></h3>
            <div className="grid grid-cols-3 gap-2">
              {exclusions.map((x) => (
                <button key={x.key} type="button" onClick={() => onOpenLabs?.(x.key)} className="flex flex-col items-center gap-1.5 rounded-[20px] bg-secondary px-1 py-3 text-center text-sm font-semibold leading-tight text-foreground cursor-pointer hover:bg-segmented transition-colors">
                  <span aria-hidden="true" className={`size-11 rounded-full grid place-items-center ${x.status === 'ok' ? 'bg-verde text-white dark:text-[#2A1A22]' : x.status === 'abnormal' ? 'bg-durazno text-[#2A1A22]' : 'bg-card text-muted-foreground'}`}><Icon name={x.status === 'ok' ? 'check' : EXCLUSION_ICON[x.key]} size={22} /></span>
                  {EXCLUSION[x.key][lang]}
                  <span className={`text-[13px] font-medium ${x.status === 'abnormal' ? 'text-durazno-ink' : 'text-muted-foreground'}`}>{x.status === 'missing' ? t.exMissing : x.status === 'ok' ? t.exOk : t.exAbnormal}</span>
                </button>
              ))}
            </div>
          </div>
          <div className="min-w-0">
            <div className="flex items-center justify-between gap-2 min-h-11">
              <h3 className="text-base font-semibold text-foreground">{t.events}</h3>
              <button type="button" className={linkBtn} onClick={() => setEvOpen(true)}>{t.add}</button>
            </div>
            {events.length === 0 ? <p className="text-sm text-muted-foreground">{t.none}</p> : (
              <ul className="flex flex-col gap-2 max-h-56 overflow-y-auto">
                {events.map((x) => (
                  <li key={x.id} className="flex items-center gap-3 rounded-[20px] bg-secondary py-2 pl-3 pr-1.5 text-sm">
                    <span aria-hidden="true" className="size-10 shrink-0 rounded-full bg-card text-lila-ink grid place-items-center"><Icon name={KIND_ICON[x.kind] ?? 'event'} size={20} /></span>
                    <span className="flex-1 min-w-0"><b className="block text-[15px] font-semibold text-foreground break-words">{x.summary}</b><span className="text-muted-foreground">{KINDS[x.kind]?.[lang] ?? x.kind}, {fmtShort(x.date, lang)}</span></span>
                    <button type="button" onClick={() => void removeEvent(x.id)} aria-label={`${t.del}: ${x.summary}`} className={`${roundBtn} !bg-transparent hover:text-destructive`}><Icon name="delete" size={20} /></button>
                  </li>
                ))}
              </ul>
            )}
            <div className="mt-3 grid grid-cols-2 gap-2">
              <button type="button" onClick={() => editField('date')} className={small}><Icon name="calendar_month" size={22} className="shrink-0 text-vino" /><span className="min-w-0">{t.shortDate}<span className="block text-[13px] font-normal text-muted-foreground">{dx.diagnosed_on ? fmtShort(dx.diagnosed_on, lang) : t.add}</span></span></button>
              <button type="button" onClick={() => editField('note')} className={small}><Icon name="edit_note" size={22} className="shrink-0 text-vino" /><span className="min-w-0">{t.shortNote}<span className="block truncate text-[13px] font-normal text-muted-foreground">{dx.notes?.trim() || t.add}</span></span></button>
            </div>
          </div>
        </div>
      </div>
      {error && <p role="alert" className="text-sm text-destructive">{t.error}</p>}

      {evOpen && (
        <Dialog title={t.events} onClose={() => setEvOpen(false)}>
          <form className="flex flex-col gap-4" onSubmit={(e) => { e.preventDefault(); void addEvent(); }}>
            <div className="grid grid-cols-2 gap-3">
              <label className="flex flex-col gap-1.5 text-sm font-semibold">{t.date}<input type="date" required value={ev.date} max={toLocalISO(new Date())} onChange={(e) => setEv({ ...ev, date: e.target.value })} className={field} /></label>
              <label className="flex flex-col gap-1.5 text-sm font-semibold">{t.type}
                <select value={ev.kind} onChange={(e) => setEv({ ...ev, kind: e.target.value as Kind })} className={field}>{(Object.keys(KINDS) as Kind[]).map((k) => <option key={k} value={k}>{KINDS[k][lang]}</option>)}</select>
              </label>
            </div>
            <label className="flex flex-col gap-1.5 text-sm font-semibold">{t.whatIs}<input required value={ev.summary} maxLength={500} onChange={(e) => setEv({ ...ev, summary: e.target.value })} placeholder={t.evPh} className={field} /></label>
            {error && <p role="alert" className="text-sm text-destructive">{t.error}</p>}
            <div className="flex gap-2"><button type="submit" className={`${primaryBtn} flex-1`}>{t.save}</button><button type="button" className={softBtn} onClick={() => setEvOpen(false)}>{t.cancel}</button></div>
          </form>
        </Dialog>
      )}
      {editing && (
        <Dialog title={editing === 'date' ? t.diagnosedOn : t.notePh} onClose={() => setEditing(null)} size="sm">
          <form className="flex flex-col gap-4" onSubmit={(e) => { e.preventDefault(); void persist(editing === 'date' ? { ...dx, diagnosed_on: draft || null } : { ...dx, notes: draft }); setEditing(null); }}>
            {editing === 'date'
              ? <input type="date" value={draft} max={toLocalISO(new Date())} onChange={(e) => setDraft(e.target.value)} aria-label={t.diagnosedOn} className={field} />
              : <textarea rows={4} value={draft} maxLength={2000} onChange={(e) => setDraft(e.target.value)} aria-label={t.notePh} className={`${field} py-3`} />}
            <div className="flex gap-2"><button type="submit" className={`${primaryBtn} flex-1`}>{t.save}</button><button type="button" className={softBtn} onClick={() => setEditing(null)}>{t.cancel}</button></div>
          </form>
        </Dialog>
      )}
    </section>
  );
};
export default DiagnosisCard;
