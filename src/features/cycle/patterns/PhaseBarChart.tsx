import React, { useEffect, useMemo, useState } from 'react';
import { Icon } from '@/components/ui/Icon';
import { parseLocalDate } from '@/lib/cycle/cycleEngine';
import { average, METRICS, PHASE_KEYS, type Metric, type PatternDay, type PhaseKey } from '@/lib/cycle/patterns';
import { PhaseIcon } from './PhaseIcon';
import { Segmented } from './Segmented';
import { METRIC_ICON, PHASE_STYLE, phaseFill } from './phaseStyle';
import { fmtDayValue, fmtNumber, METRIC_MAX } from './format';
import type { Lang, PatternsText } from './patternsText';

interface PhaseBarChartProps {
  tx: PatternsText;
  lang: Lang;
  days: PatternDay[];
  range: number;
  hideNumbers?: boolean;
}

const TICKS: Record<Metric, number[]> = { energy: [0, 5, 10], sleep: [0, 6, 12], mood: [1, 3, 5] };

function qualitativeMetricValue(metric: Metric, value: number, lang: Lang, tx: PatternsText): string {
  if (metric === 'mood') return tx.moodNames[Math.round(value) - 1] ?? '';
  if (metric === 'energy') {
    if (value >= 7) return lang === 'es' ? 'Alta' : 'High';
    if (value >= 4) return lang === 'es' ? 'Media' : 'Moderate';
    return lang === 'es' ? 'Baja' : 'Low';
  }
  if (value >= 7.5) return lang === 'es' ? 'Descanso alto' : 'High rest';
  if (value >= 6) return lang === 'es' ? 'Descanso medio' : 'Moderate rest';
  return lang === 'es' ? 'Descanso bajo' : 'Low rest';
}

