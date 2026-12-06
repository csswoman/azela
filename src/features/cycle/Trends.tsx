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
import { useLanguage } from '@/i18n/LanguageContext';
import { AccountScope } from '@/components/AccountScope';
import { WeeklySummaryCard } from '@/features/dashboard/components/WeeklySummaryCard';
import { Icon } from '@/components/ui/Icon';
import type { DailyLog } from '@/types';
import { addDays, cyclesFromStarts, estimateCycle, toISODate } from '@/lib/cycle/cycleEngine';
import {
  average, bestEnergyPhase, buildInsights, buildPatternDays, cycleBars, phaseAverages, phaseLocator, symptomStats,
  type PhaseKey,
} from '@/lib/cycle/patterns';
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
  const [hasLastPeriod, setHasLastPeriod] = useState(false);
  const [loading, setLoading] = useState(true);
  const [hasLoaded, setHasLoaded] = useState(false);
  const [loadError, setLoadError] = useState(false);
  const [retryKey, setRetryKey] = useState(0);
  const { entries: symptomEntries, loading: symptomsLoading } = usePMOSSymptoms(range);
  const { pregnancies } = usePregnancies();

  useEffect(() => {
    let cancelled = false;
    async function load() {
      setLoading(true);
      setLoadError(false);
      const since = addDays(new Date(), -(range - 1));
      const [logsRes, periodsRes, configRes] = await Promise.all([
        readDailyLogs(userId, toISODate(since), toISODate(new Date())),
        supabase.from('periods').select('start_date,end_date').eq('user_id', userId).order('start_date', { ascending: true }),
        supabase.from('cycle_config').select('last_period_start').eq('user_id', userId).maybeSingle(),
      ]);
      if (cancelled) return;
      const loadedLogs = (logsRes.data as DailyLog[]) ?? [];
      if (logsRes.error && loadedLogs.length === 0) {
        setLoadError(true);
      }
      setLogs(loadedLogs);
      if (!periodsRes.error) setPeriods((periodsRes.data as PeriodRow[]) ?? []);
      if (!configRes.error) setHasLastPeriod(Boolean(configRes.data?.last_period_start));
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
    // Prev week = days at positions range-14 to range-8 (0-indexed), i.e. the 7 days before the last 7
    const prevDays = days.slice(range - 14, range - 7);
    return symptomStats(symptomEntries, prevDays, logs);
  }, [symptomEntries, days, logs, range]);
  const cycles = useMemo(() => cycleBars(cyclesFromStarts(starts, pregnancies)), [starts, pregnancies]);
  const insights = useMemo(() => buildInsights(averages, symptoms, cycles), [averages, symptoms, cycles]);

  const hasCycle = periods.length > 0 || hasLastPeriod;
  const phaseKey: PhaseKey | null = hasCycle && cycleInfo ? (cycleInfo.phase.toLowerCase() as PhaseKey) : null;
  const busy = loading || symptomsLoading;
  const initialBusy = !hasLoaded && (busy || cycleLoading);
  const updating = hasLoaded && (busy || cycleLoading);
  const loggedDays = days.filter((d) => d.logged).length;
  const empty = !busy && !loadError && loggedDays === 0;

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
            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
              {[0, 1, 2, 3].map((i) => <div key={i} className="h-28 rounded-[28px] bg-card animate-pulse" />)}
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
          <div className={`flex flex-col gap-4 sm:gap-6 transition-opacity ${updating ? 'opacity-70' : ''}`} aria-busy={updating}>
            <SummaryCards
              tx={tx}
              lang={lang}
              range={range}
              today={phaseKey && cycleInfo ? { phase: phaseKey, cycleDay: cycleInfo.cycleDay } : null}
              avgEnergy={average(days.map((d) => d.energy))}
              recentEnergy={days.slice(-SPARK_DAYS).map((d) => d.energy)}
              best={bestEnergyPhase(averages)}
              loggedDays={loggedDays}
              irregular={estimate.irregular}
            />

            {range !== 7 && <WeeklySummaryCard />}

            <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)] gap-4 sm:gap-6">
              <PhaseBarChart tx={tx} lang={lang} days={days} range={range} />
              <div className="flex flex-col gap-4 sm:gap-6 min-w-0 h-full">
                <RecordInsights tx={tx} lang={lang} insights={insights} irregular={estimate.irregular} userId={userId} from={days[0]?.iso} to={days[days.length - 1]?.iso} />
                {phaseKey && <PhaseTipCard tx={tx} phase={phaseKey} />}
              </div>
            </div>

            <PhaseAveragesCard tx={tx} lang={lang} range={range} averages={averages} />

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 sm:gap-6">
              <SymptomFrequencyCard key={range} tx={tx} lang={lang} symptoms={symptoms} userId={userId} from={days[0].iso} to={days[days.length - 1].iso} weekPrev={symptomsWeekPrev} />
              <CycleLengthCard tx={tx} lang={lang} cycles={cycles} irregular={estimate.irregular} />
            </div>
          </div>
        )}
        {!initialBusy && !(loadError && loggedDays === 0) && (
          <HealthTimeline userId={userId} lang={lang} from={days[0].iso} to={days[days.length - 1].iso} />
        )}
      </div>
    </div>
  );
};

export default function TrendsPage() {
  return <AccountScope>{(userId) => userId ? <Trends userId={userId} /> : null}</AccountScope>;
}
