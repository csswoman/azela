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
  buildInsights, buildPatternDays, cycleBars, phaseAverages, phaseLocator, symptomStats, type Metric, type PhaseKey,
} from '@/lib/cycle/patterns';
import { cycleIntervals } from '@/lib/cycle/patternsView';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import { card, primaryBtn } from '@/components/ui/classes';
import { PATTERNS_TEXT } from './patterns/patternsText';
import { PhaseFlowerCard } from './patterns/PhaseFlowerCard';
import { DayByDayCard } from './patterns/DayByDayCard';
import { SymptomBubblesCard } from './patterns/SymptomBubblesCard';
import { RecordInsights } from './patterns/RecordInsights';
import { CyclesTab } from './patterns/CyclesTab';
import { ChangesTab } from './patterns/ChangesTab';

type Range = 7 | 30 | 90;
const RANGES: Range[] = [7, 30, 90];
/** Everything is loaded once for the widest view, so changing the range is immediate. */
const LOADED_DAYS = 90;
/** Energy goes further back, to draw more than one long cycle. */
const LOG_DAYS = 200;

const TABS = ['phase', 'cycles', 'changes'] as const;
type Tab = (typeof TABS)[number];
/** Links from other views point at a tab or at the weekly summary. */
const HASHES: Record<string, Tab> = { '#phase': 'phase', '#weekly-summary': 'phase', '#cycles': 'cycles', '#changes': 'changes' };

interface PeriodRow { start_date: string; end_date: string | null }

