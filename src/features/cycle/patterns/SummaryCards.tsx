import React from 'react';
import Link from 'next/link';
import { Icon } from '@/components/ui/Icon';
import type { PhaseKey } from '@/lib/cycle/patterns';
import { PhaseIcon } from './PhaseIcon';
import { fmtNumber } from './format';
import type { Lang, PatternsText } from './patternsText';

interface SummaryCardsProps {
  tx: PatternsText;
  lang: Lang;
  range: number;
  today: { phase: PhaseKey; cycleDay: number } | null;
  avgEnergy: number | null;
  /** Recent energy values (null = not logged) for the mini bars. */
  recentEnergy: (number | null)[];
  best: { phase: PhaseKey; avg: number } | null;
  loggedDays: number;
  /** Cycles vary a lot, so today's phase is approximate. */
  irregular: boolean;
}

const tile = 'bg-card rounded-[28px] px-5 py-5 sm:px-6 flex items-center gap-4 min-w-0';

/** Four headline tiles: today's phase, average energy, best phase and how many days were logged. */
export const SummaryCards: React.FC<SummaryCardsProps> = ({ tx, lang, range, today, avgEnergy, recentEnergy, best, loggedDays, irregular }) => {
  const pct = Math.round((loggedDays / range) * 100);
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
      <div className={tile}>
        {today ? <PhaseIcon phase={today.phase} size={56} /> : (
          <span className="size-14 shrink-0 rounded-full bg-secondary text-muted-foreground inline-flex items-center justify-center" aria-hidden="true">
            <Icon name="calendar" size={24} />
          </span>
        )}
        <div className="flex flex-col min-w-0">
          <p className="text-sm text-muted-foreground">{tx.phaseToday}</p>
          {today ? (
            <>
              <div className="text-2xl font-semibold tracking-tight text-foreground leading-tight">
                {tx.phases[today.phase]} <span className="text-base font-medium text-muted-foreground whitespace-nowrap">{tx.day(today.cycleDay)}</span>
              </div>
              <div className="text-sm text-muted-foreground">{irregular ? tx.phaseNoteIrregular : tx.phaseNote}</div>
            </>
          ) : (
            <>
              <div className="text-xl font-semibold text-foreground">{tx.noCycle}</div>
              <div><Link href="/cycle-setup" className="text-primary text-sm font-medium underline underline-offset-4 min-h-10 inline-flex items-center">{tx.setupCycle}</Link></div>
            </>
          )}
        </div>
      </div>

      <div className={`${tile} justify-between`}>
        <div className="flex flex-col min-w-0">
          <p className="text-sm text-muted-foreground">{tx.avgEnergy}</p>
          <div className="text-[28px] sm:text-[32px] font-semibold tracking-[-0.025em] tabular-nums text-foreground leading-tight">
            {avgEnergy !== null ? (
              <>{fmtNumber(avgEnergy, lang)}{' '}<span className="text-base font-medium text-muted-foreground tracking-normal">{tx.of(10)}</span></>
            ) : <span className="text-xl">{tx.noValue}</span>}
          </div>
          <div className="text-sm text-muted-foreground">{tx.lastDays(range)}</div>
        </div>
        <div className="flex items-end gap-1 h-8 shrink-0" aria-hidden="true">
          {recentEnergy.map((v, i) => (
            <span
              key={i}
              className={`w-1.5 rounded-full ${v === null ? 'bg-segmented' : 'bg-rosa'}`}
              style={{ height: v === null ? 4 : `${Math.max(20, v * 10)}%` }}
            />
          ))}
        </div>
      </div>

      <div className={tile}>
        <div className="flex flex-col min-w-0">
          <p className="text-sm text-muted-foreground">{tx.bestPhase}</p>
          {best ? (
            <>
              <div className="flex items-center gap-2 text-2xl font-semibold tracking-tight text-foreground leading-tight my-0.5">
                <PhaseIcon phase={best.phase} size={32} />
                {tx.phases[best.phase]}
              </div>
              <div className="text-sm text-muted-foreground">{tx.bestPhaseAvg(fmtNumber(best.avg, lang))}</div>
            </>
          ) : (
            <>
              <div className="text-xl font-semibold text-foreground">{tx.bestPhaseNone}</div>
              <div className="text-sm text-muted-foreground text-pretty">{tx.bestPhaseNeed}</div>
            </>
          )}
        </div>
      </div>

      <div className={tile}>
        <div className="relative size-16 shrink-0" aria-hidden="true">
          <svg viewBox="0 0 36 36" className="size-full -rotate-90">
            <circle cx="18" cy="18" r="15.5" fill="none" stroke="var(--segmented-bg)" strokeWidth="3.5" />
            <circle
              cx="18" cy="18" r="15.5" fill="none" stroke="var(--rosa)" strokeWidth="3.5" strokeLinecap="round"
              strokeDasharray={`${(pct / 100) * 97.4} 97.4`}
            />
          </svg>
          <span className="absolute inset-0 flex items-center justify-center text-xs font-semibold text-foreground tabular-nums">{pct}%</span>
        </div>
        <div className="flex flex-col min-w-0">
          <p className="text-sm text-muted-foreground">{tx.loggedDays}</p>
          <div className="text-[28px] sm:text-[32px] font-semibold tracking-[-0.025em] tabular-nums text-foreground leading-tight">
            {loggedDays}{' '}<span className="text-base font-medium text-muted-foreground tracking-normal">{tx.of(range)}</span>
          </div>
        </div>
      </div>
    </div>
  );
};