/** One bar per day colored by phase, with a phase band on top, the mean line and a detail row. */
export const PhaseBarChart: React.FC<PhaseBarChartProps> = ({ tx, lang, days, range, hideNumbers = false }) => {
  const [metric, setMetric] = useState<Metric>('energy');
  const [picked, setPicked] = useState<string | null>(null);
  const dateFmt = useMemo(() => new Intl.DateTimeFormat(lang, { day: 'numeric', month: 'short' }), [lang]);

  const max = METRIC_MAX[metric];
  const lastWithValue = useMemo(() => [...days].reverse().find((d) => d[metric] !== null)?.iso ?? null, [days, metric]);
  // Start on the most recent day with a value; reset when the data or metric changes.
  useEffect(() => { setPicked(lastWithValue); }, [lastWithValue]);

  const mean = average(days.map((d) => d[metric]));
  const pickedIndex = picked ? days.findIndex((d) => d.iso === picked) : -1;
  const pickedDay = pickedIndex >= 0 ? days[pickedIndex] : null;
  const stepPicked = (delta: -1 | 1) => {
    const nextIdx = pickedIndex < 0 ? (delta < 0 ? days.length - 1 : 0) : Math.max(0, Math.min(days.length - 1, pickedIndex + delta));
    setPicked(days[nextIdx].iso);
  };

  const runs = days.reduce<{ phase: PhaseKey | null; len: number }[]>((acc, d) => {
    const last = acc[acc.length - 1];
    if (last && last.phase === d.phase) last.len += 1; else acc.push({ phase: d.phase, len: 1 });
    return acc;
  }, []);

  const pct = (v: number) => `${Math.min(100, Math.max(0, (v / max) * 100))}%`;
  const barsGapClass = range >= 90 ? 'gap-0.5' : range >= 30 ? 'gap-0.5 sm:gap-1.5' : 'gap-3';

  return (
    <section className="bg-card rounded-[28px] p-5 sm:p-7 flex flex-col gap-5 min-w-0 h-full" aria-labelledby="patterns-chart-title">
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

      <div className={range >= 90 ? 'overflow-x-auto pb-2' : ''}>
        <div className={range >= 90 ? 'min-w-[68rem] flex flex-col gap-3' : 'flex flex-col gap-3'}>
          <div className={`flex gap-1 min-w-0 ${hideNumbers ? '' : 'pl-8'}`} aria-hidden="true">
            {runs.map((run, i) => (
              <div
                key={i}
                data-phase={run.phase ?? undefined}
                title={run.phase ? tx.phases[run.phase] : undefined}
                style={{ flexGrow: run.len, flexBasis: 0 }}
                className={`min-w-0 h-2.5 rounded-full ${run.phase ? 'bg-phase-soft' : ''}`}
              />
            ))}
          </div>

          <div className={`relative h-60 sm:h-72 ${hideNumbers ? '' : 'pl-8'}`}>
            {!hideNumbers && (
              <div className="absolute left-0 top-0 bottom-0 w-6" aria-hidden="true">
                {TICKS[metric].map((t) => (
                  <span key={t} className="absolute right-0 translate-y-1/2 text-xs text-text-tertiary tabular-nums" style={{ bottom: pct(t) }}>{t}</span>
                ))}
              </div>
            )}
            <div className="relative h-full">
              {TICKS[metric].map((t) => (
                <div key={t} className="absolute inset-x-0 border-t border-border-separator" style={{ bottom: pct(t) }} aria-hidden="true" />
              ))}
              {mean !== null && (
                <div className="absolute inset-x-0 border-t border-dashed border-rosa z-10 pointer-events-none" style={{ bottom: pct(mean) }} aria-hidden="true">
                  <span className="absolute right-0 -top-5 text-xs font-semibold text-primary bg-card/80 rounded px-1">
                    {hideNumbers ? tx.mean : `${tx.mean} ${fmtNumber(mean, lang)}`}
                  </span>
                </div>
              )}
              <div className={`absolute inset-0 flex items-end ${barsGapClass}`}>
                {days.map((d) => {
                  const v = d[metric];
                  const active = d.iso === picked;
                  const dayLabel = dateFmt.format(parseLocalDate(d.iso));
                  const phaseLabel = d.phase ? tx.phases[d.phase] : tx.noPhase;
                  const valueLabel = v !== null
                    ? (hideNumbers ? qualitativeMetricValue(metric, v, lang, tx) : fmtDayValue(metric, v, lang, tx))
                    : `${tx.metrics[metric]}: ${tx.notLogged}`;
                  return (
                    <button
                      key={d.iso}
                      type="button"
                      aria-pressed={active}
                      aria-label={`${dayLabel} · ${phaseLabel} · ${valueLabel}`}
                      onClick={() => setPicked((cur) => (cur === d.iso ? null : d.iso))}
                      className="flex-1 h-full flex items-end justify-center min-w-0 cursor-pointer rounded-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                    >
                      {v !== null ? (
                        <span
                          className={`block w-full max-w-14 rounded-t-[10px] rounded-b-[4px] transition-[opacity,box-shadow] ${active ? 'ring-2 ring-foreground ring-offset-2 ring-offset-card' : ''} ${picked && !active ? 'opacity-80' : ''}`}
                          style={{
                            height: pct(Math.max(v, max * 0.04)),
                            backgroundColor: d.phase ? phaseFill(d.phase) : 'var(--border-empty)',
                          }}
                        />
                      ) : (
                        <span className="block w-full max-w-14 h-1.5 rounded-full bg-segmented" />
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
          <div className={`flex justify-between ${hideNumbers ? '' : 'pl-8'} -mt-1 text-xs text-muted-foreground tabular-nums`} aria-hidden="true">
            {range >= 30 && days.length >= 12 ? (
              <>
                <span>{dateFmt.format(parseLocalDate(days[0].iso))}</span>
                <span>{dateFmt.format(parseLocalDate(days[Math.floor(days.length / 3)].iso))}</span>
                <span>{dateFmt.format(parseLocalDate(days[Math.floor((days.length * 2) / 3)].iso))}</span>
                <span>{dateFmt.format(parseLocalDate(days[days.length - 1].iso))}</span>
              </>
            ) : (
              <>
                <span>{dateFmt.format(parseLocalDate(days[0].iso))}</span>
                <span>{dateFmt.format(parseLocalDate(days[days.length - 1].iso))}</span>
              </>
            )}
          </div>
        </div>
      </div>
      <ul className={`flex flex-wrap gap-x-4 gap-y-1.5 ${hideNumbers ? '' : 'pl-8'} text-xs text-muted-foreground`} aria-hidden="true">
        {PHASE_KEYS.map((p) => (
          <li key={p} data-phase={p} className="inline-flex items-center gap-1.5">
            <Icon name={PHASE_STYLE[p].icon} size={14} style={{ color: 'var(--phase)' }} />
            <span>{tx.phases[p]}</span>
          </li>
        ))}
      </ul>

      <div className="mt-auto rounded-2xl bg-secondary px-4 py-3 min-h-14 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 sm:gap-3" aria-live="polite">
        <div className="flex items-center gap-2 min-w-0 flex-1">
          {pickedDay ? (
            <p className="flex items-center gap-3 text-sm sm:text-base text-foreground min-w-0">
              {pickedDay.phase && <PhaseIcon phase={pickedDay.phase} size={32} />}
              <span className="min-w-0 text-pretty">
                <strong className="font-semibold">{dateFmt.format(parseLocalDate(pickedDay.iso))}</strong>
                {' · '}{pickedDay.phase ? tx.phases[pickedDay.phase] : tx.noPhase}
                {pickedDay.cycleDay !== null && !hideNumbers && <>{' · '}{tx.cycleDay(pickedDay.cycleDay)}</>}
              </span>
            </p>
          ) : (
            <p className="text-sm text-muted-foreground">{tx.pickDay}</p>
          )}
        </div>
        <div className="flex items-center justify-between sm:justify-end gap-2 shrink-0">
          {pickedDay ? (
            <p className="text-sm sm:text-base font-semibold text-foreground tabular-nums mr-1">
              {pickedDay[metric] !== null
                ? (hideNumbers ? qualitativeMetricValue(metric, pickedDay[metric] as number, lang, tx) : fmtDayValue(metric, pickedDay[metric] as number, lang, tx))
                : `${tx.metrics[metric]}: ${tx.notLogged}`}
            </p>
          ) : <span />}
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => stepPicked(-1)}
              disabled={pickedIndex === 0}
              aria-label={lang === 'es' ? 'Día anterior' : 'Previous day'}
              className="size-10 rounded-full bg-card text-foreground inline-flex items-center justify-center disabled:opacity-40 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
            >
              <Icon name="chevron_left" size={18} />
            </button>
            <button
              type="button"
              onClick={() => stepPicked(1)}
              disabled={pickedIndex === days.length - 1}
              aria-label={lang === 'es' ? 'Día siguiente' : 'Next day'}
              className="size-10 rounded-full bg-card text-foreground inline-flex items-center justify-center disabled:opacity-40 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
            >
              <Icon name="chevron_right" size={18} />
            </button>
          </div>
        </div>
      </div>

      <table className="sr-only">
        <caption>{tx.chartTitle[metric]}</caption>
        <thead><tr><th>{tx.tableDate}</th><th>{tx.tablePhase}</th><th>{tx.metrics[metric]}</th></tr></thead>
        <tbody>
          {days.filter((d) => d[metric] !== null).map((d) => (
            <tr key={d.iso}>
              <td>{dateFmt.format(parseLocalDate(d.iso))}</td>
              <td>{d.phase ? tx.phases[d.phase] : tx.noPhase}</td>
              <td>{hideNumbers ? qualitativeMetricValue(metric, d[metric] as number, lang, tx) : fmtDayValue(metric, d[metric] as number, lang, tx)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
};
