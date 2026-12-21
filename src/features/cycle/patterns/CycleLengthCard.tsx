import React, { useMemo, useState } from 'react';
import { Icon } from '@/components/ui/Icon';
import { parseLocalDate } from '@/lib/cycle/cycleEngine';
import { median, NORMAL_CYCLE_MAX, NORMAL_CYCLE_MIN, type CycleBar, type CycleStatus } from '@/lib/cycle/patterns';
import { fmtNumber } from './format';
import type { Lang, PatternsText } from './patternsText';

interface CycleLengthCardProps {
  tx: PatternsText;
  lang: Lang;
  cycles: CycleBar[];
  /** Cycles vary a lot (cycle estimate flagged them as irregular). */
  irregular: boolean;
  hideNumbers?: boolean;
}

const STATUS_COLOR: Record<CycleStatus, string> = {
  typical: 'var(--verde)',
  long: 'var(--durazno)',
  short: 'var(--lila)',
};
const STATUS_ORDER: CycleStatus[] = ['typical', 'long', 'short'];

/**
 * Length of the last cycles as columns labeled by start month. The shaded band is the usual
 * 21-35 day range from the PCOS guideline; the dashed line is the median.
 */
export const CycleLengthCard: React.FC<CycleLengthCardProps> = ({ tx, lang, cycles, irregular, hideNumbers = false }) => {
  const [pickedStart, setPickedStart] = useState<string | null>(null);
  const monthFmt = useMemo(() => new Intl.DateTimeFormat(lang, { month: 'short' }), [lang]);
  const fullDateFmt = useMemo(() => new Intl.DateTimeFormat(lang, { day: 'numeric', month: 'short', year: 'numeric' }), [lang]);
  const multiYear = useMemo(() => new Set(cycles.map((c) => c.start.slice(0, 4))).size > 1, [cycles]);
  const med = median(cycles.map((c) => c.length));
  const top = Math.max(...cycles.map((c) => c.length), NORMAL_CYCLE_MAX) * 1.15;
  const pct = (v: number) => `${(v / top) * 100}%`;
  const month = (iso: string) => {
    const label = monthFmt.format(parseLocalDate(iso)).replace('.', '');
    return multiYear ? `${label} '${iso.slice(2, 4)}` : label;
  };
  const pickedCycle = cycles.find((c) => c.start === pickedStart) ?? null;
  const present = STATUS_ORDER.filter((s) => cycles.some((c) => c.status === s));
  const outside = cycles.some((c) => c.status !== 'typical');
  const statusLabel = (s: CycleStatus) => tx.cycleStatus[s](NORMAL_CYCLE_MIN, NORMAL_CYCLE_MAX);

  return (
    <section className="bg-card rounded-[28px] p-5 sm:p-7 flex flex-col gap-5 min-w-0 h-full" aria-labelledby="patterns-cycles-title">
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0">
          <h2 id="patterns-cycles-title" className="text-foreground text-xl font-semibold tracking-tight">{tx.cyclesTitle}</h2>
          <p className="text-muted-foreground text-sm">{tx.cyclesSub}</p>
        </div>
        {med !== null && !hideNumbers && (
          <p className="text-right shrink-0">
            <span className="block text-sm text-muted-foreground">{tx.median}</span>
            <span className="text-4xl font-semibold tracking-tight text-foreground tabular-nums">{fmtNumber(med, lang, 0)}</span>{' '}
            <span className="text-sm text-muted-foreground">{tx.daysUnit}</span>
          </p>
        )}
      </div>

      {cycles.length > 0 ? (
        <>
          <div className="relative h-56 mt-2">
            <div className="absolute inset-x-0 top-0 bottom-7 border-b border-border-separator">
              <div
                className="absolute inset-x-0 bg-verde-soft border-y border-verde/25"
                style={{ bottom: pct(NORMAL_CYCLE_MIN), height: `calc(${pct(NORMAL_CYCLE_MAX)} - ${pct(NORMAL_CYCLE_MIN)})` }}
                aria-hidden="true"
              >
                {!hideNumbers && <span className="absolute left-1.5 top-1 text-xs font-medium text-verde-ink">{NORMAL_CYCLE_MIN}–{NORMAL_CYCLE_MAX}</span>}
              </div>
              {med !== null && <div className="absolute inset-x-0 border-t border-dashed border-text-tertiary/60 z-0" style={{ bottom: pct(med) }} aria-hidden="true" />}
              <div className="absolute inset-0 flex items-end justify-around gap-3 sm:gap-5 pl-14 pr-2 z-10">
                {cycles.map((c) => {
                  const active = c.start === pickedStart;
                  return (
                    <button
                      key={c.start}
                      type="button"
                      aria-pressed={active}
                      aria-label={hideNumbers ? `${fullDateFmt.format(parseLocalDate(c.start))} · ${statusLabel(c.status)}` : `${fullDateFmt.format(parseLocalDate(c.start))} · ${c.length} ${tx.daysUnit}`}
                      onClick={() => setPickedStart((cur) => (cur === c.start ? null : c.start))}
                      className="relative flex-1 max-w-16 h-full flex flex-col justify-end items-center cursor-pointer rounded-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                    >
                      <span
                        className={`relative block w-full rounded-t-2xl rounded-b-md transition-[box-shadow] ${active ? 'ring-2 ring-foreground ring-offset-2 ring-offset-card' : ''}`}
                        style={{ height: pct(c.length), backgroundColor: STATUS_COLOR[c.status] }}
                      >
                        {!hideNumbers && <span className="absolute -top-6 left-1/2 -translate-x-1/2 px-1 rounded bg-card text-center text-sm font-semibold text-foreground tabular-nums">{c.length}</span>}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
            <div className="absolute inset-x-0 bottom-0 h-6 flex justify-around gap-1.5 sm:gap-3 pl-14 pr-2 text-xs text-muted-foreground" aria-hidden="true">
              {cycles.map((c) => <span key={c.start} className="flex-1 text-center whitespace-nowrap tabular-nums">{month(c.start)}</span>)}
            </div>
          </div>
          {pickedCycle && (
            <p className="rounded-2xl bg-secondary px-4 py-2.5 text-sm text-foreground flex flex-wrap items-center justify-between gap-2" aria-live="polite">
              <span><strong>{tx.cycleStart}:</strong> {fullDateFmt.format(parseLocalDate(pickedCycle.start))}</span>
              <span className="font-semibold tabular-nums">
                {hideNumbers ? statusLabel(pickedCycle.status) : `${pickedCycle.length} ${tx.daysUnit}`}
              </span>
            </p>
          )}
          <ul className="flex flex-wrap gap-x-5 gap-y-1 text-sm text-muted-foreground" aria-hidden="true">
            {present.map((s) => (
              <li key={s} className="inline-flex items-center gap-2"><span className="size-3 rounded-sm" style={{ backgroundColor: STATUS_COLOR[s] }} />{statusLabel(s)}</li>
            ))}
            <li className="inline-flex items-center gap-2"><span className="w-4 h-3 rounded-sm bg-verde-soft border border-verde/25" />{tx.usualRange}</li>
            <li className="inline-flex items-center gap-2"><span className="w-4 border-t border-dashed border-text-tertiary" />{tx.median}</li>
          </ul>
          <table className="sr-only">
            <caption>{tx.cyclesTitle}</caption>
            <thead><tr><th>{tx.cycleStart}</th><th>{tx.cycleLength}</th></tr></thead>
            <tbody>{cycles.map((c) => <tr key={c.start}><td>{month(c.start)}</td><td>{hideNumbers ? statusLabel(c.status) : `${c.length} (${statusLabel(c.status)})`}</td></tr>)}</tbody>
          </table>
          <p className="rounded-2xl bg-secondary px-4 py-3 flex items-start gap-3 text-sm text-foreground/90 text-pretty">
            <Icon name={outside || irregular ? 'info' : 'check_circle'} size={20} className="shrink-0 text-verde-ink mt-px" />
            {outside || irregular ? tx.cyclesNote : tx.cyclesNoteRegular}
          </p>
        </>
      ) : (
        <p className="text-muted-foreground text-sm">{tx.cyclesNone}</p>
      )}
    </section>
  );
};
