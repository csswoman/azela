'use client';
import { useRecordsRevision } from '@/hooks/useRecordsRevision';
import { readDailyLogs } from '@/lib/sync/readRecords';
import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { supabase } from '@/lib/supabase';
import { useCycleInfo } from '@/hooks/useCycleInfo';
import { scoresFromEntry } from '@/lib/pmos/symptomCatalog';
import { usePMOSSymptoms } from '@/hooks/usePMOSSymptoms';
import { usePregnancies } from '@/hooks/usePregnancies';
import { useDisplayPrefs } from '@/hooks/useDisplayPrefs';
import { useLanguage } from '@/i18n/LanguageContext';
import { AccountScope } from '@/components/AccountScope';
import { WeeklySummaryCard } from '@/features/dashboard/components/WeeklySummaryCard';
import { TrendsPostMealGlucoseCard } from '@/features/health/components/PostMealGlucoseTrends';
import { WaistCycleInsightCard } from '@/features/health/pmos/WaistCycleInsightCard';
import { waistCycleInsight } from '@/lib/pmos/insights';
import type { MealGlucoseReading } from '@/lib/pmos/mealGlucose';
import { Icon } from '@/components/ui/Icon';
import type { DailyLog } from '@/types';
import { addDays, cyclesFromStarts, estimateCycle, toISODate } from '@/lib/cycle/cycleEngine';
import {
  average, buildInsights, buildPatternDays, cycleBars, phaseAverages, phaseLocator, symptomStats,
  type PhaseKey,
} from '@/lib/cycle/patterns';
import { symptomName } from './patterns/format';
import { PATTERNS_TEXT } from './patterns/patternsText';
import { Segmented } from './patterns/Segmented';
import { SummaryCards } from './patterns/SummaryCards';
import { PhaseBarChart } from './patterns/PhaseBarChart';
import { RecordInsights } from './patterns/RecordInsights';
import { PhaseTipCard } from './patterns/PhaseTipCard';
import { PhaseAveragesCard } from './patterns/PhaseAveragesCard';
import { SymptomFrequencyCard } from './patterns/SymptomFrequencyCard';
import { HealthTimeline } from './patterns/HealthTimeline';
import { CycleLengthCard } from './patterns/CycleLengthCard';
import { CycleOverlayCard } from './CycleOverlayCard';

type Range = 7 | 30 | 90;
const RANGES: Range[] = [7, 30, 90];
const SPARK_DAYS = 8;

interface PeriodRow { start_date: string; end_date: string | null }

