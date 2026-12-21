import React, { useState } from 'react';
import { Icon } from '@/components/ui/Icon';
import type { Insight, PhaseKey } from '@/lib/cycle/patterns';
import type { SymptomStat } from '@/lib/cycle/patterns';
import { PhaseIcon } from './PhaseIcon';
import { fmtNumber, symptomName } from './format';
import type { Lang, PatternsText } from './patternsText';
import { SaveVisitObservation } from './SaveVisitObservation';

interface RecordInsightsProps {
  tx: PatternsText;
  lang: Lang;
  insights: Insight[];
  symptoms?: SymptomStat[];
  /** Cycles vary a lot, so phases are approximate. */
  irregular: boolean;
  hideNumbers?: boolean;
  userId?: string;
  from?: string;
  to?: string;
}

const iconStyle = (kind: 'sleep' | 'cycles') =>
  kind === 'sleep' ? 'bg-lila-soft text-lila' : 'bg-durazno-soft text-durazno-ink';

function minimalSymptom(key: string): SymptomStat {
  return {
    key,
    days: 0,
    evaluatedDays: 0,
    bySeverity: { 0: 0, 1: 0, 2: 0, 3: 0 },
    topPhase: null,
    phases: { menstrual: 0, follicular: 0, ovulation: 0, luteal: 0 },
    cycleDays: [],
  };
}

/** "Lo que muestran tus registros": short observations, each with its phase symbol. */
export const RecordInsights: React.FC<RecordInsightsProps> = ({ tx, lang, insights, symptoms = [], irregular, hideNumbers = false, userId, from, to }) => {
  const [openKey, setOpenKey] = useState<string | null>(null);
  const canSave = !!(userId && from && to);
  const symptomByKey = new Map(symptoms.map((s) => [s.key, s]));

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
    <section className="bg-card rounded-[28px] p-5 sm:p-7 flex flex-col gap-4" aria-labelledby="patterns-insights-title">
      <h2 id="patterns-insights-title" className="text-foreground text-xl font-semibold tracking-tight">{tx.insightTitle}</h2>
      {insights.length > 0 ? (
        <ul className="flex flex-col gap-3">
          {insights.map((insight, n) => {
            const d = describe(insight);
            const itemKey = d.symptomKey ? `${insight.kind}:${d.symptomKey}` : String(n);
            return (
              <li key={n} className="rounded-2xl bg-secondary p-4 flex items-start gap-3.5">
                {d.phase ? <PhaseIcon phase={d.phase} size={40} /> : d.icon && (
                  <span
                    aria-hidden="true"
                    className={`size-10 shrink-0 rounded-full inline-flex items-center justify-center ${iconStyle(d.icon.tone)}`}
                  >
                    <Icon name={d.icon.name} size={20} weight="bold" />
                  </span>
                )}
                <div className="flex flex-col gap-1 min-w-0 w-full">
                  <p className="text-base font-semibold text-foreground text-pretty">{d.title}</p>
                  <p className="text-sm text-muted-foreground text-pretty">{d.body}</p>
                  {canSave && d.symptomKey && (
                    <>
                      <button
                        type="button"
                        aria-expanded={openKey === itemKey}
                        onClick={() => setOpenKey((cur) => cur === itemKey ? null : itemKey)}
                        className="inline-flex min-h-10 items-center gap-2 text-sm font-semibold text-primary hover:underline self-start"
                      >
                        <Icon name="bookmark_add" size={18} />
                        {tx.saveForVisit}
                      </button>
                      {openKey === itemKey && (
                        <SaveVisitObservation
                          userId={userId!}
                          lang={lang}
                          symptom={symptomByKey.get(d.symptomKey!) ?? minimalSymptom(d.symptomKey!)}
                          from={from!}
                          to={to!}
                          hideNumbers={hideNumbers}
                          onCancel={() => setOpenKey(null)}
                        />
                      )}
                    </>
                  )}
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
