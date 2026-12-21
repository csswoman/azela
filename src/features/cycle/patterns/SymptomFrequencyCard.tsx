import React, { useState } from 'react';
import Link from 'next/link';
import { SaveVisitObservation } from './SaveVisitObservation';
import { Icon } from '@/components/ui/Icon';
import type { SymptomStat } from '@/lib/cycle/patterns';
import { PHASE_STYLE } from './phaseStyle';
import { symptomName } from './format';
import type { Lang, PatternsText } from './patternsText';

interface SymptomFrequencyCardProps {
  tx: PatternsText;
  lang: Lang;
  symptoms: SymptomStat[];
  userId: string;
  from: string;
  to: string;
  /** Stats for the previous week (range-14 to range-8); empty when unavailable. */
  weekPrev?: SymptomStat[];
  hideNumbers?: boolean;
}

/** Index = level: 0 no intensity (older entries), 1 mild, 2 moderate, 3 strong. */
const SEVERITY_CLASS = ['bg-border-empty', 'bg-rosa-soft border border-rosa/30', 'bg-rosa', 'bg-durazno'] as const;
const LEVELS = [1, 2, 3, 0] as const;
const MAX_ROWS = 5;

/** Days in `s` that meet the minimum severity threshold. */
function countAbove(s: SymptomStat, minSev: number): number {
  if (minSev === 0) return s.days;
  if (minSev === 1) return s.bySeverity[1] + s.bySeverity[2] + s.bySeverity[3];
  if (minSev === 2) return s.bySeverity[2] + s.bySeverity[3];
  return s.bySeverity[3];
}

