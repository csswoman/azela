import React from 'react';
import Link from 'next/link';
import { Icon } from '@/components/ui/Icon';
import { ProgressRing } from '@/components/ui/ProgressRing';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import { card, linkBtn } from '@/components/ui/classes';
import { average, METRICS, PHASE_KEYS, type Metric, type PatternDay, type PhaseAverages, type PhaseKey } from '@/lib/cycle/patterns';
import { petalScale } from '@/lib/cycle/patternsView';
import { METRIC_MAX, shortMetric } from './format';
import { METRIC_ICON, PHASE_STYLE, phaseVars } from './phaseStyle';
import type { Lang, PatternsText } from './patternsText';

interface PhaseFlowerCardProps {
  tx: PatternsText;
  lang: Lang;
  days: PatternDay[];
  averages: PhaseAverages;
  metric: Metric;
  onMetric: (metric: Metric) => void;
  phase: PhaseKey;
  onPhase: (phase: PhaseKey) => void;
  today: { phase: PhaseKey; cycleDay: number } | null;
  /** Cycles vary a lot, so phases are approximate. */
  irregular: boolean;
  hideNumbers: boolean;
  className?: string;
}

const PETAL = 'M0 0C-26-34-68-70-68-118C-68-160-36-180 0-180C36-180 68-160 68-118C68-70 26-34 0 0Z';
/** Where each petal's value goes, in cycle order from the top, clockwise. */
const LABEL_AT = [[200, 84], [319, 196], [200, 312], [81, 196]] as const;

/** One petal per phase, filled by its average, beside everything known about the chosen phase. */
export const PhaseFlowerCard: React.FC<PhaseFlowerCardProps> = ({
  tx, lang, days, averages, metric, onMetric, phase, onPhase, today, irregular, hideNumbers, className = '',
}) => {
  const mean = average(days.map((d) => d[metric]));
  const text = (value: number, m: Metric = metric) => shortMetric(m, value, lang, tx, hideNumbers);
  const size = hideNumbers ? 21 : 27;

  return (
    <section className={`${card} flex flex-col gap-4 min-w-0 ${className}`} aria-labelledby="patterns-flower-title">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex-[1_1_220px]">
          <h2 id="patterns-flower-title" className="text-foreground text-xl font-semibold tracking-tight">{tx.flowerTitle[metric]}</h2>
          <p className="text-muted-foreground text-sm text-pretty">{tx.flowerSub[metric]}</p>
        </div>
        <SegmentedControl<Metric> label={tx.metricLabel} value={metric} onChange={onMetric} className="max-sm:w-full"
          options={METRICS.map((m) => ({ id: m, label: tx.metrics[m] }))} />
      </div>

      <div className="grid flex-1 items-center gap-4 sm:max-md:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)] lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)] lg:gap-6">
        <svg viewBox="0 0 400 400" role="group" aria-label={tx.flowerTitle[metric]} className="block w-full max-w-[400px] mx-auto overflow-visible touch-manipulation">
          {PHASE_KEYS.map((p, i) => {
            const value = averages[p][metric].avg;
            const [x, y] = LABEL_AT[i];
            const on = p === phase;
            return (
              <g key={p} data-phase={p} style={phaseVars(p)} role="button" tabIndex={0} aria-pressed={on}
                aria-label={`${tx.phases[p]}: ${value === null ? tx.noValue : text(value)}`}
                onClick={() => onPhase(p)}
                onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onPhase(p); } }}
                className="group/petal cursor-pointer outline-none">
                <g transform={`translate(200 200) rotate(${i * 90}) translate(0 -14)`}>
                  {value === null
                    ? <path d={PETAL} fill="transparent" stroke="var(--c)" strokeWidth="1.6" strokeDasharray="3 6" strokeLinecap="round" opacity=".7" />
                    : (
                      <>
                        <path d={PETAL} className="fill-phase-soft" />
                        <path d={PETAL} fill="color-mix(in srgb, var(--c) 52%, var(--card))" style={{ transform: `scale(${petalScale(value, METRIC_MAX[metric])})` }}
                          className="transition-transform duration-500 motion-reduce:transition-none" />
                      </>
                    )}
                  <path d={PETAL} fill="none" strokeWidth="3" className={`${on ? 'stroke-[var(--c)]' : 'stroke-transparent'} group-focus-visible/petal:stroke-foreground`} />
                </g>
                <text x={x} y={y} textAnchor="middle" fontSize={size} fontWeight={600} letterSpacing="-0.02em" className={value === null ? 'fill-muted-foreground' : 'fill-foreground'}>{value === null ? '–' : text(value)}</text>
                <text x={x} y={y + 21} textAnchor="middle" fontSize="16.5" fontWeight={500} className={value === null ? 'fill-muted-foreground' : 'fill-foreground'}>{tx.phases[p]}</text>
              </g>
            );
          })}
          <circle cx="200" cy="200" r="37" className="fill-card" />
          <text x="200" y="204" textAnchor="middle" fontSize={hideNumbers ? 17 : 23} fontWeight={600} letterSpacing="-0.02em" className="fill-foreground">{mean === null ? '–' : text(mean)}</text>
          <text x="200" y="221" textAnchor="middle" fontSize="14" fontWeight={500} className="fill-muted-foreground">{tx.mean}</text>
        </svg>
        <PhasePanel tx={tx} days={days} averages={averages} phase={phase} today={today} irregular={irregular} hideNumbers={hideNumbers} text={text} />
      </div>
    </section>
  );
};

