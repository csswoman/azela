'use client';
import React, { useCallback, useEffect, useId, useMemo, useState } from 'react';
import Link from 'next/link';
import { AccountScope } from '@/components/AccountScope';
import { Icon } from '@/components/ui/Icon';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import { card, linkBtn, primaryBtn, softBtn } from '@/components/ui/classes';
import { useTreatmentAnchors } from '@/hooks/useTreatmentAnchors';
import { usePMOSSymptoms } from '@/hooks/usePMOSSymptoms';
import { useCycleHistory } from '@/hooks/useCycleHistory';
import { usePregnancies } from '@/hooks/usePregnancies';
import { useOnboardingAnswers } from '@/hooks/useOnboardingAnswers';
import { usesHormonalContraception } from '@/features/setup/onboarding';
import { toISODate } from '@/lib/cycle/cycleEngine';
import { PHASE_KEYS, type PhaseKey } from '@/lib/cycle/patterns';
import { effectLabel, locateSideEffectCycle, type SideEffectCycleInput } from '@/lib/pmos/sideEffects';
import {
  COMPARISON_WINDOWS, compareTreatment, compareTreatmentByPhase, parseComparisonWindow,
  type ComparisonWindow, type PhaseBucket, type SymptomComparison, type SideEffectEntry, type TreatmentAnchor,
} from '@/lib/pmos/treatmentComparison';
import { groupMoments, type TreatmentMoment } from '@/lib/pmos/treatmentMoments';
import { symptomLabel } from '@/lib/pmos/symptomCatalog';
import { readUserJson, writeUserJson } from '@/lib/privacy/userStorage';
import { supabase } from '@/lib/supabase';
import { useAppStore } from '@/stores/appStore';
import { useDisplayPrefs } from '@/hooks/useDisplayPrefs';

const WINDOW_STORAGE_NAME = 'treatment_comparison_days';
const MAX_MOMENTS = 3;

const PHASE_SHORT: Record<PhaseKey, { es: string; en: string }> = {
  menstrual: { es: 'Menstrual', en: 'Menstrual' },
  follicular: { es: 'Folicular', en: 'Follicular' },
  ovulation: { es: 'Ovulación', en: 'Ovulation' },
  luteal: { es: 'Lútea', en: 'Luteal' },
};

const mean = (n: number) => n.toFixed(1);

function changeText(delta: number | null, lang: 'es' | 'en', hideNumbers: boolean): { text: string; tone: string } | null {
  if (delta == null) return null;
  const es = lang === 'es';
  if (Math.abs(delta) < 0.15) return { text: es ? 'Sin cambio claro' : 'Little change', tone: 'bg-segmented text-foreground' };
  const word = delta < 0 ? (es ? 'Bajó' : 'Down') : (es ? 'Subió' : 'Up');
  return { text: hideNumbers ? word : `${word} ${mean(Math.abs(delta))}`, tone: delta < 0 ? 'bg-verde-soft text-verde-ink' : 'bg-durazno-soft text-durazno-ink' };
}

/** Average intensity as a circle that grows inside the 1, 2 and 3 marks. */
const IntensityCircle: React.FC<{ value: number; className: string }> = ({ value, className }) => (
  <svg viewBox="0 0 92 92" aria-hidden="true" fill="none" className="w-full max-w-[76px]">
    {[1, 2, 3].map((n) => <circle key={n} cx="46" cy="46" r={n * 14.5} className="stroke-border-separator" strokeWidth="1.5" />)}
    <circle cx="46" cy="46" r={Math.max(3, value * 14.5)} className={className} />
  </svg>
);