/** Most frequent symptoms: days split by severity, plus the phase where each shows up most. */
export const SymptomFrequencyCard: React.FC<SymptomFrequencyCardProps> = ({ tx, lang, symptoms, userId, from, to, weekPrev = [], hideNumbers = false }) => {
  const [selectedKey, setSelectedKey] = useState<string | null>(null);
  const [minSev, setMinSev] = useState(0);

  const filtered = minSev === 0
    ? symptoms.slice(0, MAX_ROWS)
    : symptoms.filter((s) => countAbove(s, minSev) > 0).slice(0, MAX_ROWS);

  const rows = filtered;
  const top = rows[0] ? countAbove(rows[0], minSev) : 1;
  const hasUnrated = minSev === 0 && rows.some((r) => r.bySeverity[0] > 0);
  // Legend shows only severity buckets visible at the current filter level.
  const legend = LEVELS.filter((l) => minSev === 0 ? (l !== 0 || hasUnrated) : l > 0 && l >= minSev);

  const prevMap = new Map(weekPrev.map((s) => [s.key, s]));

  return (
    <section className={`bg-card rounded-[28px] p-5 sm:p-7 flex flex-col gap-5 ${rows.length > 0 ? 'h-full' : ''}`} aria-labelledby="patterns-symptoms-title">
      <div>
        <h2 id="patterns-symptoms-title" className="text-foreground text-xl font-semibold tracking-tight">{tx.symptomTitle}</h2>
        <p className="text-muted-foreground text-sm">{tx.symptomSub}</p>
      </div>
      <div className="flex items-center gap-2 flex-wrap">
        <label htmlFor="symptom-severity-filter" className="text-sm text-muted-foreground shrink-0">{tx.severityFilter}</label>
        <select
          id="symptom-severity-filter"
          value={minSev}
          onChange={(e) => { setMinSev(Number(e.target.value)); setSelectedKey(null); }}
          className="text-sm rounded-full border border-border bg-secondary px-4 min-h-10 cursor-pointer"
        >
          {tx.severityOptions.map((label, i) => (
            <option key={i} value={i}>{label}</option>
          ))}
        </select>
      </div>
      {rows.length > 0 ? (
        <>
          <ul className="flex flex-col gap-4">
            {rows.map((s) => {
              // Only show severity buckets at or above the active threshold (sev=0 means unrated, only shown when minSev=0).
              const parts = LEVELS.filter((sev) => minSev === 0 ? true : sev > 0 && sev >= minSev).map((sev) => ({ sev, n: s.bySeverity[sev] }));
              const filteredCount = countAbove(s, minSev);
              const summary = parts.filter((p) => p.n > 0).map((p) => `${tx.severity[p.sev]}: ${tx.days(p.n)}`).join(', ');
              const name = symptomName(s.key, lang);
              const prevStat = prevMap.get(s.key);
              const prevDays = prevStat ? countAbove(prevStat, minSev) : 0;
              const diff = filteredCount - prevDays;
              const showDiff = weekPrev.length > 0 && (filteredCount > 0 || prevDays > 0) && diff !== 0;
              return (
                <li key={s.key} className="grid grid-cols-[minmax(0,7.5rem)_1fr] sm:grid-cols-[minmax(0,9rem)_1fr_auto] items-center gap-x-4 gap-y-2">
                  <p className="text-base font-semibold text-foreground truncate" title={name}>{name}</p>
                  <div className="flex flex-col gap-1 min-w-0">
                    <div className="h-2.5 rounded-full bg-segmented flex overflow-hidden" role="img" aria-label={summary}>
                      {parts.map((p) => p.n > 0 && (
                        <span key={p.sev} className={`${SEVERITY_CLASS[p.sev]} h-full`} style={{ width: `${(p.n / top) * 100}%` }} />
                      ))}
                    </div>
                    {!hideNumbers && <span className="text-sm text-muted-foreground tabular-nums">{tx.days(filteredCount)}</span>}
                    {showDiff && (
                      <span className="text-xs text-muted-foreground">
                        {hideNumbers
                          ? (diff > 0 ? tx.weekMoreQualitative : tx.weekLessQualitative)
                          : (diff > 0 ? tx.weekMoreDays(diff) : tx.weekLessDays(-diff))}
                      </span>
                    )}
                  </div>
                  {s.topPhase ? (
                    <span
                      data-phase={s.topPhase}
                      className="col-start-2 sm:col-start-auto justify-self-start sm:justify-self-end inline-flex items-center gap-1.5 h-8 px-3 rounded-full bg-phase-soft text-sm font-semibold whitespace-nowrap"
                      style={{ color: 'var(--phase)' }}
                    >
                      <Icon name={PHASE_STYLE[s.topPhase].icon} size={15} />
                      {tx.mostIn(tx.phasesLower[s.topPhase])}
                    </span>
                  ) : <span className="hidden sm:block" />}
                  <div className="col-span-full">
                    <button type="button" aria-expanded={selectedKey === s.key}
                      onClick={() => setSelectedKey((current) => current === s.key ? null : s.key)}
                      className="inline-flex min-h-10 items-center gap-2 text-sm font-semibold text-primary hover:underline"
                      aria-label={lang === 'es' ? `Guardar para consulta: ${name}` : `Save for my visit: ${name}`}>
                      <Icon name="bookmark_add" size={18} />
                      {tx.saveForVisit}
                    </button>
                    {selectedKey === s.key && (
                      <SaveVisitObservation userId={userId} lang={lang} symptom={s} from={from} to={to} hideNumbers={hideNumbers} onCancel={() => setSelectedKey(null)} />
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
          <ul className="mt-auto flex flex-wrap gap-x-5 gap-y-1 pt-4 border-t border-border-separator text-sm text-muted-foreground" aria-hidden="true">
            {legend.map((level) => (
              <li key={level} className="inline-flex items-center gap-2">
                <span className={`w-4 h-2.5 rounded-full ${SEVERITY_CLASS[level]}`} />{tx.severity[level]}
              </li>
            ))}
          </ul>
        </>
      ) : (
        <div className="flex flex-col items-start gap-2">
          <p className="text-muted-foreground text-sm">{tx.noSymptoms}</p>
          <Link href="/log" className="inline-flex min-h-10 items-center text-sm font-semibold text-primary underline underline-offset-4">
            {tx.logToday}
          </Link>
        </div>
      )}
    </section>
  );
};
