import React from 'react';
import { METRICS, PHASE_KEYS, type PhaseAverages } from '@/lib/cycle/patterns';
import { PhaseIcon } from './PhaseIcon';
import { fmtMetric } from './format';
import type { Lang, PatternsText } from './patternsText';

interface PhaseAveragesCardProps {
  tx: PatternsText;
  lang: Lang;
  range: number;
  averages: PhaseAverages;
}

/** One tile per phase with average energy, sleep and mood; phases without data are dimmed. */
export const PhaseAveragesCard: React.FC<PhaseAveragesCardProps> = ({ tx, lang, range, averages }) => (
  <section className="bg-card rounded-[28px] p-5 sm:p-7 flex flex-col gap-5" aria-labelledby="patterns-averages-title">
    <div className="flex flex-wrap items-end justify-between gap-x-4 gap-y-1">
      <div>
        <h2 id="patterns-averages-title" className="text-foreground text-xl font-semibold tracking-tight">{tx.averagesTitle}</h2>
        <p className="text-muted-foreground text-sm">{tx.averagesSub}</p>
      </div>
      <p className="text-sm text-muted-foreground">{tx.withLastDays(range)}</p>
    </div>
    <ul className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3 sm:gap-4">
      {PHASE_KEYS.map((phase) => {
        const stats = averages[phase];
        const empty = METRICS.every((m) => stats[m].avg === null);
        return (
          <li key={phase} data-phase={phase} className="rounded-3xl bg-phase-soft p-4 sm:p-5 flex flex-col">
            <h3 className={`flex items-center gap-3 pb-3 text-lg font-semibold ${empty ? 'text-muted-foreground' : 'text-foreground'}`}>
              <PhaseIcon phase={phase} size={36} />
              {tx.phases[phase]}
            </h3>
            <dl className="flex flex-col divide-y divide-[color-mix(in_srgb,var(--phase)_14%,transparent)] border-t border-[color-mix(in_srgb,var(--phase)_14%,transparent)]">
              {METRICS.map((m) => (
                <div key={m} className="flex items-center justify-between py-2.5">
                  <dt className="text-sm sm:text-base text-muted-foreground">{tx.metrics[m]}</dt>
                  <dd className={`text-base sm:text-lg font-semibold tabular-nums ${empty ? 'text-muted-foreground' : 'text-foreground'}`}>
                    {stats[m].avg !== null ? fmtMetric(m, stats[m].avg as number, lang) : <span aria-label={tx.noValue}>—</span>}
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
