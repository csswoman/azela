'use client';
import React, { useCallback, useEffect, useId, useMemo, useState } from 'react';
import Link from 'next/link';
import { AccountScope } from '@/components/AccountScope';
import { Icon } from '@/components/ui/Icon';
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
  type ComparisonWindow, type PhaseBucket, type SideEffectEntry, type TreatmentAnchor,
} from '@/lib/pmos/treatmentComparison';
import { symptomLabel } from '@/lib/pmos/symptomCatalog';
import { readUserJson, writeUserJson } from '@/lib/privacy/userStorage';
import { supabase } from '@/lib/supabase';
import { useAppStore } from '@/stores/appStore';

const WINDOW_STORAGE_NAME = 'treatment_comparison_days';
const MAX_CHIPS = 6;

const PHASE_SHORT: Record<PhaseKey, { es: string; en: string }> = {
  menstrual: { es: 'Menstrual', en: 'Menstrual' },
  follicular: { es: 'Folicular', en: 'Follicular' },
  ovulation: { es: 'Ovulación', en: 'Ovulation' },
  luteal: { es: 'Lútea', en: 'Luteal' },
};

const Bar = ({ label, value, n, after }: { label: string; value: number | null; n: number; after?: boolean }) => (
  <div className="grid grid-cols-[4.5rem_minmax(0,1fr)_2.5rem] items-center gap-3 text-sm">
    <span className="text-muted-foreground">{label}</span>
    <span className="h-2.5 rounded-full bg-secondary overflow-hidden" aria-hidden="true">
      {value != null && <span className={`block h-full rounded-full ${after ? 'bg-primary' : 'bg-border-empty'}`} style={{ width: `${Math.max(2, (value / 3) * 100)}%` }} />}
    </span>
    <span className="text-right tabular-nums text-muted-foreground" title={`n=${n}`}>{value == null ? '—' : value.toFixed(1)}</span>
  </div>
);

