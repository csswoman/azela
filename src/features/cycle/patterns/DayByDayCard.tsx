import React, { useMemo, useState } from 'react';
import { Icon } from '@/components/ui/Icon';
import { card } from '@/components/ui/classes';
import { parseLocalDate } from '@/lib/cycle/cycleEngine';
import { average, type Metric, type PatternDay } from '@/lib/cycle/patterns';
import { joinedStretches, phaseRuns } from '@/lib/cycle/patternsView';
import { fmtDayValue, METRIC_MAX, qualitativeMetricValue } from './format';
import { METRIC_ICON, PHASE_STYLE, phaseVars } from './phaseStyle';
import type { Lang, PatternsText } from './patternsText';
import { useSize } from './useSize';

interface DayByDayCardProps {
  tx: PatternsText;
  lang: Lang;
  days: PatternDay[];
  metric: Metric;
  hideNumbers: boolean;
  className?: string;
}

const MIN_HEIGHT = 190;

/** A dot per logged day over the phase it fell in. Missing days leave a gap, never a zero. */
export const DayByDayCard: React.FC<DayByDayCardProps> = ({ tx, lang, days, metric, hideNumbers, className = '' }) => {
  const [box, { width, height }] = useSize<HTMLDivElement>();
  const [picked, setPicked] = useState<string | null>(null);
  const dateFmt = useMemo(() => new Intl.DateTimeFormat(lang, { day: 'numeric', month: 'short' }), [lang]);
  const date = (iso: string) => dateFmt.format(parseLocalDate(iso)).replace('.', '');

  const n = days.length;
  const max = METRIC_MAX[metric];
  const logged = days.flatMap((d, i) => (d[metric] === null ? [] : [i]));
  const pickedIndex = picked ? days.findIndex((d) => d.iso === picked) : -1;
  const at = pickedIndex >= 0 && days[pickedIndex][metric] !== null ? pickedIndex : logged[logged.length - 1] ?? n - 1;
  const mean = average(days.map((d) => d[metric]));

  const base = height - 36;
  const left = hideNumbers ? 40 : 26;
  const step = (width - left - 24) / Math.max(1, n - 1);
  const x = (i: number) => left + 12 + i * step;
  const y = (v: number) => 18 + (1 - v / max) * (height - 54);
  const radius = n >= 90 ? 4 : n <= 7 ? 9 : logged.length < 8 ? 8 : 5.5;
  const axis: [number, string][] = hideNumbers
    ? [[max, lang === 'es' ? 'Más' : 'More'], [0, lang === 'es' ? 'Menos' : 'Less']]
    : metric === 'mood' ? [[max, String(max)], [0, '0']] : [[max, String(max)], [max / 2, String(max / 2)], [0, '0']];
  const marks = [0, Math.round((n - 1) / 3), Math.round(((n - 1) * 2) / 3), n - 1];

  const valueText = (d: PatternDay) => {
    const v = d[metric];
    if (v === null) return `${tx.metrics[metric]}: ${tx.notLogged}`;
    return hideNumbers ? `${tx.metrics[metric]}: ${qualitativeMetricValue(metric, v, lang, tx).toLowerCase()}` : fmtDayValue(metric, v, lang, tx);
  };
  const dayText = (d: PatternDay, i: number) => [
    i === n - 1 ? tx.today : date(d.iso),
    d.phase ? tx.phases[d.phase].toLowerCase() : tx.noPhase.toLowerCase(),
    ...(d.cycleDay !== null && !hideNumbers ? [tx.day(d.cycleDay)] : []),
  ].join(', ');

  const pick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!logged.length || !width) return;
    const px = e.clientX - e.currentTarget.getBoundingClientRect().left;
    setPicked(days[logged.reduce((a, b) => (Math.abs(x(b) - px) < Math.abs(x(a) - px) ? b : a))].iso);
  };
  const previous = logged.filter((i) => i < at).at(-1);
  const next = logged.find((i) => i > at);
  const day = days[at];
  const nav = (index: number | undefined, icon: string, label: string) => (
    <button type="button" disabled={index === undefined} aria-label={label} onClick={() => index !== undefined && setPicked(days[index].iso)}
      className="grid size-11 shrink-0 cursor-pointer place-items-center rounded-full bg-card text-foreground transition-colors hover:bg-segmented disabled:cursor-default disabled:opacity-40"><Icon name={icon} size={20} /></button>
  );

  return (
    <section className={`${card} flex flex-col gap-4 min-w-0 ${className}`} aria-labelledby="patterns-days-title">
      <div>
        <h2 id="patterns-days-title" className="text-foreground text-xl font-semibold tracking-tight">{tx.daysTitle[metric]}</h2>
        <p className="text-muted-foreground text-sm text-pretty">{logged.length ? tx.daysSub(hideNumbers ? null : logged.length, n) : tx.daysNone}</p>
      </div>
      <div ref={box} onClick={pick} className={`relative flex-1 ${logged.length ? 'cursor-pointer' : ''}`} style={{ minHeight: MIN_HEIGHT }}>
        {width > 0 && (
          <svg aria-hidden="true" width={width} height={height} className="absolute inset-0 overflow-visible text-[13px]">
            {phaseRuns(days).map((run) => {
              const from = Math.max(left, x(run.from) - step / 2 + 1), to = Math.min(width, x(run.to) + step / 2 - 1);
              const w = Math.max(2, to - from);
              return <rect key={run.from} data-phase={run.phase ?? undefined} x={from} y="6" width={w} height={base + 4} rx={Math.min(14, w / 2)} className={run.phase ? 'fill-phase-soft' : 'fill-secondary'} />;
            })}
            {mean !== null && <path d={`M${left} ${y(mean)}H${width}`} className="stroke-muted-foreground" strokeDasharray="2 6" strokeLinecap="round" opacity=".7" />}
            {n < 90 && days.map((d, i) => d[metric] === null && <circle key={d.iso} cx={x(i)} cy={base - 2} r="2" className="fill-muted-foreground" opacity=".45" />)}
            {joinedStretches(logged).map((s) => <path key={s[0]} d={`M${s.map((i) => `${x(i)} ${y(days[i][metric]!)}`).join('L')}`} fill="none" className="stroke-muted-foreground" strokeWidth="2" strokeLinejoin="round" opacity=".55" />)}
            {logged.map((i) => (
              <g key={i} style={phaseVars(days[i].phase)}>
                {i === at && <circle cx={x(i)} cy={y(days[i][metric]!)} r={radius + 5} fill="none" className="stroke-foreground" strokeWidth="2" />}
                <circle cx={x(i)} cy={y(days[i][metric]!)} r={radius} fill="var(--c)" />
              </g>
            ))}
            {axis.map(([v, t]) => <text key={t} x={left - 8} y={y(v) + 4} textAnchor="end" className="fill-muted-foreground">{t}</text>)}
            {marks.map((i, k) => <text key={i} x={k === 3 ? width : k ? x(i) : left} y={height - 6} textAnchor={k === 3 ? 'end' : k ? 'middle' : 'start'} className="fill-muted-foreground">{k === 3 ? tx.today.toLowerCase() : date(days[i].iso)}</text>)}
          </svg>
        )}
      </div>
      {day && (
        <div data-phase={day.phase ?? undefined} className="mt-auto flex items-center gap-3 rounded-3xl bg-secondary p-2.5">
          <span aria-hidden="true" className={`grid size-11 shrink-0 place-items-center rounded-full ${day.phase ? 'bg-phase-soft text-phase' : 'bg-card text-muted-foreground'}`}><Icon name={day.phase ? PHASE_STYLE[day.phase].icon : METRIC_ICON[metric]} size={22} weight="bold" /></span>
          <p aria-live="polite" className="min-w-0 flex-1 text-[15px] leading-snug text-foreground"><b className="font-semibold">{valueText(day)}</b><span className="block text-[13px] text-muted-foreground">{dayText(day, at)}</span></p>
          {nav(previous, 'chevron_left', tx.previousEntry)}
          {nav(next, 'chevron_right', tx.nextEntry)}
        </div>
      )}
      <table className="sr-only">
        <caption>{tx.daysTitle[metric]}</caption>
        <thead><tr><th>{tx.tableDate}</th><th>{tx.tablePhase}</th><th>{tx.metrics[metric]}</th></tr></thead>
        <tbody>{logged.map((i) => <tr key={i}><td>{date(days[i].iso)}</td><td>{days[i].phase ? tx.phases[days[i].phase!] : tx.noPhase}</td><td>{valueText(days[i])}</td></tr>)}</tbody>
      </table>
    </section>
  );
};