const SymptomChange: React.FC<{ lang: 'es' | 'en'; row: SymptomComparison; hideNumbers: boolean; surface: string }> = ({ lang, row, hideNumbers, surface }) => {
  const es = lang === 'es';
  const change = changeText(row.delta, lang, hideNumbers);
  const sides = [
    { id: 'before', label: es ? 'Antes' : 'Before', ...row.before, fill: 'fill-muted-foreground opacity-50', dot: 'bg-muted-foreground opacity-50' },
    { id: 'after', label: es ? 'Después' : 'After', ...row.after, fill: 'fill-rosa', dot: 'bg-rosa' },
  ];
  const daysOf = (n: number) => `${n} ${es ? (n === 1 ? 'día' : 'días') : (n === 1 ? 'day' : 'days')}`;
  return (
    <li className={`flex flex-col gap-3 rounded-3xl p-3 sm:p-4 ${surface}`}>
      <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1">
        <h3 className="text-base font-semibold text-foreground">{symptomLabel(row.key, lang)}</h3>
        {change && <span className={`shrink-0 rounded-full px-3 py-1 text-[13px] font-semibold ${change.tone}`}>{change.text}</span>}
      </div>
      <div className="mt-auto grid grid-cols-2 gap-2">
        {sides.map((s) => (
          <div key={s.id} className="flex flex-col items-center gap-1.5 text-center text-sm font-semibold text-foreground">
            {change && s.average != null
              ? <IntensityCircle value={s.average} className={s.fill} />
              : <span aria-hidden="true" className="flex h-11 items-center gap-1.5">{[0, 1, 2].map((i) => <i key={i} className={`size-7 rounded-full ${i < s.n ? s.dot : 'border-2 border-border-empty'}`} />)}</span>}
            <span>{s.label}{change && s.average != null && !hideNumbers && <span className="block text-xl tracking-tight tabular-nums">{mean(s.average)}</span>}
              <span className="block text-[13px] font-normal text-muted-foreground">{change ? daysOf(s.n) : es ? `${Math.min(s.n, 3)} de 3 días` : `${Math.min(s.n, 3)} of 3 days`}</span></span>
          </div>
        ))}
      </div>
      {!change && (
        <p className="text-sm text-muted-foreground text-pretty">
          {es ? 'Faltan registros para comparar.' : 'More entries are needed to compare.'}{' '}
          {!hideNumbers && row.after.average != null && row.before.n < 3 && (es ? `Después, el promedio es ${mean(row.after.average)}.` : `The average after is ${mean(row.after.average)}.`)}
        </p>
      )}
    </li>
  );
};

/** One phase of the cycle: dashed outline before the change, filled circle after it. */
const PhaseCircle: React.FC<{ phase: PhaseKey; lang: 'es' | 'en'; before: PhaseBucket; after: PhaseBucket; hideNumbers: boolean }> = ({ phase, lang, before, after, hideNumbers }) => {
  const es = lang === 'es';
  const text = (b: PhaseBucket) => (b.average == null ? (es ? 'sin datos' : 'no data') : mean(b.average));
  const r = (v: number) => Math.max(3, (v / 3) * 26);
  return (
    <div data-phase={phase} className="flex flex-col items-center gap-1.5 text-center text-[13px] leading-tight">
      <svg viewBox="0 0 60 60" aria-hidden="true" fill="none" className="size-16">
        <circle cx="30" cy="30" r="28" className="fill-phase-soft" />
        {after.average != null && <circle cx="30" cy="30" r={r(after.average)} className="fill-phase" />}
        {before.average != null && <circle cx="30" cy="30" r={r(before.average)} className="stroke-foreground" strokeWidth="2" strokeDasharray="4 3" />}
      </svg>
      <b className="font-semibold text-foreground">{PHASE_SHORT[phase][lang]}</b>
      {!hideNumbers && <span className="text-muted-foreground tabular-nums">{before.average == null && after.average == null ? text(before) : es ? `Antes ${text(before)}, después ${text(after)}` : `Before ${text(before)}, after ${text(after)}`}</span>}
    </div>
  );
};

function useComparisonWindowPref(): [ComparisonWindow, (next: ComparisonWindow) => void] {
  const userId = useAppStore((s) => s.user?.id ?? null);
  const authReady = useAppStore((s) => s.authReady);
  const [days, setDaysState] = useState<ComparisonWindow>(28);

  useEffect(() => {
    if (!authReady) return;
    setDaysState(parseComparisonWindow(readUserJson(userId, WINDOW_STORAGE_NAME)));
  }, [authReady, userId]);

  const setDays = useCallback((next: ComparisonWindow) => {
    setDaysState(next);
    if (authReady) writeUserJson(userId, WINDOW_STORAGE_NAME, next);
  }, [authReady, userId]);

  return [days, setDays];
}