const PhaseOverlayBar = ({
  phase, lang, before, after, delta,
}: {
  phase: PhaseKey;
  lang: 'es' | 'en';
  before: PhaseBucket;
  after: PhaseBucket;
  delta: number | null;
}) => {
  const beforePct = before.average != null ? Math.min(100, Math.max(2, (before.average / 3) * 100)) : null;
  const afterPct = after.average != null ? Math.min(100, Math.max(2, (after.average / 3) * 100)) : null;
  const deltaText = delta != null && Math.abs(delta) >= 0.05
    ? `${delta > 0 ? '+' : '−'}${Math.abs(delta).toFixed(1)}`
    : null;
  return (
    <div data-phase={phase} className="grid grid-cols-[5.5rem_minmax(0,1fr)_auto] items-center gap-2.5 text-xs sm:text-sm">
      <span className="inline-flex items-center justify-center rounded-full bg-phase-soft text-phase px-2.5 py-0.5 text-xs font-semibold truncate">
        {PHASE_SHORT[phase][lang]}
      </span>
      <span className="relative h-3 rounded-full bg-card overflow-hidden" aria-hidden="true">
        {beforePct != null && (
          <span className="absolute inset-y-0 left-0 rounded-full bg-border-empty/70" style={{ width: `${beforePct}%` }} />
        )}
        {afterPct != null && (
          <span className="absolute inset-y-0 left-0 rounded-full bg-phase opacity-85" style={{ width: `${afterPct}%` }} />
        )}
        {beforePct != null && (
          <span className="absolute inset-y-0 w-0.5 bg-foreground/75" style={{ left: `calc(${beforePct}% - 1px)` }} />
        )}
      </span>
      <span className="inline-flex items-center justify-end gap-1.5 tabular-nums text-xs sm:text-sm text-muted-foreground" title={`n=${before.n} → n=${after.n}`}>
        <span>
          {before.average == null ? '—' : before.average.toFixed(1)} → <strong className="font-semibold text-foreground">{after.average == null ? '—' : after.average.toFixed(1)}</strong>
        </span>
        {deltaText && (
          <span className={`rounded-full px-1.5 py-0.5 text-xs font-semibold ${delta! < 0 ? 'bg-verde-soft text-verde-ink' : 'bg-durazno-soft text-durazno-ink'}`}>
            {deltaText}
          </span>
        )}
      </span>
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

export function TreatmentComparisonPanel({ lang, data, initialAnchor }: {
  lang: 'es' | 'en';
  data: ReturnType<typeof useTreatmentAnchors>;
  initialAnchor?: string;
}) {
  const { anchors, loading, error } = data;
  const heading = useId();
  const es = lang === 'es';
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
  const selected = anchors.some((anchor) => anchor.id === requested) ? requested : anchors[0]?.id ?? '';
  const today = toISODate(new Date());
  const anchor = anchors.find((a) => a.id === selected);
  const comparison = anchor ? compareTreatment(entries, anchor, anchors, today, days) : null;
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
  const kindIcon = (a: TreatmentAnchor) => a.kind === 'care' ? 'drop' : 'medication';
  const kind = (a: TreatmentAnchor) => a.kind === 'care' ? (es ? 'Cuidado de piel' : 'Skin care') : a.kind === 'dose' ? (es ? 'Cambio de dosis' : 'Dose change') : (es ? 'Inicio de medicación' : 'Medication start');
  const shown = anchors.slice(0, MAX_CHIPS);

  return (
    <section aria-labelledby={heading} className="bg-card rounded-card p-5 sm:p-7 flex flex-col gap-4">
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
        <div>
          <h2 id={heading} className="text-foreground text-xl font-semibold tracking-tight">{es ? 'Antes y después de un cambio' : 'Before and after a change'}</h2>
          <p className="text-sm text-muted-foreground">{es ? `Promedio de tus síntomas ${days / 7} semanas antes y ${days / 7} semanas después` : `Average of your symptoms ${days / 7} weeks before and ${days / 7} weeks after`}</p>
        </div>
        <div className="inline-flex shrink-0 self-start gap-1 rounded-full bg-secondary p-1" role="group" aria-label={es ? 'Ventana de comparación' : 'Comparison window'}>
          {COMPARISON_WINDOWS.map((w) => (
            <button
              key={w}
              type="button"
              aria-pressed={days === w}
              onClick={() => setDays(w)}
              className={`min-h-10 px-3.5 rounded-full text-sm font-semibold transition-colors ${days === w ? 'bg-foreground text-background' : 'text-foreground hover:bg-card'}`}
            >
              {es ? `${w} días` : `${w} days`}
            </button>
          ))}
        </div>
      </div>
      {(error || symptomError) && <p role="alert" className="text-sm text-destructive">{es ? 'No pudimos cargar todos los datos. Revisa tu conexión.' : 'Could not load all data. Check your connection.'}</p>}
      {loading || symptomsLoading ? <p role="status" className="text-sm text-muted-foreground">{es ? 'Cargando comparación…' : 'Loading comparison…'}</p> : error || symptomError ? null : !anchors.length ? (
        <div className="flex flex-col gap-2 text-sm text-muted-foreground rounded-2xl bg-secondary p-4">
          <p>{es ? 'Añade una fecha de inicio a tu medicación, producto o rutina para comparar tus registros.' : 'Add a start date to a medication, product or routine to compare records.'}</p>
          <Link href="/medications" className="self-start inline-flex min-h-10 items-center font-semibold text-vino hover:underline">{es ? 'Ver mi medicación' : 'View medication'}</Link>
        </div>
      ) : (
        <>
          <div className="flex flex-wrap gap-2" role="group" aria-label={es ? 'Cambio registrado' : 'Recorded change'}>
            {shown.map((a) => (
              <button key={a.id} type="button" aria-pressed={a.id === selected} onClick={() => setRequested(a.id)} title={kind(a)}
                className={`inline-flex items-center gap-1.5 min-h-11 px-4 rounded-full text-sm font-semibold border transition-colors ${a.id === selected ? 'bg-rosa-soft border-primary/50 text-vino' : 'bg-card border-border text-foreground hover:border-primary/40'}`}>
                <Icon name={kindIcon(a)} size={16} /> {a.label} · {es ? 'desde' : 'from'} {short(a.date)}
              </button>
            ))}
            {anchors.length > MAX_CHIPS && (
              <select value={shown.some((a) => a.id === selected) ? '' : selected} onChange={(e) => e.target.value && setRequested(e.target.value)}
                aria-label={es ? 'Más cambios' : 'More changes'} className="min-h-11 rounded-full border border-border bg-card px-4 text-sm text-foreground">
                <option value="">{es ? 'Más…' : 'More…'}</option>
                {anchors.slice(MAX_CHIPS).map((a) => <option key={a.id} value={a.id}>{a.label} · {short(a.date)}</option>)}
              </select>
            )}
          </div>
          {!comparison ? (
            <p role="status" className="text-sm text-muted-foreground">{es ? 'La fecha está en el futuro o no es válida. La comparación estará disponible desde el inicio registrado.' : 'The date is in the future or invalid. Comparison is available from the recorded start.'}</p>
          ) : !rows.length ? (
            <p role="status" className="text-sm text-muted-foreground rounded-2xl bg-secondary p-4">{es ? 'Aún no tienes síntomas registrados en estas fechas.' : 'No symptoms recorded on these dates yet.'}</p>
          ) : (
            <ul className="flex flex-col gap-4">
              {rows.map((r) => (
                <li key={r.key} className="flex flex-col gap-1.5">
                  <h3 className="text-sm font-semibold text-foreground">{symptomLabel(r.key, lang)}</h3>
                  <Bar label={es ? 'Antes' : 'Before'} value={r.before.average} n={r.before.n} />
                  <Bar label={es ? 'Después' : 'After'} value={r.after.average} n={r.after.n} after />
                  {r.delta == null && <p className="text-xs text-muted-foreground">{es ? 'Faltan registros: se necesitan 3 días a cada lado.' : 'More records needed: 3 days on each side.'}</p>}
                </li>
              ))}
            </ul>
          )}
          {comparison && (
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                aria-pressed={byPhase}
                onClick={() => setByPhase((v) => !v)}
                className={`inline-flex items-center gap-1.5 min-h-10 px-4 rounded-full text-sm font-semibold border transition-colors ${
                  byPhase ? 'bg-rosa-soft border-primary/50 text-vino' : 'bg-card border-border text-foreground hover:border-primary/40'
                }`}
              >
                <Icon name="donut_large" size={16} />
                {es ? 'Ver por fase del ciclo' : 'View by cycle phase'}
              </button>
            </div>
          )}
          {comparison && byPhase && (
            <div className="rounded-2xl bg-secondary p-4 sm:p-5 flex flex-col gap-4" role="region" aria-label={es ? 'Comparación por fase del ciclo' : 'Comparison by cycle phase'}>
              <div>
                <h3 className="text-base font-semibold text-foreground">{es ? 'Por fase del ciclo' : 'By cycle phase'}</h3>
                <p className="text-xs sm:text-sm text-muted-foreground">
                  {es
                    ? 'Superpone tus síntomas y efectos reportados desde el inicio con tu línea base previa al cambio.'
                    : 'Overlays symptoms and side effects reported since the start against your pre-change baseline.'}
                </p>
              </div>
              {hormonal ? (
                <p role="status" className="text-sm text-muted-foreground">
                  {es ? 'No estimamos fases del ciclo mientras usas anticoncepción hormonal.' : 'Cycle phases are not estimated while using hormonal contraception.'}
                </p>
              ) : !cycleCtx && !(cycleLoading || pregLoading) ? (
                <p role="status" className="text-sm text-muted-foreground">
                  {es ? 'Registra al menos un periodo para agrupar síntomas y efectos por fase del ciclo.' : 'Log at least one period to group symptoms and side effects by cycle phase.'}
                </p>
              ) : cycleLoading || pregLoading || sideEffectsLoading ? (
                <p role="status" className="text-sm text-muted-foreground">{es ? 'Cargando fases del ciclo…' : 'Loading cycle phases…'}</p>
              ) : !phaseComparison || (!phaseComparison.symptomRows.length && !phaseComparison.sideEffectRows.length) ? (
                <p role="status" className="text-sm text-muted-foreground">
                  {es ? 'Aún no hay suficientes registros con fase del ciclo identificada en estas fechas.' : 'Not enough entries with an identified cycle phase on these dates yet.'}
                </p>
              ) : (
                <>
                  <div className="flex flex-wrap items-center gap-4 text-xs text-muted-foreground">
                    <span className="inline-flex items-center gap-1.5">
                      <span className="relative inline-flex items-center w-4 h-2.5 rounded-full bg-border-empty/70" aria-hidden="true">
                        <span className="absolute right-0 inset-y-0 w-0.5 bg-foreground/75" />
                      </span>
                      {es ? 'Línea base previa' : 'Prior baseline'}
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <span className="inline-block w-4 h-2.5 rounded-full bg-primary" aria-hidden="true" />
                      {es ? 'Con el tratamiento' : 'During treatment'}
                    </span>
                  </div>
                  {phaseComparison.sideEffectRows.length > 0 && (
                    <div className="flex flex-col gap-3">
                      <h4 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                        {es ? 'Efectos secundarios reportados por fase' : 'Reported side effects by phase'}
                      </h4>
                      <ul className="flex flex-col gap-4">
                        {phaseComparison.sideEffectRows.map((r) => (
                          <li key={r.effect} className="flex flex-col gap-1.5">
                            <div className="flex flex-wrap items-baseline justify-between gap-2">
                              <h5 className="text-sm font-semibold text-foreground">{effectLabel(r.effect, lang)}</h5>
                              {r.mappedSymptom && (
                                <span className="text-xs text-muted-foreground">
                                  {es ? `Línea base: ${symptomLabel(r.mappedSymptom, lang).toLowerCase()}` : `Baseline: ${symptomLabel(r.mappedSymptom, lang).toLowerCase()}`}
                                </span>
                              )}
                            </div>
                            <div className="flex flex-col gap-1.5">
                              {PHASE_KEYS.map((p) => (
                                <PhaseOverlayBar
                                  key={p}
                                  phase={p}
                                  lang={lang}
                                  before={r.phases[p].baseline}
                                  after={r.phases[p].reported}
                                  delta={r.phases[p].delta}
                                />
                              ))}
                            </div>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                  {phaseComparison.symptomRows.length > 0 && (
                    <div className="flex flex-col gap-3">
                      <h4 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                        {es ? 'Síntomas diarios por fase' : 'Daily symptoms by phase'}
                      </h4>
                      <ul className="flex flex-col gap-4">
                        {phaseComparison.symptomRows.map((r) => (
                          <li key={r.key} className="flex flex-col gap-1.5">
                            <h5 className="text-sm font-semibold text-foreground">{symptomLabel(r.key, lang)}</h5>
                            <div className="flex flex-col gap-1.5">
                              {PHASE_KEYS.map((p) => (
                                <PhaseOverlayBar
                                  key={p}
                                  phase={p}
                                  lang={lang}
                                  before={r.phases[p].before}
                                  after={r.phases[p].after}
                                  delta={r.phases[p].delta}
                                />
                              ))}
                            </div>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                </>
              )}
            </div>
          )}
          {comparison && comparison.concurrent.length > 0 && (
            <details>
              <summary className="min-h-10 cursor-pointer text-sm font-semibold text-foreground">{es ? 'Otros cambios en este periodo' : 'Other changes in this period'} ({comparison.concurrent.length})</summary>
              <ul className="space-y-1 text-sm text-muted-foreground">{comparison.concurrent.map((a) => <li key={a.id}>{short(a.date)} · {a.label} · {kind(a)}</li>)}</ul>
            </details>
          )}
        </>
      )}
      <p className="text-sm text-muted-foreground text-pretty">
        {es
          ? 'Escala de 0 a 3. Son observaciones personales: no prueban que un tratamiento causó el cambio ni sugieren cambiarlo. Los días sin registro no cuentan como 0.'
          : 'Scale 0 to 3. These are personal observations: they do not prove a treatment caused a change or suggest changing it. Days without a record are not counted as 0.'}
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