const PhasePanel: React.FC<Pick<PhaseFlowerCardProps, 'tx' | 'days' | 'averages' | 'phase' | 'today' | 'irregular' | 'hideNumbers'> & { text: (value: number, metric: Metric) => string }> = ({
  tx, days, averages, phase, today, irregular, hideNumbers, text,
}) => {
  const logged = days.filter((d) => d.logged && d.phase === phase).length;
  const isToday = today?.phase === phase;
  return (
    <div data-phase={phase} style={phaseVars(phase)} aria-live="polite" className="grid content-center gap-4 rounded-3xl bg-phase-soft p-4 sm:p-5">
      <div className="flex items-center gap-3">
        <span aria-hidden="true" className="grid size-11 shrink-0 place-items-center rounded-full bg-card text-phase"><Icon name={PHASE_STYLE[phase].icon} size={22} weight="bold" /></span>
        <div className="min-w-0">
          <h3 className="text-xl font-semibold leading-tight tracking-tight text-foreground">{tx.phases[phase]}</h3>
          <p className="text-sm text-muted-foreground">
            {isToday ? (hideNumbers ? tx.phaseToday : tx.phaseTodayDay(today.cycleDay)) : logged ? (hideNumbers ? tx.withEntries : tx.daysWithEntries(logged)) : tx.noEntriesInPhase}
          </p>
        </div>
      </div>
      <dl className="grid grid-cols-3 gap-1.5">
        {METRICS.map((m) => {
          const { avg } = averages[phase][m];
          return (
            <div key={m} className="flex flex-col-reverse items-center gap-1.5 text-center text-[13px] text-muted-foreground">
              <dt>{tx.metrics[m]}</dt>
              <dd>
                <ProgressRing value={avg ?? 0} goal={METRIC_MAX[m]} width={8} stroke="stroke-[var(--c)]" track="stroke-card" className="size-[72px] max-[379px]:size-16">
                  {avg === null
                    ? <><Icon name={METRIC_ICON[m]} size={22} /><span className="sr-only">{tx.noValue}</span></>
                    : <span className={`font-semibold tracking-tight tabular-nums text-foreground ${hideNumbers ? 'text-[13px] max-w-14' : 'text-lg'}`}>{text(avg, m)}</span>}
                </ProgressRing>
              </dd>
            </div>
          );
        })}
      </dl>
      <p className="text-[15px] leading-normal text-foreground text-pretty">{tx.phaseTips[phase]} <span className="text-sm text-muted-foreground">{tx.tipFoot}</span></p>
      {!today
        ? <Link href="/cycle-setup" className={linkBtn}><Icon name="edit_calendar" size={18} />{tx.setupCycle}</Link>
        : isToday && <p className="text-[13px] text-muted-foreground">{irregular ? tx.phaseNoteIrregular : tx.phaseNote}</p>}
    </div>
  );
};