/** "Patrones": how energy, sleep, mood and symptoms change across the cycle. */
const Trends: React.FC<{ userId: string }> = ({ userId }) => {
  const recordsRevision = useRecordsRevision();
  const { cycleInfo, loading: cycleLoading } = useCycleInfo();
  const { language } = useLanguage();
  const lang = language === 'es' ? 'es' : 'en';
  const tx = PATTERNS_TEXT[lang];

  const [tab, setTab] = useState<Tab>('phase');
  const [range, setRange] = useState<Range>(30);
  const [metric, setMetric] = useState<Metric>('energy');
  const [pickedPhase, setPickedPhase] = useState<PhaseKey | null>(null);
  const [toSummary, setToSummary] = useState(false);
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
  const { entries: symptomEntries, loading: symptomsLoading } = usePMOSSymptoms(LOADED_DAYS);
  const { pregnancies } = usePregnancies();
  const { hideNumbers } = useDisplayPrefs();

  useEffect(() => {
    let cancelled = false;
    async function load() {
      setLoading(true);
      setLoadError(false);
      setPartialError(false);
      const since = addDays(new Date(), -(LOG_DAYS - 1));
      const glucoseSince = addDays(new Date(), -(LOADED_DAYS - 1));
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
  }, [recordsRevision, retryKey, userId]);

  const starts = useMemo(() => periods.map((p) => p.start_date), [periods]);
  const estimate = useMemo(() => estimateCycle(periods, cycleInfo?.cycleLength, pregnancies), [periods, cycleInfo?.cycleLength, pregnancies]);
  const locate = useMemo(() => phaseLocator(starts, estimate), [starts, estimate]);

  const days = useMemo(() => {
    const symptomDates = new Set(symptomEntries.filter((e) => Object.keys(scoresFromEntry(e)).length > 0).map((e) => e.date.slice(0, 10)));
    return buildPatternDays(logs, symptomDates, locate, range);
  }, [logs, symptomEntries, locate, range]);

  const averages = useMemo(() => phaseAverages(days), [days]);
  const symptoms = useMemo(() => symptomStats(symptomEntries, days, logs), [symptomEntries, days, logs]);
  // The last week against the one before; a seven-day range has nothing to compare with.
  const [week, weekPrev] = useMemo(() => (range < 14 ? [[], []]
    : [symptomStats(symptomEntries, days.slice(-7), logs), symptomStats(symptomEntries, days.slice(-14, -7), logs)]), [symptomEntries, days, logs, range]);
  const cycles = useMemo(() => cycleBars(cyclesFromStarts(starts, pregnancies)), [starts, pregnancies]);
  const intervals = useMemo(() => cycleIntervals(periods, pregnancies), [periods, pregnancies]);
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
  const today = phaseKey && cycleInfo ? { phase: phaseKey, cycleDay: cycleInfo.cycleDay } : null;

  useEffect(() => {
    const follow = () => {
      const target = HASHES[window.location.hash];
      if (!target) return;
      setTab(target);
      if (window.location.hash === '#weekly-summary') { setRange(7); setToSummary(true); }
    };
    follow();
    window.addEventListener('hashchange', follow);
    return () => window.removeEventListener('hashchange', follow);
  }, []);
  useEffect(() => {
    if (!toSummary || initialBusy) return;
    document.getElementById('weekly-summary')?.scrollIntoView({ block: 'start' });
    setToSummary(false);
  }, [toSummary, initialBusy]);

  const goTab = (next: Tab) => {
    setTab(next);
    window.history.replaceState(window.history.state, '', `${window.location.pathname}${window.location.search}${next === 'phase' ? '' : `#${next}`}`);
  };
  const onTabKey = (e: React.KeyboardEvent) => {
    const step = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
    if (!step) return;
    e.preventDefault();
    const next = TABS[(TABS.indexOf(tab) + step + TABS.length) % TABS.length];
    goTab(next);
    document.getElementById(`patterns-tab-${next}`)?.focus();
  };

  const phaseTab = (
    <div className="flex flex-col gap-4">
      <div className="grid gap-4 lg:grid-cols-12">
        <PhaseFlowerCard tx={tx} lang={lang} days={days} averages={averages} metric={metric} onMetric={setMetric} phase={pickedPhase ?? phaseKey ?? 'menstrual'} onPhase={setPickedPhase}
          today={today} irregular={estimate.irregular} hideNumbers={hideNumbers} className="lg:col-span-12 min-[1340px]:col-span-8" />
        <SymptomBubblesCard key={range} tx={tx} lang={lang} symptoms={symptoms} week={week} weekPrev={weekPrev} userId={userId} from={fromIso} to={toIso} range={range} hideNumbers={hideNumbers}
          className="lg:col-span-6 min-[1340px]:col-span-4" />
        <DayByDayCard tx={tx} lang={lang} days={days} metric={metric} hideNumbers={hideNumbers} className="lg:col-span-12 lg:max-[1339px]:order-1 min-[1340px]:col-span-8" />
        <RecordInsights tx={tx} lang={lang} insights={insights} symptoms={symptoms} cycles={cycles} onCycles={() => goTab('cycles')} irregular={estimate.irregular} hideNumbers={hideNumbers} userId={userId} from={fromIso} to={toIso}
          className="lg:col-span-6 min-[1340px]:col-span-4" />
      </div>
      {range === 7 && <WeeklySummaryCard hideEnergy />}
      {!hideNumbers && <TrendsPostMealGlucoseCard lang={lang} range={range} fromIso={fromIso} toIso={toIso} readings={postMealReadings} fastingByDate={fastingByDate} />}
    </div>
  );
  const emptyCard = (
    <section className={`${card} flex flex-col items-center gap-3 py-12 text-center`}>
      <span aria-hidden="true" className="grid size-14 place-items-center rounded-full bg-rosa-soft text-vino"><Icon name="edit_calendar" size={26} /></span>
      <h2 className="text-xl font-semibold tracking-tight text-foreground">{tx.emptyTitle}</h2>
      <p className="max-w-prose text-base text-muted-foreground text-pretty">{tx.emptyBody}</p>
      <Link href="/log" className={primaryBtn}>{tx.logToday}</Link>
    </section>
  );
  const cyclesTab = (
    <div className="flex flex-col gap-4">
      <CyclesTab key={intervals[intervals.length - 1]?.start ?? 'none'} tx={tx} lang={lang} cycles={intervals} logs={logs} irregular={estimate.irregular} hideNumbers={hideNumbers} userId={userId} />
      {waistInsight && (
        <WaistCycleInsightCard insight={waistInsight} lang={lang} href="/progress" linkLabel={tx.seeWaist}
          waist={hideNumbers ? [] : waistSeries.map((w) => w.value)} cycles={hideNumbers ? [] : cycles.map((c) => c.length)} />
      )}
    </div>
  );

  return (
    <div className="flex-1 overflow-y-auto h-full relative scrollbar-hide">
      <div className="max-w-page mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 flex flex-col gap-4 pb-36 sm:pb-32">
        <header className="flex flex-col gap-4">
          <div className="flex items-center justify-between gap-4">
            <h1 className="text-foreground text-2xl sm:text-[32px] font-semibold leading-tight tracking-[-0.025em]">{tx.title}</h1>
            <Link href="/visit" className="inline-flex min-h-11 items-center gap-2 rounded-full bg-card px-5 text-sm font-semibold text-foreground whitespace-nowrap transition-colors hover:bg-segmented"><Icon name="stethoscope" size={20} />{tx.visit}</Link>
          </div>
          <div className="flex flex-col gap-2.5 lg:flex-row lg:items-center lg:justify-between">
            <div role="tablist" aria-label={tx.title} onKeyDown={onTabKey} className="grid grid-cols-3 gap-0.5 rounded-full bg-segmented p-1 lg:min-w-[380px]">
              {TABS.map((t) => (
                <button key={t} id={`patterns-tab-${t}`} type="button" role="tab" aria-selected={tab === t} aria-controls="patterns-panel" tabIndex={tab === t ? 0 : -1} onClick={() => goTab(t)}
                  className={`min-h-11 cursor-pointer rounded-full px-3 text-[15px] whitespace-nowrap transition-colors ${tab === t ? 'bg-foreground font-semibold text-background' : 'font-medium text-foreground hover:bg-card/60'}`}>{tx.tabs[t]}</button>
              ))}
            </div>
            {tab !== 'cycles' && (
              <SegmentedControl label={tx.rangeLabel} value={String(range)} onChange={(v) => setRange(Number(v) as Range)} options={RANGES.map((r) => ({ id: String(r), label: tx.rangeOption(r) }))} />
            )}
          </div>
        </header>

        <div id="patterns-panel" role="tabpanel" aria-labelledby={`patterns-tab-${tab}`} aria-busy={initialBusy || updating} className={`flex flex-col gap-4 transition-opacity ${updating ? 'opacity-70' : ''}`}>
          {tab === 'changes' ? <ChangesTab tx={tx} lang={lang} userId={userId} days={days} ranges={RANGES} onRange={(r) => setRange(r as Range)} />
            : initialBusy ? (
              <div className="grid gap-4 lg:grid-cols-12">
                <div className="h-[30rem] animate-pulse rounded-card bg-card lg:col-span-8" />
                <div className="h-[30rem] animate-pulse rounded-card bg-card lg:col-span-4" />
              </div>
            ) : loadError && loggedDays === 0 ? (
              <section role="alert" className={`${card} flex flex-col items-center gap-3 py-12 text-center`}>
                <span aria-hidden="true" className="grid size-14 place-items-center rounded-full bg-durazno-soft text-durazno-ink"><Icon name="cloud_off" size={26} /></span>
                <h2 className="text-xl font-semibold tracking-tight text-foreground">{tx.loadErrorTitle}</h2>
                <p className="max-w-prose text-base text-muted-foreground text-pretty">{tx.loadErrorBody}</p>
                <button type="button" onClick={() => setRetryKey((k) => k + 1)} className={primaryBtn}>{tx.retry}</button>
              </section>
            ) : (
              <>
                {partialError && <p role="status" className="rounded-2xl bg-durazno-soft px-4 py-3 text-sm text-durazno-ink">{tx.partialData}</p>}
                {tab === 'cycles' ? cyclesTab : empty ? emptyCard : phaseTab}
              </>
            )}
        </div>
      </div>
    </div>
  );
};

export default function TrendsPage() {
  return <AccountScope>{(userId) => userId ? <Trends userId={userId} /> : null}</AccountScope>;
}
