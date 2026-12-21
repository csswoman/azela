import React from 'react';
import { Icon } from '@/components/ui/Icon';
import { METRICS, PHASE_KEYS, type PhaseAverages } from '@/lib/cycle/patterns';
import { PhaseIcon } from './PhaseIcon';
import { METRIC_ICON } from './phaseStyle';
import { fmtMetric } from './format';
import type { Lang, PatternsText } from './patternsText';

interface PhaseAveragesCardProps {
  tx: PatternsText;
  lang: Lang;
  range: number;
  averages: PhaseAverages;
  hideNumbers?: boolean;
}

function qualitativeAvg(metric: string, avg: number, lang: Lang, tx: PatternsText): string {
  if (metric === 'mood') return tx.moodNames[Math.round(avg) - 1] ?? '';
  if (metric === 'energy') {
    if (avg >= 7) return lang === 'es' ? 'Alta' : 'High';
    if (avg >= 4) return lang === 'es' ? 'Media' : 'Moderate';
    return lang === 'es' ? 'Baja' : 'Low';
  }
  if (avg >= 7.5) return lang === 'es' ? 'Alto' : 'High';
  if (avg >= 6) return lang === 'es' ? 'Medio' : 'Moderate';
  return lang === 'es' ? 'Bajo' : 'Low';
}

/** One tile per phase with average energy, sleep and mood; phases without data are dimmed. */
export const PhaseAveragesCard: React.FC<PhaseAveragesCardProps> = ({ tx, lang, range, averages, hideNumbers = false }) => (
  <section className="bg-card rounded-[28px] p-5 sm:p-7 flex flex-col gap-5" aria-labelledby="patterns-averages-title">
    <div className="flex flex-wrap items-end justify-between gap-x-4 gap-y-1">
      <div>
        <h2 id="patterns-averages-title" className="text-foreground text-xl font-semibold tracking-tight">{tx.averagesTitle}</h2>
        <p className="text-muted-foreground text-sm">{tx.averagesSub}</p>
      </div>
      <p className="text-sm text-muted-foreground">{tx.withLastDays(range)}</p>
    </div>
    <ul className="flex gap-3 overflow-x-auto snap-x snap-mandatory pb-1 -mx-1 px-1 scrollbar-hide sm:mx-0 sm:px-0 sm:pb-0 sm:grid sm:grid-cols-2 xl:grid-cols-4 sm:gap-4">
      {PHASE_KEYS.map((phase) => {
        const stats = averages[phase];
        const empty = METRICS.every((m) => stats[m].avg === null);
        return (
          <li key={phase} data-phase={phase} className="min-w-[14.5rem] shrink-0 snap-start sm:min-w-0 rounded-3xl bg-phase-soft p-4 sm:p-5 flex flex-col gap-3">
            <h3 className={`flex items-center gap-3 text-base sm:text-lg font-semibold ${empty ? 'text-muted-foreground' : 'text-foreground'}`}>
              <PhaseIcon phase={phase} size={36} />
              {tx.phases[phase]}
            </h3>
            <dl className="flex flex-col gap-2">
              {METRICS.map((m) => (
                <div key={m} className="rounded-2xl bg-card/80 px-3 py-2 flex items-center justify-between gap-3">
                  <dt className="flex items-center gap-2 text-xs sm:text-sm text-muted-foreground min-w-0">
                    <Icon name={METRIC_ICON[m]} size={15} className="shrink-0 opacity-80" style={{ color: 'var(--phase)' }} />
                    <span className="truncate">{tx.metrics[m]}</span>
                  </dt>
                  <dd className={`text-sm sm:text-base font-semibold tabular-nums shrink-0 ${empty ? 'text-muted-foreground' : 'text-foreground'}`}>
                    {stats[m].avg !== null
                      ? (hideNumbers ? qualitativeAvg(m, stats[m].avg as number, lang, tx) : fmtMetric(m, stats[m].avg as number, lang))
                      : <span aria-label={tx.noValue}>—</span>}
                  </dd>
                </div>
              ))}
            </dl>
          </li>
        );
      })}
    </ul>
  </section>
);
