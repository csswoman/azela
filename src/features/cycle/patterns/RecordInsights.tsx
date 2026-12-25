import React, { useState } from 'react';
import { Icon } from '@/components/ui/Icon';
import { card, linkBtn } from '@/components/ui/classes';
import type { CycleBar, Insight, PhaseKey, SymptomStat } from '@/lib/cycle/patterns';
import { PHASE_STYLE } from './phaseStyle';
import { fmtNumber, symptomName } from './format';
import type { Lang, PatternsText } from './patternsText';
import { SaveVisitObservation } from './SaveVisitObservation';

interface RecordInsightsProps {
  tx: PatternsText;
  lang: Lang;
  insights: Insight[];
  symptoms: SymptomStat[];
  cycles: CycleBar[];
  /** Opens the cycle lengths. */
  onCycles: () => void;
  /** Cycles vary a lot, so phases are approximate. */
  irregular: boolean;
  hideNumbers: boolean;
  userId: string;
  from: string;
  to: string;
  className?: string;
}

/** "Lo que muestran tus registros": short observations, each with its phase symbol. */
export const RecordInsights: React.FC<RecordInsightsProps> = ({ tx, lang, insights, symptoms, cycles, onCycles, irregular, hideNumbers, userId, from, to, className = '' }) => {
  const [openKey, setOpenKey] = useState<string | null>(null);

  const describe = (i: Insight): { phase?: PhaseKey; icon?: { name: string; tone: 'sleep' | 'cycles' }; title: string; body: string; symptomKey?: string } => {
    switch (i.kind) {
      case 'energy':
        return {
          phase: i.high,
          title: tx.energyTitle(tx.phasesLower[i.high]),
          body: hideNumbers
            ? (lang === 'es' ? `Tendencia más baja en la fase ${tx.phasesLower[i.low]}.` : `Lower trend in the ${tx.phasesLower[i.low]} phase.`)
            : tx.energyBody(fmtNumber(i.highAvg, lang), fmtNumber(i.lowAvg, lang), tx.phasesLower[i.low]),
        };
      case 'sleep':
        return {
          icon: { name: 'bedtime', tone: 'sleep' },
          title: tx.sleepTitle(tx.phasesLower[i.less]),
          body: hideNumbers
            ? (lang === 'es' ? `En comparación con la fase ${tx.phasesLower[i.more]}.` : `Compared with the ${tx.phasesLower[i.more]} phase.`)
            : tx.sleepBody(i.minutes, tx.phasesLower[i.more]),
        };
      case 'cycles':
        return {
          icon: { name: 'calendar_month', tone: 'cycles' },
          title: hideNumbers
            ? (lang === 'es' ? 'Algunos ciclos salieron del rango habitual' : 'Some cycles fell outside the usual range')
            : tx.cyclesInsightTitle(i.outside, i.total),
          body: hideNumbers
            ? (lang === 'es' ? 'Con SOMP es frecuente; llévalo a tu próxima consulta.' : 'Common with PMOS; bring it to your next appointment.')
            : tx.cyclesInsightBody(i.longest),
        };
      case 'symptomEarly':
        return {
          phase: 'menstrual',
          title: hideNumbers
            ? (lang === 'es' ? `${symptomName(i.key, lang)}: suele aparecer al inicio del ciclo` : `${symptomName(i.key, lang)}: usually early in your cycle`)
            : tx.symptomEarlyTitle(symptomName(i.key, lang), i.firstDays),
          body: tx.symptomEarlyBody,
          symptomKey: i.key,
        };
      case 'symptomPhase':
        return {
          phase: i.phase,
          title: tx.symptomPhaseTitle(symptomName(i.key, lang), tx.phasesLower[i.phase]),
          body: hideNumbers
            ? (lang === 'es' ? 'Saberlo te ayuda a anticiparte.' : 'Knowing this helps you plan ahead.')
            : tx.symptomPhaseBody(Math.round(i.share * 100)),
          symptomKey: i.key,
        };
    }
  };

  return (
    <section className={`${card} flex flex-col gap-4 min-w-0 ${className}`} aria-labelledby="patterns-insights-title">
      <h2 id="patterns-insights-title" className="text-foreground text-xl font-semibold tracking-tight">{tx.insightTitle}</h2>
      {insights.length > 0 && (
        <ul className="flex flex-col gap-2.5">
          {insights.map((insight) => {
            const d = describe(insight);
            const itemKey = `${insight.kind}:${d.symptomKey ?? ''}`;
            return (
              <li key={itemKey} data-phase={d.phase} className={`flex items-start gap-3 rounded-3xl p-3.5 ${d.phase ? 'bg-phase-soft' : d.icon?.tone === 'sleep' ? 'bg-lila-soft' : 'bg-durazno-soft'}`}>
                {insight.kind !== 'cycles' && (
                  <span aria-hidden="true" className={`grid size-11 shrink-0 place-items-center rounded-full bg-card ${d.phase ? 'text-phase' : 'text-lila-ink'}`}>
                    <Icon name={d.phase ? PHASE_STYLE[d.phase].icon : d.icon!.name} size={22} weight="bold" />
                  </span>
                )}
                <div className="min-w-0 flex-1">
                  {insight.kind === 'cycles' && (
                    <div aria-hidden="true" className="mb-2 flex gap-1.5">
                      {cycles.map((c) => <i key={c.start} className={`size-4 rounded-full ${c.status === 'typical' ? 'bg-verde' : 'bg-durazno'}`} />)}
                    </div>
                  )}
                  <p className="text-[15px] font-semibold leading-snug text-foreground text-pretty">{d.title}</p>
                  <p className="mt-0.5 text-sm text-muted-foreground text-pretty">{d.body}</p>
                  {insight.kind === 'cycles' && <button type="button" onClick={onCycles} className={linkBtn}>{tx.seeCycles}</button>}
                  {d.symptomKey && (openKey === itemKey
                    ? <div className="mt-3"><SaveVisitObservation userId={userId} lang={lang} symptom={symptoms.find((s) => s.key === d.symptomKey)!} from={from} to={to} hideNumbers={hideNumbers} onCancel={() => setOpenKey(null)} /></div>
                    : <button type="button" onClick={() => setOpenKey(itemKey)} className={linkBtn}><Icon name="bookmark_add" size={18} />{tx.saveForVisit}</button>)}
                </div>
              </li>
            );
          })}
        </ul>
      )}
      {!insights.some((i) => i.kind !== 'cycles') && <p className="text-sm text-muted-foreground text-pretty">{tx.insightNeed}</p>}
      <p className="mt-auto text-[13px] text-muted-foreground text-pretty">
        {irregular && <>{tx.insightIrregular} </>}{tx.insightFoot}
      </p>
    </section>
  );
};
