'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { useLabResults } from '@/hooks/useLabResults';
import type { CycleSign } from '@/lib/cycle/fertilitySigns';
import { analyzeCycles, cycleHealthFlags, cycleVariabilityTrend, type CycleFlag } from '@/lib/cycle/cycleAnalysis';
import type { CycleEstimate } from '@/lib/cycle/cycleEngine';
import type { LifeEvent } from '@/lib/cycle/lifeEvents';
import { cycleIntervals, type CycleInterval } from '@/lib/cycle/patternsView';
import type { Pregnancy } from '@/lib/cycle/pregnancy';
import LastCycleSummaryCard from '../LastCycleSummaryCard';
import { LifeEventsCard } from '../LifeEventsCard';
import { PerimenopauseCard } from '../PerimenopauseCard';
import PremenstrualPatternCard from '../PremenstrualPatternCard';
import { CompareCard } from './CompareCard';
import { ConsultCard, IronCard } from './ConsultCards';
import { JumpsCard } from './JumpsCard';
import { LengthsCard } from './LengthsCard';
import type { Period } from './PeriodListDialog';
import type { Lang } from './shared';

const MAX_CYCLES = 6;
const GAP_FLAGS: CycleFlag[] = ['noPeriod90', 'fewPeriodsYear', 'longCycles'];

interface Props {
  lang: Lang;
  periods: Period[];
  signs: CycleSign[];
  pregnancies: Pregnancy[];
  estimate: CycleEstimate;
  latestStart: string;
  currentDay: number;
  /** Long gaps have a known cause (breastfeeding, contraception, menopause): skip the gap alerts. */
  expectsLongGaps: boolean;
  onQuestionsAdded: () => void;
  onSeeAll: () => void;
  onAddMissing: (cycle: CycleInterval) => void;
}

/** "Mis ciclos": what the finished cycles say, one card per question. */
export const HistoryTab: React.FC<Props> = ({ lang, periods, signs, pregnancies, estimate, latestStart, currentDay, expectsLongGaps, onQuestionsAdded, onSeeAll, onAddMissing }) => {
  const { results } = useLabResults();
  const ferritin = useMemo(() => results.filter((r) => r.marker === 'ferritin').at(-1) ?? null, [results]);
  // Day-based flags update when the day changes.
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const id = setInterval(() => setNow((prev) => { const d = new Date(); return d.toDateString() === prev.toDateString() ? prev : d; }), 60_000);
    return () => clearInterval(id);
  }, []);
  const cycles = useMemo(() => cycleIntervals(periods, pregnancies, MAX_CYCLES), [periods, pregnancies]);
  const analysis = useMemo(() => analyzeCycles(periods, now, pregnancies), [periods, now, pregnancies]);
  const variability = useMemo(() => cycleVariabilityTrend(analysis.cycles), [analysis.cycles]);
  const flags = useMemo(
    () => cycleHealthFlags(periods, now, signs, pregnancies).filter((f) => !expectsLongGaps || !GAP_FLAGS.includes(f)),
    [periods, now, signs, pregnancies, expectsLongGaps],
  );
  const starts = useMemo(() => periods.map((p) => p.start_date), [periods]);
  const [events, setEvents] = useState<LifeEvent[]>([]);
  const [chosen, setChosen] = useState<string | null>(null);
  const picked = chosen && (chosen === latestStart || cycles.some((c) => c.start === chosen)) ? chosen : cycles.at(-1)?.start ?? latestStart;

  const jumps = variability.steps.length >= 2;
  const compare = cycles.length >= 2;
  const repeats = periods.length >= 2;
  const iron = ferritin !== null || flags.includes('longBleeding') || flags.includes('heavyBleeding');
  return (
    <div className="grid grid-cols-1 gap-3 sm:gap-4 lg:grid-cols-12">
      <LengthsCard className={jumps ? 'lg:col-span-8' : 'lg:col-span-12'} lang={lang} cycles={cycles} open={{ start: latestStart, day: currentDay }} analysis={analysis} usualLength={estimate.cycleLength}
        events={events} picked={picked} onPick={setChosen} periodCount={periods.length} onSeeAll={onSeeAll} />
      {jumps && <JumpsCard className="lg:col-span-4" lang={lang} variability={variability} />}
      <div className="lg:col-span-12">
        <LastCycleSummaryCard periods={periods} signs={signs} pregnancies={pregnancies} cycles={cycles} picked={picked} onPick={setChosen} onAddMissing={onAddMissing} lang={lang} />
      </div>
      {compare && <CompareCard className="lg:col-span-7" lang={lang} cycles={cycles} />}
      <LifeEventsCard className={compare ? 'lg:col-span-5' : 'lg:col-span-12'} lang={lang} onEventsChange={setEvents} />
      {flags.length > 0 && <ConsultCard className={iron ? 'lg:col-span-6' : 'lg:col-span-12'} flags={flags} lengths={analysis.cycles} periods={periods} onQuestionsAdded={onQuestionsAdded} />}
      {iron && <IronCard className={flags.length > 0 ? 'lg:col-span-6' : 'lg:col-span-12'} periods={periods} signs={signs} ferritin={ferritin} />}
      {repeats && <div className="empty:hidden lg:col-span-12"><PremenstrualPatternCard periodStarts={starts} lang={lang} /></div>}
      <div className="lg:col-span-12"><PerimenopauseCard cycleLengthsDays={estimate.lengths} lang={lang} /></div>
    </div>
  );
};
