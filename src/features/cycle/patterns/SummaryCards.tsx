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
  topSymptom: { name: string; days: number; topPhase: PhaseKey | null } | null;
  /** Cycles vary a lot, so today's phase is approximate. */
  irregular: boolean;
  hideNumbers?: boolean;
}

const tile = 'bg-card rounded-[28px] px-5 py-5 sm:px-6 flex items-center gap-4 min-w-0';

function qualitativeEnergy(avg: number, lang: Lang): string {
  if (avg >= 7) return lang === 'es' ? 'Alta' : 'High';
  if (avg >= 4) return lang === 'es' ? 'Media' : 'Moderate';
  return lang === 'es' ? 'Baja' : 'Low';
}

/** Three headline tiles: today's phase, average energy trend, and most frequent symptom. */
export const SummaryCards: React.FC<SummaryCardsProps> = ({ tx, lang, range, today, avgEnergy, recentEnergy, topSymptom, irregular, hideNumbers = false }) => {
  return (
    <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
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
          <div className="text-2xl sm:text-[32px] font-semibold tracking-tight text-foreground leading-tight">
            {today ? (
              <>
                {tx.phases[today.phase]}{!hideNumbers && <> <span className="text-base font-medium text-muted-foreground whitespace-nowrap">{tx.day(today.cycleDay)}</span></>}
              </>
            ) : null}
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
              hideNumbers ? qualitativeEnergy(avgEnergy, lang) : (
                <>{fmtNumber(avgEnergy, lang)}{' '}<span className="text-base font-medium text-muted-foreground tracking-normal">{tx.of(10)}</span></>
              )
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
          <p className="text-sm text-muted-foreground">{lang === 'es' ? 'Síntoma más frecuente' : 'Most frequent symptom'}</p>
          {topSymptom ? (
            <>
              <div className="flex items-center gap-2 text-2xl font-semibold tracking-tight text-foreground leading-tight my-0.5 truncate">
                {topSymptom.topPhase && <PhaseIcon phase={topSymptom.topPhase} size={28} />}
                <span className="truncate">{topSymptom.name}</span>
              </div>
              <div className="text-sm text-muted-foreground">
                {hideNumbers
                  ? (topSymptom.topPhase ? tx.mostIn(tx.phasesLower[topSymptom.topPhase]) : tx.lastDays(range))
                  : `${tx.days(topSymptom.days)}${topSymptom.topPhase ? ` · ${tx.mostIn(tx.phasesLower[topSymptom.topPhase])}` : ''}`}
              </div>
            </>
          ) : (
            <>
              <div className="text-xl font-semibold text-foreground">{lang === 'es' ? 'Sin síntomas' : 'No symptoms'}</div>
              <div className="text-sm text-muted-foreground text-pretty">{tx.lastDays(range)}</div>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
