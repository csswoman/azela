import React, { useEffect, useMemo, useState } from 'react';
import { Icon } from '@/components/ui/Icon';
import { parseLocalDate } from '@/lib/cycle/cycleEngine';
import { average, METRICS, type Metric, type PatternDay, type PhaseKey } from '@/lib/cycle/patterns';
import { PhaseIcon } from './PhaseIcon';
import { Segmented } from './Segmented';
import { METRIC_ICON, PHASE_STYLE, phaseGradient } from './phaseStyle';
import { fmtDayValue, fmtNumber, METRIC_MAX } from './format';
import type { Lang, PatternsText } from './patternsText';

interface PhaseBarChartProps {
  tx: PatternsText;
  lang: Lang;
  days: PatternDay[];
  range: number;
}

const TICKS: Record<Metric, number[]> = { energy: [0, 5, 10], sleep: [0, 6, 12], mood: [1, 3, 5] };

/** One bar per day colored by phase, with a phase band on top, the mean line and a detail row. */
export const PhaseBarChart: React.FC<PhaseBarChartProps> = ({ tx, lang, days, range }) => {
  const [metric, setMetric] = useState<Metric>('energy');
  const [picked, setPicked] = useState<string | null>(null);
  const dateFmt = useMemo(() => new Intl.DateTimeFormat(lang, { day: 'numeric', month: 'short' }), [lang]);

  const max = METRIC_MAX[metric];
  const lastWithValue = useMemo(() => [...days].reverse().find((d) => d[metric] !== null)?.iso ?? null, [days, metric]);
  // Start on the most recent day with a value; reset when the data or metric changes.
  useEffect(() => { setPicked(lastWithValue); }, [lastWithValue]);

  const mean = average(days.map((d) => d[metric]));
  const pickedDay = days.find((d) => d.iso === picked) ?? null;

  const runs = days.reduce<{ phase: PhaseKey | null; len: number }[]>((acc, d) => {
    const last = acc[acc.length - 1];
    if (last && last.phase === d.phase) last.len += 1; else acc.push({ phase: d.phase, len: 1 });
    return acc;
  }, []);

  const pct = (v: number) => `${Math.min(100, Math.max(0, (v / max) * 100))}%`;
  const gap = range >= 90 ? 2 : range >= 30 ? 6 : 12;

  return (
    <section className="bg-card rounded-[28px] p-5 sm:p-7 flex flex-col gap-5 min-w-0" aria-labelledby="patterns-chart-title">
      <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
        <div className="min-w-0">
          <h2 id="patterns-chart-title" className="text-foreground text-xl font-semibold tracking-tight">{tx.chartTitle[metric]}</h2>
          <p className="text-muted-foreground text-sm text-pretty">{tx.chartSub}</p>
        </div>
        <Segmented<Metric>
          label={tx.metricLabel}
          value={metric}
          onChange={setMetric}
          className="bg-segmented self-start shrink-0"
          options={METRICS.map((m) => ({ value: m, label: tx.metrics[m], icon: METRIC_ICON[m] }))}
        />
      </div>

      <div className="flex gap-1.5 min-w-0" aria-hidden="true">
        {runs.map((run, i) => (
          <div
            key={i}
            data-phase={run.phase ?? undefined}
            style={{ flexGrow: run.len, flexBasis: 0 }}
            className={`min-w-0 h-8 rounded-full flex items-center gap-1.5 px-3 text-sm font-semibold truncate ${run.phase ? 'bg-phase-soft' : ''}`}
          >
            {run.phase && run.len >= Math.max(3, range / 12) && (
              <>
                <Icon name={PHASE_STYLE[run.phase].icon} size={14} className="shrink-0" style={{ color: 'var(--phase)' }} />
                <span className="truncate" style={{ color: 'var(--phase)' }}>{tx.phases[run.phase]}</span>
              </>
            )}
          </div>
        ))}
      </div>

      <div className="relative h-60 sm:h-72 pl-8" aria-hidden="true">
        <div className="absolute left-0 top-0 bottom-0 w-6">
          {TICKS[metric].map((t) => (
            <span key={t} className="absolute right-0 translate-y-1/2 text-xs text-text-tertiary tabular-nums" style={{ bottom: pct(t) }}>{t}</span>
          ))}
        </div>
        <div className="relative h-full">
          {TICKS[metric].map((t) => (
            <div key={t} className="absolute inset-x-0 border-t border-border-separator" style={{ bottom: pct(t) }} />
          ))}
          {mean !== null && (
            <div className="absolute inset-x-0 border-t border-dashed border-rosa z-10 pointer-events-none" style={{ bottom: pct(mean) }}>
              <span className="absolute right-0 -top-5 text-xs font-semibold text-vino bg-card/80 rounded px-1">{tx.mean} {fmtNumber(mean, lang)}</span>
            </div>
          )}
          <div className="absolute inset-0 flex items-end" style={{ gap }}>
            {days.map((d) => {
              const v = d[metric];
              const active = d.iso === picked;
              return (
                <div
                  key={d.iso}
                  onClick={() => setPicked(d.iso)}
                  onPointerEnter={(e) => { if (e.pointerType === 'mouse' && v !== null) setPicked(d.iso); }}
                  className="flex-1 h-full flex items-end justify-center min-w-0 cursor-pointer"
                >
                  {v !== null ? (
                    <div
                      className={`w-full max-w-14 rounded-t-[10px] rounded-b-[4px] transition-[opacity,box-shadow] ${active ? 'ring-2 ring-foreground ring-offset-2 ring-offset-card' : ''} ${picked && !active ? 'opacity-80' : ''}`}
                      style={{
                        height: pct(Math.max(v, max * 0.04)),
                        backgroundImage: d.phase ? phaseGradient(d.phase) : 'linear-gradient(var(--border-empty), var(--border-empty))',
                      }}
                    />
                  ) : (
                    <div className="w-full max-w-14 h-1.5 rounded-full bg-segmented" />
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </div>
      <div className="flex justify-between pl-8 -mt-2 text-xs text-muted-foreground" aria-hidden="true">
        <span>{dateFmt.format(parseLocalDate(days[0].iso))}</span>
        <span>{dateFmt.format(parseLocalDate(days[days.length - 1].iso))}</span>
      </div>

      <div className="rounded-2xl bg-secondary px-4 py-3 min-h-14 flex flex-wrap items-center justify-between gap-x-4 gap-y-1" aria-live="polite">
        {pickedDay ? (
          <>
            <p className="flex items-center gap-3 text-sm sm:text-base text-foreground min-w-0">
              {pickedDay.phase && <PhaseIcon phase={pickedDay.phase} size={32} />}
              <span>
                <strong className="font-semibold">{dateFmt.format(parseLocalDate(pickedDay.iso))}</strong>
                {' · '}{pickedDay.phase ? tx.phases[pickedDay.phase] : tx.noPhase}
                {pickedDay.cycleDay !== null && <>{' · '}{tx.cycleDay(pickedDay.cycleDay)}</>}
              </span>
            </p>
            <p className="text-sm sm:text-base font-semibold text-foreground tabular-nums">
              {pickedDay[metric] !== null ? fmtDayValue(metric, pickedDay[metric] as number, lang, tx) : `${tx.metrics[metric]}: ${tx.notLogged}`}
            </p>
          </>
        ) : (
          <p className="text-sm text-muted-foreground">{tx.pickDay}</p>
        )}
      </div>

      <table className="sr-only">
        <caption>{tx.chartTitle[metric]}</caption>
        <thead><tr><th>{tx.tableDate}</th><th>{tx.tablePhase}</th><th>{tx.metrics[metric]}</th></tr></thead>
        <tbody>
          {days.filter((d) => d[metric] !== null).map((d) => (
            <tr key={d.iso}>
              <td>{dateFmt.format(parseLocalDate(d.iso))}</td>
              <td>{d.phase ? tx.phases[d.phase] : tx.noPhase}</td>
              <td>{fmtDayValue(metric, d[metric] as number, lang, tx)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
};
