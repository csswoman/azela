import React from 'react';
import { Icon } from '@/components/ui/Icon';
import type { Insight, PhaseKey } from '@/lib/cycle/patterns';
import { PhaseIcon } from './PhaseIcon';
import { fmtNumber, symptomName } from './format';
import type { Lang, PatternsText } from './patternsText';

interface RecordInsightsProps {
  tx: PatternsText;
  lang: Lang;
  insights: Insight[];
  /** Cycles vary a lot, so phases are approximate. */
  irregular: boolean;
}

const softDisc = (color: string) => `linear-gradient(160deg, color-mix(in srgb, ${color} 62%, white), ${color})`;

/** "Lo que muestran tus registros": short observations, each with its phase symbol. */
export const RecordInsights: React.FC<RecordInsightsProps> = ({ tx, lang, insights, irregular }) => {
  const describe = (i: Insight): { phase?: PhaseKey; icon?: { name: string; color: string }; title: string; body: string } => {
    switch (i.kind) {
      case 'energy':
        return {
          phase: i.high,
          title: tx.energyTitle(tx.phasesLower[i.high]),
          body: tx.energyBody(fmtNumber(i.highAvg, lang), fmtNumber(i.lowAvg, lang), tx.phasesLower[i.low]),
        };
      case 'sleep':
        return { icon: { name: 'bedtime', color: 'var(--lila)' }, title: tx.sleepTitle(tx.phasesLower[i.less]), body: tx.sleepBody(i.minutes, tx.phasesLower[i.more]) };
      case 'cycles':
        return { icon: { name: 'calendar_month', color: 'var(--durazno)' }, title: tx.cyclesInsightTitle(i.outside, i.total), body: tx.cyclesInsightBody(i.longest) };
      case 'symptomEarly':
        return { phase: 'menstrual', title: tx.symptomEarlyTitle(symptomName(i.key, lang), i.firstDays), body: tx.symptomEarlyBody };
      case 'symptomPhase':
        return {
          phase: i.phase,
          title: tx.symptomPhaseTitle(symptomName(i.key, lang), tx.phasesLower[i.phase]),
          body: tx.symptomPhaseBody(Math.round(i.share * 100)),
        };
    }
  };

  return (
    <section className="bg-card rounded-[28px] p-5 sm:p-7 flex flex-col gap-4" aria-labelledby="patterns-insights-title">
      <h2 id="patterns-insights-title" className="text-foreground text-xl font-semibold tracking-tight">{tx.insightTitle}</h2>
      {insights.length > 0 ? (
        <ul className="flex flex-col gap-3">
          {insights.map((insight, n) => {
            const d = describe(insight);
            return (
              <li key={n} className="rounded-2xl bg-secondary p-4 flex items-start gap-3.5">
                {d.phase ? <PhaseIcon phase={d.phase} size={40} /> : d.icon && (
                  <span
                    aria-hidden="true"
                    className="size-10 shrink-0 rounded-full inline-flex items-center justify-center text-white"
                    style={{ backgroundImage: softDisc(d.icon.color) }}
                  >
                    <Icon name={d.icon.name} size={20} weight="bold" />
                  </span>
                )}
                <div className="flex flex-col gap-0.5 min-w-0">
                  <p className="text-base font-semibold text-foreground text-pretty">{d.title}</p>
                  <p className="text-sm text-muted-foreground text-pretty">{d.body}</p>
                </div>
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="rounded-2xl bg-secondary p-4 text-sm text-muted-foreground text-pretty">{tx.insightNeed}</p>
      )}
      <p className="text-xs text-text-tertiary text-pretty">
        {irregular && <>{tx.insightIrregular} </>}{tx.insightFoot}
      </p>
    </section>
  );
};
