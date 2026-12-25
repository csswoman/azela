import React, { useState } from 'react';
import Link from 'next/link';
import { Icon } from '@/components/ui/Icon';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import { card, primaryBtn } from '@/components/ui/classes';
import type { SymptomStat } from '@/lib/cycle/patterns';
import { daysAtLeast } from '@/lib/cycle/patternsView';
import { symptomName } from './format';
import { PHASE_STYLE, phaseVars } from './phaseStyle';
import type { Lang, PatternsText } from './patternsText';
import { SaveVisitObservation } from './SaveVisitObservation';

interface SymptomBubblesCardProps {
  tx: PatternsText;
  lang: Lang;
  symptoms: SymptomStat[];
  /** The last seven days and the seven before; empty when the range is too short to compare. */
  week: SymptomStat[];
  weekPrev: SymptomStat[];
  userId: string;
  from: string;
  to: string;
  range: number;
  hideNumbers: boolean;
  className?: string;
}

const MAX_BUBBLES = 7;
const chip = 'inline-flex items-center gap-1.5 rounded-full bg-card px-3 py-1.5 text-[13px] font-medium text-foreground';

/** Each symptom as a bubble: its size is how many days, its color the phase where it shows up most. */
export const SymptomBubblesCard: React.FC<SymptomBubblesCardProps> = ({ tx, lang, symptoms, week, weekPrev, userId, from, to, range, hideNumbers, className = '' }) => {
  const [level, setLevel] = useState('0');
  const [open, setOpen] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const min = Number(level);

  const bubbles = symptoms.map((s) => ({ ...s, shown: daysAtLeast(s, min) })).filter((s) => s.shown > 0).sort((a, b) => b.shown - a.shown).slice(0, MAX_BUBBLES);
  const most = bubbles[0]?.shown ?? 1;
  const selected = bubbles.find((s) => s.key === open) ?? null;
  const inWeek = (list: SymptomStat[], key: string) => { const s = list.find((x) => x.key === key); return s ? daysAtLeast(s, min) : 0; };
  const change = selected ? inWeek(week, selected.key) - inWeek(weekPrev, selected.key) : 0;

  return (
    <section className={`${card} flex flex-col gap-4 min-w-0 ${className}`} aria-labelledby="patterns-symptoms-title">
      <div>
        <h2 id="patterns-symptoms-title" className="text-foreground text-xl font-semibold tracking-tight">{tx.symptomTitle}</h2>
        <p className="text-muted-foreground text-sm text-pretty">{symptoms.length ? tx.symptomSub : tx.symptomSubEmpty}</p>
      </div>
      {symptoms.length > 0 && (
        <SegmentedControl dense label={tx.severityFilter} value={level} onChange={(v) => { setLevel(v); setSaving(false); }}
          options={tx.severityOptions.map((label, i) => ({ id: String(i), label }))} />
      )}
      {bubbles.length > 0 ? (
        <div role="group" aria-label={tx.symptomTitle} className="flex flex-1 flex-wrap content-center items-center justify-center gap-x-2 gap-y-2.5 py-1">
          {bubbles.map((s) => {
            const name = symptomName(s.key, lang);
            const size = Math.round(80 + 40 * Math.sqrt(s.shown / most));
            const on = s.key === open;
            return (
              <button key={s.key} type="button" aria-pressed={on} onClick={() => { setOpen(on ? null : s.key); setSaving(false); }}
                aria-label={[name, ...(hideNumbers ? [] : [tx.days(s.shown)]), ...(s.topPhase ? [tx.mostIn(tx.phasesLower[s.topPhase])] : [])].join(', ')}
                style={{ ...phaseVars(s.topPhase), width: size, height: size }}
                className={`grid cursor-pointer place-content-center rounded-full bg-[color-mix(in_srgb,var(--c)_36%,var(--card))] px-2 text-center text-[13px] font-semibold leading-[1.1] tracking-tight text-foreground ${on ? 'outline outline-[3px] outline-offset-[3px] outline-[var(--c)]' : 'focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary'}`}>
                {!hideNumbers && <b className="block text-[22px] leading-tight tabular-nums">{s.shown}</b>}{name}
              </button>
            );
          })}
        </div>
      ) : symptoms.length ? <p className="m-auto py-6 text-center text-sm text-muted-foreground">{tx.noneAtLevel}</p> : (
        <div className="flex flex-1 flex-col items-center justify-center gap-3 text-center">
          <svg viewBox="0 0 260 118" aria-hidden="true" fill="none" className="w-full max-w-[260px] stroke-muted-foreground opacity-60" strokeWidth="1.6" strokeDasharray="3 6" strokeLinecap="round">
            <circle cx="92" cy="60" r="50" /><circle cx="176" cy="42" r="30" /><circle cx="170" cy="96" r="18" /><circle cx="222" cy="76" r="20" />
          </svg>
          <p className="text-[15px] text-foreground text-pretty">{tx.noSymptoms(range)}</p>
          <Link href="/log?tab=symptoms" className={primaryBtn}>{tx.logToday}</Link>
        </div>
      )}
      {selected && (
        <div data-phase={selected.topPhase ?? undefined} className={`grid gap-3 rounded-3xl p-4 text-sm ${selected.topPhase ? 'bg-phase-soft' : 'bg-secondary'}`}>
          <h3 className="text-base font-semibold text-foreground">{symptomName(selected.key, lang)}{!hideNumbers && `: ${tx.days(selected.shown)}`}</h3>
          <div className="flex flex-wrap gap-1.5">
            {([1, 2, 3, 0] as const).filter((n) => selected.bySeverity[n] > 0 && (n ? n >= min : min === 0)).map((n) => (
              <span key={n} className={chip}>{!hideNumbers && `${selected.bySeverity[n]} `}{hideNumbers ? tx.severity[n] : tx.severity[n].toLowerCase()}</span>
            ))}
            {selected.topPhase && <span className={chip}><Icon name={PHASE_STYLE[selected.topPhase].icon} size={16} className="text-phase" />{tx.mostIn(tx.phasesLower[selected.topPhase])}</span>}
            {weekPrev.length + week.length > 0 && change !== 0 && (
              <span className={chip}><Icon name={change > 0 ? 'trending_up' : 'trending_down'} size={16} />
                {hideNumbers ? (change > 0 ? tx.weekMoreQualitative : tx.weekLessQualitative) : (change > 0 ? tx.weekMoreDays(change) : tx.weekLessDays(-change))}
              </span>
            )}
          </div>
          {saving
            ? <SaveVisitObservation key={selected.key} userId={userId} lang={lang} symptom={selected} from={from} to={to} hideNumbers={hideNumbers} onCancel={() => setSaving(false)} />
            : <button type="button" onClick={() => setSaving(true)} className="inline-flex min-h-11 cursor-pointer items-center gap-2 justify-self-start rounded-full bg-card px-4 text-sm font-semibold text-foreground transition-colors hover:bg-segmented"><Icon name="bookmark_add" size={18} />{tx.saveForVisit}</button>}
        </div>
      )}
    </section>
  );
};
