'use client';
import { useRecordsRevision } from '@/hooks/useRecordsRevision';
import { readDailyLogs } from '@/lib/sync/readRecords';
import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { supabase } from '@/lib/supabase';
import { useCycleInfo } from '@/hooks/useCycleInfo';
import { usePMOSSymptoms } from '@/hooks/usePMOSSymptoms';
import { usePregnancies } from '@/hooks/usePregnancies';
import { useLanguage } from '@/i18n/LanguageContext';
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
import { CycleLengthCard } from './patterns/CycleLengthCard';

type Range = 7 | 30 | 90;
const RANGES: Range[] = [7, 30, 90];
const SPARK_DAYS = 8;

interface PeriodRow { start_date: string; end_date: string | null }

/** "Mis patrones": how energy, sleep, mood and symptoms change across the cycle. */
const Trends: React.FC = () => {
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
  const { entries: symptomEntries, loading: symptomsLoading } = usePMOSSymptoms(range);
  const { pregnancies } = usePregnancies();

  useEffect(() => {
    let cancelled = false;
    async function load() {
      setLoading(true);
      const { data: { session } } = await supabase.auth.getSession();
      const user = session?.user;
      if (!user) { if (!cancelled) setLoading(false); return; }
      const since = addDays(new Date(), -(range - 1));
      const [logsRes, periodsRes, configRes] = await Promise.all([
        readDailyLogs(user.id, toISODate(since), toISODate(new Date())),
        supabase.from('periods').select('start_date,end_date').eq('user_id', user.id).order('start_date', { ascending: true }),
        supabase.from('cycle_config').select('last_period_start').eq('user_id', user.id).maybeSingle(),
      ]);
      if (cancelled) return;
      setLogs((logsRes.data as DailyLog[]) ?? []);
      if (!periodsRes.error) setPeriods((periodsRes.data as PeriodRow[]) ?? []);
      if (!configRes.error) setHasLastPeriod(Boolean(configRes.data?.last_period_start));
      setLoading(false);
    }
    void load().catch(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [range, recordsRevision]);

  const starts = useMemo(() => periods.map((p) => p.start_date), [periods]);
  const estimate = useMemo(() => estimateCycle(periods, cycleInfo?.cycleLength, pregnancies), [periods, cycleInfo?.cycleLength, pregnancies]);
  const locate = useMemo(() => phaseLocator(starts, estimate), [starts, estimate]);

  const days = useMemo(() => {
    const symptomDates = new Set(symptomEntries.filter((e) => Object.values(e.symptom_scores ?? {}).some((v) => v)).map((e) => e.date.slice(0, 10)));
    return buildPatternDays(logs, symptomDates, locate, range);
  }, [logs, symptomEntries, locate, range]);

  const averages = useMemo(() => phaseAverages(days), [days]);
  const symptoms = useMemo(() => symptomStats(symptomEntries, days, logs), [symptomEntries, days, logs]);
  const cycles = useMemo(() => cycleBars(cyclesFromStarts(starts, pregnancies)), [starts, pregnancies]);
  const insights = useMemo(() => buildInsights(averages, symptoms, cycles), [averages, symptoms, cycles]);

  const hasCycle = periods.length > 0 || hasLastPeriod;
  const phaseKey: PhaseKey | null = hasCycle && cycleInfo ? (cycleInfo.phase.toLowerCase() as PhaseKey) : null;
  const busy = loading || symptomsLoading;
  const loggedDays = days.filter((d) => d.logged).length;
  const empty = !busy && loggedDays === 0;

  return (
    <div className="flex-1 overflow-y-auto h-full relative scrollbar-hide">
      <div className="max-w-page mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 flex flex-col gap-4 sm:gap-6 pb-32">
        <header className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex flex-col gap-1">
            <h1 className="text-foreground text-3xl md:text-4xl font-semibold leading-tight tracking-tight text-balance">{tx.title}</h1>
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

        {busy || cycleLoading ? (
          <div className="flex flex-col gap-4 sm:gap-6" aria-busy="true">
            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
              {[0, 1, 2, 3].map((i) => <div key={i} className="h-28 rounded-[28px] bg-card animate-pulse" />)}
            </div>
            <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)] gap-4 sm:gap-6">
              <div className="h-[30rem] rounded-[28px] bg-card animate-pulse" />
              <div className="h-[30rem] rounded-[28px] bg-card animate-pulse" />
            </div>
          </div>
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
          <>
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

            <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)] gap-4 sm:gap-6 items-start">
              <PhaseBarChart tx={tx} lang={lang} days={days} range={range} />
              <div className="flex flex-col gap-4 sm:gap-6 min-w-0">
                <RecordInsights tx={tx} lang={lang} insights={insights} irregular={estimate.irregular} />
                {phaseKey && <PhaseTipCard tx={tx} phase={phaseKey} />}
              </div>
            </div>

            <PhaseAveragesCard tx={tx} lang={lang} range={range} averages={averages} />

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 sm:gap-6 items-start">
              <SymptomFrequencyCard tx={tx} lang={lang} symptoms={symptoms} />
              <CycleLengthCard tx={tx} lang={lang} cycles={cycles} irregular={estimate.irregular} />
            </div>
          </>
        )}
      </div>
    </div>
  );
};

export default Trends;