/** "Mis patrones": how energy, sleep, mood and symptoms change across the cycle. */
const Trends: React.FC<{ userId: string }> = ({ userId }) => {
  const recordsRevision = useRecordsRevision();
  const { cycleInfo, loading: cycleLoading } = useCycleInfo();
  const { language } = useLanguage();
  const lang = language === 'es' ? 'es' : 'en';
  const tx = PATTERNS_TEXT[lang];

  const [range, setRange] = useState<Range>(30);
  const [logs, setLogs] = useState<DailyLog[]>([]);
  const [periods, setPeriods] = useState<PeriodRow[]>([]);
  const [postMealReadings, setPostMealReadings] = useState<MealGlucoseReading[]>([]);
  const [fastingByDate, setFastingByDate] = useState<Map<string, number>>(() => new Map());
  const [waistSeries, setWaistSeries] = useState<{ date: string; value: number }[]>([]);
  const [hasLastPeriod, setHasLastPeriod] = useState(false);
  const [loading, setLoading] = useState(true);
  const [hasLoaded, setHasLoaded] = useState(false);
  const [loadError, setLoadError] = useState(false);
  const [partialError, setPartialError] = useState(false);
  const [retryKey, setRetryKey] = useState(0);
  const { entries: symptomEntries, loading: symptomsLoading } = usePMOSSymptoms(range);
  const { pregnancies } = usePregnancies();
  const { hideNumbers } = useDisplayPrefs();

  useEffect(() => {
    let cancelled = false;
    async function load() {
      setLoading(true);
      setLoadError(false);
      setPartialError(false);
      const since = addDays(new Date(), -(range - 1));
      const glucoseSince = addDays(new Date(), -(Math.max(range, 28) - 1));
      const [logsRes, periodsRes, configRes, mealRes, waistRes] = await Promise.all([
        readDailyLogs(userId, toISODate(since), toISODate(new Date())),
        supabase.from('periods').select('start_date,end_date').eq('user_id', userId).order('start_date', { ascending: true }),
        supabase.from('cycle_config').select('last_period_start').eq('user_id', userId).maybeSingle(),
        supabase
          .from('pmos_metrics')
          .select('date,glucose_mg_dl,glucose_context,meal_label,meal_slot,minutes_after_meal')
          .eq('user_id', userId)
          .in('glucose_context', ['post_meal', 'fasting'])
          .not('glucose_mg_dl', 'is', null)
          .gte('date', toISODate(glucoseSince))
          .order('date', { ascending: true }),
        supabase
          .from('pmos_metrics')
          .select('date,waist_cm')
          .eq('user_id', userId)
          .not('waist_cm', 'is', null)
          .order('date', { ascending: true }),
      ]);
      if (cancelled) return;
      const loadedLogs = (logsRes.data as DailyLog[]) ?? [];
      if (logsRes.error && loadedLogs.length === 0) {
        setLoadError(true);
      }
      if (periodsRes.error || mealRes.error || waistRes.error) {
        setPartialError(true);
      }
      setLogs(loadedLogs);
      if (!periodsRes.error) setPeriods((periodsRes.data as PeriodRow[]) ?? []);
      if (!configRes.error) setHasLastPeriod(Boolean(configRes.data?.last_period_start));
      const nextPostMeal: MealGlucoseReading[] = [];
      const nextFasting = new Map<string, number>();
      if (!mealRes.error && mealRes.data) {
        for (const m of mealRes.data) {
          const date = m.date ? String(m.date).slice(0, 10) : undefined;
          const glucose = Number(m.glucose_mg_dl);
          if (!Number.isFinite(glucose)) continue;
          if (m.glucose_context === 'fasting') {
            if (date) nextFasting.set(date, glucose);
          } else {
            nextPostMeal.push({
              date,
              glucose,
              mealLabel: m.meal_label,
              mealSlot: m.meal_slot,
              minutesAfterMeal: m.minutes_after_meal,
            });
          }
        }
      }
      setPostMealReadings(nextPostMeal);
      setFastingByDate(nextFasting);
      setWaistSeries(
        waistRes.error || !waistRes.data
          ? []
          : waistRes.data.map((w) => ({
              date: String(w.date).slice(0, 10),
              value: Number(w.waist_cm),
            })),
      );
      setLoading(false);
      setHasLoaded(true);
    }
    void load().catch(() => {
      if (!cancelled) {
        setLoadError(true);
        setLoading(false);
        setHasLoaded(true);
      }
    });
    return () => { cancelled = true; };
  }, [range, recordsRevision, retryKey, userId]);

  const starts = useMemo(() => periods.map((p) => p.start_date), [periods]);
  const estimate = useMemo(() => estimateCycle(periods, cycleInfo?.cycleLength, pregnancies), [periods, cycleInfo?.cycleLength, pregnancies]);
  const locate = useMemo(() => phaseLocator(starts, estimate), [starts, estimate]);

  const days = useMemo(() => {
    const symptomDates = new Set(symptomEntries.filter((e) => Object.keys(scoresFromEntry(e)).length > 0).map((e) => e.date.slice(0, 10)));
    return buildPatternDays(logs, symptomDates, locate, range);
  }, [logs, symptomEntries, locate, range]);

  const averages = useMemo(() => phaseAverages(days), [days]);
  const symptoms = useMemo(() => symptomStats(symptomEntries, days, logs), [symptomEntries, days, logs]);
  const symptomsWeekPrev = useMemo(() => {
    if (range < 14) return [];
    // slice(range-14, range-7) → 7 items ending 8 days before today
    const prevDays = days.slice(range - 14, range - 7);
    return symptomStats(symptomEntries, prevDays, logs);
  }, [symptomEntries, days, logs, range]);
  const cycles = useMemo(() => cycleBars(cyclesFromStarts(starts, pregnancies)), [starts, pregnancies]);
  const insights = useMemo(() => buildInsights(averages, symptoms, cycles), [averages, symptoms, cycles]);
  const waistInsight = useMemo(
    () => waistCycleInsight({
      today: toISODate(new Date()),
      periodStarts: starts,
      pregnancies,
      waist: waistSeries,
      medications: [],
      medLogs: [],
      symptomTotals: [],
      fastingGlucose: [],
      dailyLogs: [],
      hideNumbers,
    }),
    [starts, pregnancies, waistSeries, hideNumbers],
  );

  const hasCycle = periods.length > 0 || hasLastPeriod;
  const phaseKey: PhaseKey | null = hasCycle && cycleInfo ? (cycleInfo.phase.toLowerCase() as PhaseKey) : null;
  const busy = loading || symptomsLoading;
  const initialBusy = !hasLoaded && (busy || cycleLoading);
  const updating = hasLoaded && (busy || cycleLoading);
  const loggedDays = days.filter((d) => d.logged).length;
  const empty = !busy && !loadError && loggedDays === 0 && cycles.length === 0 && postMealReadings.length === 0 && waistSeries.length === 0;
  const fromIso = days[0]?.iso ?? toISODate(new Date());
  const toIso = days[days.length - 1]?.iso ?? toISODate(new Date());
  const topSymptom = symptoms[0]
    ? { name: symptomName(symptoms[0].key, lang), days: symptoms[0].days, topPhase: symptoms[0].topPhase }
    : null;

  return (
    <div className="flex-1 overflow-y-auto h-full relative scrollbar-hide">
      <div className="max-w-page mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 flex flex-col gap-4 sm:gap-6 pb-36 sm:pb-32">
        <header className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex flex-col gap-1">
            <h1 className="text-foreground text-2xl sm:text-[32px] font-semibold leading-tight tracking-[-0.025em] text-balance">{tx.title}</h1>
            <p className="text-muted-foreground text-base text-pretty">{tx.subtitle}</p>
          </div>
          <Segmented<Range>
            label={tx.rangeLabel}
            value={range}
            onChange={setRange}
            className="bg-card self-start md:self-auto shrink-0"
            options={RANGES.map((r) => ({ value: r, label: tx.rangeOption(r) }))}
          />
        </header>

        {initialBusy ? (
          <div className="flex flex-col gap-4 sm:gap-6" aria-busy="true">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              {[0, 1, 2].map((i) => <div key={i} className="h-28 rounded-[28px] bg-card animate-pulse" />)}
            </div>
            <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)] gap-4 sm:gap-6">
              <div className="h-[30rem] rounded-[28px] bg-card animate-pulse" />
              <div className="h-[30rem] rounded-[28px] bg-card animate-pulse" />
            </div>
          </div>
        ) : loadError && loggedDays === 0 ? (
          <section role="alert" className="bg-card rounded-[28px] p-6 sm:p-8 flex flex-col items-start gap-4">
            <span className="size-12 rounded-full bg-durazno-soft text-durazno-ink inline-flex items-center justify-center">
              <Icon name="cloud_off" size={22} />
            </span>
            <div className="flex flex-col gap-1 max-w-prose">
              <h2 className="text-foreground text-xl font-semibold">{tx.loadErrorTitle}</h2>
              <p className="text-muted-foreground text-base leading-relaxed">{tx.loadErrorBody}</p>
            </div>
            <button
              type="button"
              onClick={() => setRetryKey((k) => k + 1)}
              className="px-5 h-10 inline-flex items-center rounded-full bg-primary text-primary-foreground text-sm font-semibold"
            >
              {tx.retry}
            </button>
          </section>
        ) : empty ? (
          <section className="bg-card rounded-[28px] p-6 sm:p-8 flex flex-col items-start gap-4">
            <span className="size-12 rounded-full bg-rosa-soft text-rosa inline-flex items-center justify-center">
              <Icon name="edit_calendar" size={22} />
            </span>
            <div className="flex flex-col gap-1 max-w-prose">
              <h2 className="text-foreground text-xl font-semibold">{tx.emptyTitle}</h2>
              <p className="text-muted-foreground text-base leading-relaxed">{tx.emptyBody}</p>
            </div>
            <Link href="/log" className="px-5 h-10 inline-flex items-center rounded-full bg-primary text-primary-foreground text-sm font-semibold">
              {tx.logToday}
            </Link>
          </section>
        ) : (
          <div className={`flex flex-col gap-6 sm:gap-8 transition-opacity ${updating ? 'opacity-70' : ''}`} aria-busy={updating}>
            {partialError && (
              <p role="status" className="rounded-2xl bg-durazno-soft text-durazno-ink px-4 py-3 text-sm">
                {lang === 'es'
                  ? 'Algunos datos secundarios no se pudieron cargar sin conexión. Mostramos lo disponible.'
                  : 'Some secondary data could not load offline. Showing what is available.'}
              </p>
            )}

            <div role="region" aria-label={lang === 'es' ? 'Resumen y ciclo' : 'Summary & cycle'} className="flex flex-col gap-4 sm:gap-6">
              <SummaryCards
                tx={tx}
                lang={lang}
                range={range}
                today={phaseKey && cycleInfo ? { phase: phaseKey, cycleDay: cycleInfo.cycleDay } : null}
                avgEnergy={average(days.map((d) => d.energy))}
                recentEnergy={days.slice(-SPARK_DAYS).map((d) => d.energy)}
                topSymptom={topSymptom}
                irregular={estimate.irregular}
                hideNumbers={hideNumbers}
              />

              <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)] gap-4 sm:gap-6">
                <PhaseBarChart tx={tx} lang={lang} days={days} range={range} hideNumbers={hideNumbers} />
                <div className="flex flex-col gap-4 sm:gap-6 min-w-0 h-full">
                  <RecordInsights key={range} tx={tx} lang={lang} insights={insights} symptoms={symptoms} irregular={estimate.irregular} hideNumbers={hideNumbers} userId={userId} from={fromIso} to={toIso} />
                  {phaseKey && <PhaseTipCard tx={tx} phase={phaseKey} />}
                </div>
              </div>

              {range === 7 && <WeeklySummaryCard hideEnergy />}
            </div>

            <div role="region" aria-label={lang === 'es' ? 'Síntomas y duración' : 'Symptoms & cycle length'} className="flex flex-col gap-4 sm:gap-6">
              <PhaseAveragesCard tx={tx} lang={lang} range={range} averages={averages} hideNumbers={hideNumbers} />

              <div className="grid grid-cols-1 lg:grid-cols-2 items-start gap-4 sm:gap-6">
                <SymptomFrequencyCard key={range} tx={tx} lang={lang} symptoms={symptoms} userId={userId} from={fromIso} to={toIso} weekPrev={symptomsWeekPrev} hideNumbers={hideNumbers} />
                <CycleLengthCard tx={tx} lang={lang} cycles={cycles} irregular={estimate.irregular} hideNumbers={hideNumbers} />
              </div>

              {periods.length >= 3 && (
                <CycleOverlayCard
                  periods={periods.map((p, i) => ({ id: `${p.start_date}-${i}`, start_date: p.start_date, end_date: p.end_date }))}
                  lang={lang}
                  energyLogs={logs}
                  hideNumbers={hideNumbers}
                />
              )}
            </div>

            <div role="region" aria-label={lang === 'es' ? 'Metabolismo e historial' : 'Metabolic & history'} className="flex flex-col gap-4 sm:gap-6">
              {waistInsight && (
                <WaistCycleInsightCard
                  insight={waistInsight}
                  lang={lang}
                  href="/progress"
                  linkLabel={lang === 'es' ? 'Ver medidas en Mi progreso' : 'View measurements in My progress'}
                />
              )}

              {!hideNumbers && (
                <TrendsPostMealGlucoseCard
                  lang={lang}
                  range={range}
                  fromIso={fromIso}
                  toIso={toIso}
                  readings={postMealReadings}
                  fastingByDate={fastingByDate}
                />
              )}

              <HealthTimeline userId={userId} lang={lang} from={fromIso} to={toIso} />

              <section className="bg-card rounded-[28px] p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="flex flex-col gap-1">
                  <h2 className="text-foreground text-lg font-semibold tracking-tight">
                    {lang === 'es' ? '¿Preparando tu próxima consulta?' : 'Preparing for your next visit?'}
                  </h2>
                  <p className="text-sm text-muted-foreground text-pretty">
                    {lang === 'es'
                      ? 'Reúne tus observaciones y genera un resumen para compartir con tu profesional de salud.'
                      : 'Gather your observations and generate a summary to share with your healthcare provider.'}
                  </p>
                </div>
                <Link href="/visit" className="px-5 h-10 inline-flex items-center justify-center rounded-full bg-primary text-primary-foreground text-sm font-semibold shrink-0">
                  {lang === 'es' ? 'Ir a Mi consulta' : 'Go to My visit'}
                </Link>
              </section>
            </div>
          </div>
        )}
        {!initialBusy && !(loadError && loggedDays === 0) && empty && (
          <HealthTimeline userId={userId} lang={lang} from={fromIso} to={toIso} hideWhenEmpty />
        )}
      </div>
    </div>
  );
};

export default function TrendsPage() {
  return <AccountScope>{(userId) => userId ? <Trends userId={userId} /> : null}</AccountScope>;
}