export function TreatmentComparisonPanel({ lang, data, initialAnchor, grouped = false }: {
  lang: 'es' | 'en';
  data: ReturnType<typeof useTreatmentAnchors>;
  initialAnchor?: string;
  /** Compares everything that started the same day as the anchor, on a white card. */
  grouped?: boolean;
}) {
  const { anchors, loading, error } = data;
  const heading = useId();
  const es = lang === 'es';
  const { hideNumbers } = useDisplayPrefs();
  const userId = useAppStore((s) => s.user?.id ?? null);
  const { entries, loading: symptomsLoading, error: symptomError } = usePMOSSymptoms();
  const { config, periods, loading: cycleLoading } = useCycleHistory();
  const { pregnancies, loading: pregLoading } = usePregnancies();
  const answers = useOnboardingAnswers();
  const hormonal = usesHormonalContraception(answers);
  const [days, setDays] = useComparisonWindowPref();
  const [byPhase, setByPhase] = useState(false);
  const [sideEffects, setSideEffects] = useState<SideEffectEntry[]>([]);
  const [sideEffectsLoadedFor, setSideEffectsLoadedFor] = useState<string | null>(null);
  const [sideEffectsLoading, setSideEffectsLoading] = useState(false);
  const [requested, setRequested] = useState(initialAnchor ?? '');
  const embedded = !!initialAnchor;
  const today = toISODate(new Date());
  const moments = useMemo(() => groupMoments(anchors), [anchors]);
  const moment = moments.find((m) => m.changes.some((c) => c.id === requested)) ?? moments[0];
  // Inside a medication's own page the comparison stays on that medication.
  const anchor = embedded && !grouped ? anchors.find((a) => a.id === requested) ?? moment?.anchor : moment?.anchor;
  const comparison = anchor ? compareTreatment(entries, anchor, anchors, today, days) : null;
  const others = (comparison?.concurrent ?? []).filter((c) => (embedded && !grouped) || !moment?.changes.some((m) => m.id === c.id));
  const rows = comparison?.rows ?? [];

  useEffect(() => {
    if (!byPhase || !userId || sideEffectsLoadedFor === userId) return;
    let active = true;
    setSideEffectsLoading(true);
    supabase
      .from('medication_side_effects')
      .select('medication_id,date,effect,severity')
      .eq('user_id', userId)
      .order('date', { ascending: false })
      .limit(200)
      .then(({ data: seData, error: seError }) => {
        if (!active) return;
        setSideEffects(!seError && Array.isArray(seData)
          ? seData.map((r) => ({ ...r, date: String(r.date).slice(0, 10) }))
          : []);
        setSideEffectsLoadedFor(userId);
        setSideEffectsLoading(false);
      }, () => {
        if (!active) return;
        setSideEffects([]);
        setSideEffectsLoadedFor(userId);
        setSideEffectsLoading(false);
      });
    return () => { active = false; };
  }, [byPhase, userId, sideEffectsLoadedFor]);

  const cycleCtx = useMemo<SideEffectCycleInput | null>(() => {
    const periodStarts = periods.length
      ? periods.map((p) => p.start_date.slice(0, 10))
      : config?.last_period_start
        ? [config.last_period_start.slice(0, 10)]
        : [];
    if (!periodStarts.length || hormonal) return null;
    return {
      periodStarts,
      periodRuns: periods.length
        ? periods.map((p) => ({
            start_date: p.start_date.slice(0, 10),
            end_date: p.end_date ? p.end_date.slice(0, 10) : null,
          }))
        : undefined,
      pregnancies,
      configuredCycleLength: config?.cycle_length ?? null,
      hormonal,
      today,
    };
  }, [periods, config, pregnancies, hormonal, today]);

  const phaseComparison = useMemo(() => {
    if (!byPhase || !anchor || !cycleCtx) return null;
    return compareTreatmentByPhase(
      entries,
      sideEffects,
      anchor,
      anchors,
      today,
      (date) => locateSideEffectCycle(date, cycleCtx)?.phase ?? null,
    );
  }, [byPhase, anchor, cycleCtx, entries, sideEffects, anchors, today]);
  const short = (date: string) => new Date(`${date}T12:00:00`).toLocaleDateString(es ? 'es-MX' : 'en-US', { day: 'numeric', month: 'short' }).replace('.', '');
  const kind = (a: TreatmentAnchor) => a.kind === 'care' ? (es ? 'Cuidado de piel' : 'Skin care') : a.kind === 'dose' ? (es ? 'Cambio de dosis' : 'Dose change') : (es ? 'Inicio de medicación' : 'Medication start');
  const momentTitle = (m: TreatmentMoment) => {
    const kinds = new Set(m.changes.map((c) => c.kind));
    return kinds.size > 1 ? (es ? 'Varios cambios' : 'Several changes') : kind(m.changes[0]);
  };
  const list = (names: string[]) => new Intl.ListFormat(lang, { type: 'conjunction' }).format(names);
  const surface = embedded && !grouped ? 'bg-card' : 'bg-secondary';
  const link = (href: string, text: string) => <Link href={href} className={linkBtn}>{text}</Link>;
  const logSymptoms = link('/log?tab=symptoms', es ? 'Registrar síntomas' : 'Log symptoms');
  /** Many symptoms take the full width in short rows; one or two sit beside the change. */
  const wide = !embedded && rows.length > 2;
  const missing = rows.some((r) => r.delta == null);
  const busy = loading || symptomsLoading;
  const failed = error || symptomError;

  const phases = (row: Record<PhaseKey, { before: PhaseBucket; after: PhaseBucket }>) => (
    <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
      {PHASE_KEYS.map((p) => <PhaseCircle key={p} phase={p} lang={lang} before={row[p].before} after={row[p].after} hideNumbers={hideNumbers} />)}
    </div>
  );

  const phaseView = hormonal ? <p role="status" className="text-sm text-muted-foreground">{es ? 'No estimamos fases del ciclo mientras usas anticoncepción hormonal.' : 'Cycle phases are not estimated while using hormonal contraception.'}</p>
    : !cycleCtx && !(cycleLoading || pregLoading) ? (
      <div role="status" className="text-sm text-muted-foreground"><p>{es ? 'Registra al menos un periodo para agrupar síntomas y efectos por fase del ciclo.' : 'Log at least one period to group symptoms and side effects by cycle phase.'}</p>{link('/period-history', es ? 'Registrar periodo' : 'Log period')}</div>
    ) : cycleLoading || pregLoading || sideEffectsLoading ? <p role="status" className="text-sm text-muted-foreground">{es ? 'Cargando fases del ciclo…' : 'Loading cycle phases…'}</p>
      : !phaseComparison || (!phaseComparison.symptomRows.length && !phaseComparison.sideEffectRows.length) ? (
        <div role="status" className="text-sm text-muted-foreground"><p>{es ? 'Aún no hay suficientes registros con fase del ciclo identificada en estas fechas.' : 'Not enough entries with an identified cycle phase on these dates yet.'}</p>
          <div className="flex flex-wrap gap-x-5">{logSymptoms}{link('/log?tab=meds', es ? 'Registrar efectos secundarios' : 'Log side effects')}</div>
        </div>
      ) : (
        <>
          <p className="flex flex-wrap items-center gap-x-5 gap-y-1 text-[13px] text-muted-foreground">
            <span className="flex items-center gap-1.5"><i aria-hidden="true" className="size-4 rounded-full border-2 border-dashed border-foreground" />{es ? 'Antes' : 'Before'}</span>
            <span className="flex items-center gap-1.5"><i aria-hidden="true" className="size-4 rounded-full bg-foreground" />{es ? 'Después, con el color de cada fase' : 'After, in the color of each phase'}</span>
          </p>
          <div className={`grid gap-x-8 gap-y-6 ${embedded ? '' : 'lg:grid-cols-2'}`}>
            {phaseComparison.symptomRows.map((r) => <div key={r.key}><h4 className="text-sm font-semibold text-foreground">{symptomLabel(r.key, lang)}</h4>{phases(r.phases)}</div>)}
            {phaseComparison.sideEffectRows.map((r) => (
              <div key={r.effect}>
                <h4 className="text-sm font-semibold text-foreground">{effectLabel(r.effect, lang)}<span className="font-normal text-muted-foreground"> {es ? 'efecto secundario' : 'side effect'}{r.mappedSymptom && (es ? `, comparado con ${symptomLabel(r.mappedSymptom, lang).toLowerCase()} antes` : `, compared with ${symptomLabel(r.mappedSymptom, lang).toLowerCase()} before`)}</span></h4>
                {phases(Object.fromEntries(PHASE_KEYS.map((p) => [p, { before: r.phases[p].baseline, after: r.phases[p].reported }])) as Record<PhaseKey, { before: PhaseBucket; after: PhaseBucket }>)}
              </div>
            ))}
          </div>
        </>
      );

  return (
    <section aria-labelledby={heading} className={`flex flex-col gap-5 ${embedded ? '' : card}`}>
      <div className={`grid gap-5 ${embedded || wide ? '' : 'xl:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] xl:gap-8'}`}>
        <div className="flex min-w-0 flex-col gap-3">
          <h2 id={heading} className={`font-semibold tracking-tight text-foreground ${embedded && !grouped ? 'text-lg' : 'text-xl'}`}>{es ? 'Antes y después del cambio' : 'Before and after this change'}</h2>
          {failed && <p role="alert" className="text-sm text-destructive">{es ? 'No pudimos cargar todos los datos. Revisa tu conexión.' : 'Could not load all data. Check your connection.'}</p>}
          {busy && <p role="status" className="text-sm text-muted-foreground">{es ? 'Cargando comparación…' : 'Loading comparison…'}</p>}
          {!busy && !failed && !anchors.length && (
            <div className="text-sm text-muted-foreground"><p className="text-pretty">{es ? 'Añade una fecha de inicio a tu medicación, producto o rutina para comparar tus registros.' : 'Add a start date to a medication, product or routine to compare records.'}</p>
              <div className="mt-3 flex flex-wrap gap-2"><Link href="/log?tab=meds" className={softBtn}>{es ? 'Ir a Medicación' : 'Go to Meds'}</Link><Link href="/skincare" className={softBtn}>{es ? 'Ir a Hábitos y piel' : 'Go to Habits & skin'}</Link></div>
            </div>
          )}
          {!busy && !failed && moment && !embedded && (
            <div role="group" aria-label={es ? 'Cambio registrado' : 'Recorded change'} className={wide ? 'grid gap-2 lg:grid-cols-3' : 'flex flex-col gap-2'}>
              {moments.slice(0, MAX_MOMENTS).map((m) => {
                const on = m === moment;
                return (
                  <button key={m.date} type="button" aria-pressed={on} onClick={() => setRequested(m.anchor.id)}
                    className={`flex items-center gap-3.5 rounded-3xl p-3 text-left text-sm text-foreground transition-colors cursor-pointer focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary ${on ? 'bg-lila-soft' : 'bg-secondary hover:bg-segmented'}`}>
                    <span aria-hidden="true" className="grid size-11 shrink-0 place-items-center rounded-full bg-card text-lila-ink"><Icon name={m.anchor.kind === 'care' ? 'spa' : m.anchor.kind === 'dose' ? 'tune' : 'medication'} size={22} /></span>
                    <span className="min-w-0"><b className="block text-base font-semibold leading-tight">{momentTitle(m)}, {short(m.date)}</b>{list(m.changes.map((c) => c.label.replace(' · ', ' ')))}</span>
                  </button>
                );
              })}
              {moments.length > MAX_MOMENTS && (
                <select value={moments.indexOf(moment) < MAX_MOMENTS ? '' : moment.anchor.id} onChange={(e) => e.target.value && setRequested(e.target.value)} aria-label={es ? 'Más cambios' : 'More changes'} className="min-h-11 rounded-full bg-secondary px-4 text-sm text-foreground">
                  <option value="">{es ? 'Cambios anteriores' : 'Earlier changes'}</option>
                  {moments.slice(MAX_MOMENTS).map((m) => <option key={m.date} value={m.anchor.id}>{short(m.date)}: {list(m.changes.map((c) => c.label.replace(' · ', ' ')))}</option>)}
                </select>
              )}
            </div>
          )}
          {!busy && !failed && anchor && (
            <SegmentedControl<string> className={wide ? 'md:w-fit' : ''} label={es ? 'Ventana de comparación' : 'Comparison window'} value={String(days)} onChange={(v) => setDays(parseComparisonWindow(Number(v)))}
              options={COMPARISON_WINDOWS.map((w) => ({ id: String(w), label: es ? `${w} días` : `${w} days` }))} />
          )}
        </div>

        {!busy && !failed && anchor && (
          <div className="flex min-w-0 flex-col gap-3">
            {!comparison ? <p role="status" className="text-sm text-muted-foreground">{es ? 'La fecha está en el futuro o no es válida. La comparación estará disponible desde el inicio registrado.' : 'The date is in the future or invalid. Comparison is available from the recorded start.'}</p>
              : !rows.length ? <div role="status" className={`flex h-full flex-col items-start justify-center gap-3 rounded-3xl p-5 text-sm text-muted-foreground ${surface}`}><p>{es ? 'Aún no tienes síntomas diarios registrados en estas fechas.' : 'No daily symptoms recorded on these dates yet.'}</p><Link href="/log?tab=symptoms" className={primaryBtn}>{es ? 'Registrar síntomas' : 'Log symptoms'}</Link></div>
                : (
                  <>
                    <p className="text-sm text-muted-foreground text-pretty">{es ? `Intensidad media, de 0 a 3, ${days} días antes y ${days} después.` : `Average intensity, 0 to 3, ${days} days before and ${days} after.`}{missing && (es ? ' Hacen falta 3 días anotados a cada lado.' : ' 3 logged days are needed on each side.')}</p>
                    <ul className={`grid gap-2 ${wide ? 'grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4' : rows.length > 1 ? 'sm:grid-cols-2' : ''}`}>{rows.map((r) => <SymptomChange key={r.key} lang={lang} row={r} hideNumbers={hideNumbers} surface={surface} />)}</ul>
                  </>
                )}
            {comparison && (
              <div className="flex flex-wrap gap-2">
                {missing && <Link href="/log?tab=symptoms" className={`${primaryBtn} flex-1`}>{es ? 'Registrar síntomas' : 'Log symptoms'}</Link>}
                <button type="button" aria-expanded={byPhase} onClick={() => setByPhase((v) => !v)} className={`${softBtn} flex-1 ${embedded && !grouped ? '!bg-card' : ''}`}>{byPhase ? (es ? 'Ocultar fases del ciclo' : 'Hide cycle phases') : (es ? 'Ver por fase del ciclo' : 'View by cycle phase')}</button>
              </div>
            )}
          </div>
        )}
      </div>

      {comparison && byPhase && !busy && !failed && (
        <div role="region" aria-label={es ? 'Comparación por fase del ciclo' : 'Comparison by cycle phase'} className={`flex flex-col gap-4 rounded-3xl p-4 sm:p-5 ${surface}`}>
          <h3 className="text-base font-semibold text-foreground">{es ? 'Por fase del ciclo' : 'By cycle phase'}</h3>
          {phaseView}
        </div>
      )}
      {others.length > 0 && !busy && !failed && (
        <details className="group">
          <summary className="flex min-h-11 w-fit cursor-pointer list-none items-center gap-1.5 text-sm font-semibold text-foreground [&::-webkit-details-marker]:hidden">{es ? 'Otros cambios en este periodo' : 'Other changes in this period'} ({others.length})<Icon name="expand_more" size={18} className="transition-transform group-open:rotate-180" /></summary>
          <ul className="flex flex-col gap-1 text-sm text-muted-foreground">{others.map((a) => <li key={a.id}>{short(a.date)}: {a.label}, {kind(a).toLowerCase()}</li>)}</ul>
        </details>
      )}
      <p className="text-sm text-muted-foreground text-pretty">
        {es
          ? 'Son observaciones personales: no prueban que un tratamiento causó el cambio ni sugieren cambiarlo. Los días sin registro no cuentan como 0.'
          : 'These are personal observations: they do not prove a treatment caused a change or suggest changing it. Days without a record are not counted as 0.'}
      </p>
    </section>
  );
}

export default function TreatmentComparison({ lang, revision }: { lang: 'es' | 'en'; revision?: string }) {
  return <AccountScope>{(userId) => userId ? <AccountComparison key={revision} userId={userId} lang={lang} /> : null}</AccountScope>;
}

function AccountComparison({ userId, lang }: { userId: string; lang: 'es' | 'en' }) {
  const data = useTreatmentAnchors(userId);
  return <TreatmentComparisonPanel lang={lang} data={data} />;
}
