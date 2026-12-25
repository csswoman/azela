import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import { Icon } from '@/components/ui/Icon';
import { card, primaryBtn } from '@/components/ui/classes';
import { PointChart, TONES, type Tone } from '@/features/health/pmos/visuals';
import { supabase } from '@/lib/supabase';
import { parseLocalDate } from '@/lib/cycle/cycleEngine';
import { NORMAL_CYCLE_MAX, NORMAL_CYCLE_MIN, type CycleStatus } from '@/lib/cycle/patterns';
import { cycleSummary, dialArc, dialPoint, dialSector, energyCurve, joinedStretches, type CycleInterval } from '@/lib/cycle/patternsView';
import type { DailyLog } from '@/types';
import { fmtNumber } from './format';
import type { Lang, PatternsText } from './patternsText';
import { useSize } from './useSize';

interface CyclesTabProps {
  tx: PatternsText;
  lang: Lang;
  cycles: CycleInterval[];
  logs: DailyLog[];
  /** Cycles vary a lot (cycle estimate flagged them as irregular). */
  irregular: boolean;
  hideNumbers: boolean;
  userId: string;
}

const STATUS_TONE: Record<CycleStatus, Tone> = { typical: 'verde', long: 'durazno', short: 'lila' };
/** One color per comparison slot, so a cycle keeps its color while it stays chosen. */
const SLOT_TONES: Tone[] = ['rosa', 'lila', 'agua', 'durazno'];
type Slots = (string | null)[];
interface Compared { cycle: CycleInterval; tone: Tone }

const latest = (cycles: CycleInterval[]): Slots => SLOT_TONES.map((_, i) => cycles.slice(-SLOT_TONES.length)[i]?.start ?? null);

/** How long each cycle has been, and up to four of them side by side from day 1. */
export const CyclesTab: React.FC<CyclesTabProps> = ({ tx, lang, cycles, logs, irregular, hideNumbers, userId }) => {
  const [slots, setSlots] = useState<Slots>(() => latest(cycles));
  const compared = slots.flatMap<Compared>((start, i) => { const cycle = cycles.find((c) => c.start === start); return cycle ? [{ cycle, tone: SLOT_TONES[i] }] : []; })
    .sort((a, b) => a.cycle.start.localeCompare(b.cycle.start));

  const toggle = (start: string) => setSlots((current) => {
    if (current.includes(start)) return compared.length > 1 ? current.map((s) => (s === start ? null : s)) : current;
    const free = current.findIndex((s) => !s || !cycles.some((c) => c.start === s));
    // With four chosen, the new one takes the place of the oldest.
    const at = free >= 0 ? free : current.indexOf(compared[0].cycle.start);
    return current.map((s, i) => (i === at ? start : s));
  });

  if (!cycles.length) {
    return (
      <section className={`${card} flex flex-col items-center gap-3 py-12 text-center`}>
        <span aria-hidden="true" className="grid size-14 place-items-center rounded-full bg-rosa-soft text-vino"><Icon name="edit_calendar" size={26} /></span>
        <h2 className="text-xl font-semibold tracking-tight text-foreground">{tx.cyclesTitle}</h2>
        <p className="text-sm text-muted-foreground text-pretty">{tx.cyclesNone}</p>
        <Link href="/period-history" className={primaryBtn}>{tx.logPeriods}</Link>
      </section>
    );
  }
  return (
    <div className="grid gap-4 lg:grid-cols-12">
      <LengthsCard tx={tx} lang={lang} cycles={cycles} compared={compared} onToggle={toggle} hideNumbers={hideNumbers} />
      <CompareCard tx={tx} lang={lang} cycles={cycles} compared={compared} onToggle={toggle} hideNumbers={hideNumbers} />
      <EnergyCard tx={tx} lang={lang} compared={compared} logs={logs} hideNumbers={hideNumbers} />
      <VisitNote tx={tx} lang={lang} cycles={cycles} irregular={irregular} hideNumbers={hideNumbers} userId={userId} />
    </div>
  );
};

type SharedProps = Pick<CyclesTabProps, 'tx' | 'lang' | 'cycles' | 'hideNumbers'> & { compared: Compared[]; onToggle: (start: string) => void };

/** "marzo", or "mar 2025" once the cycles span two years. */
function useMonth(lang: Lang, cycles: CycleInterval[]) {
  return useMemo(() => {
    const years = new Set(cycles.map((c) => c.start.slice(0, 4))).size > 1;
    const long = new Intl.DateTimeFormat(lang, { month: years ? 'short' : 'long', ...(years ? { year: 'numeric' } : {}) });
    const short = new Intl.DateTimeFormat(lang, { month: 'short' });
    const tidy = (s: string) => s.replace('.', '');
    const capital = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
    return { long: (iso: string) => capital(tidy(long.format(parseLocalDate(iso)))), short: (iso: string) => tidy(short.format(parseLocalDate(iso))) };
  }, [lang, cycles]);
}

const statusText = (tx: PatternsText, c: CycleInterval, hideNumbers: boolean) =>
  hideNumbers ? tx.cycleStatusWord[c.status] : tx.cycleStatus[c.status](NORMAL_CYCLE_MIN, NORMAL_CYCLE_MAX);

const LengthsCard: React.FC<SharedProps> = ({ tx, lang, cycles, compared, onToggle, hideNumbers }) => {
  const month = useMonth(lang, cycles);
  const { median, shortest, longest, typical, total } = cycleSummary(cycles);
  const top = Math.max(45, ...cycles.map((c) => c.length)) * 1.08;
  const x = (i: number) => (cycles.length > 1 ? 0.05 + (i / (cycles.length - 1)) * 0.9 : 0.5);
  const chosen = cycles.flatMap((c, i) => (compared.some((p) => p.cycle === c) ? [i] : []));
  const tiles = [
    { id: 'median', icon: 'sync', cls: 'bg-durazno-soft text-durazno-ink', value: median === null ? '–' : `${fmtNumber(median, lang, 0)} ${tx.daysUnit}`, label: tx.medianLine },
    { id: 'span', icon: 'swap_horiz', cls: 'bg-rosa-soft text-vino', value: shortest === null ? '–' : shortest === longest ? String(shortest) : tx.fromTo(shortest, longest!), label: tx.shortestLongest },
    { id: 'typical', icon: 'check_circle', cls: 'bg-verde-soft text-verde-ink', value: total ? tx.ofTotal(typical, total) : '–', label: tx.withinUsual },
  ];
  return (
    <section className={`${card} flex flex-col gap-4 min-w-0 lg:col-span-7`} aria-labelledby="patterns-cycles-title">
      <div>
        <h2 id="patterns-cycles-title" className="text-foreground text-xl font-semibold tracking-tight">{tx.cyclesTitle}</h2>
        <p className="text-muted-foreground text-sm text-pretty">{tx.cyclesSub}</p>
      </div>
      <div className="my-auto">
        <PointChart
          label={tx.cyclesTitle} min={0} max={top} height={250} className="!mx-1"
          band={{ from: NORMAL_CYCLE_MIN, to: NORMAL_CYCLE_MAX, text: hideNumbers ? tx.usualRange : tx.usualRangeDays(NORMAL_CYCLE_MIN, NORMAL_CYCLE_MAX) }}
          threshold={median === null ? undefined : { at: median, text: '' }}
          selected={chosen} onSelect={(i) => onToggle(cycles[i].start)}
          series={[{ id: 'cycles', tone: 'rosa', points: cycles.map((c, i) => ({
            x: x(i), y: c.length, tone: STATUS_TONE[c.status], open: !c.counted, show: true, text: hideNumbers ? '' : String(c.length),
            label: [month.long(c.start), ...(hideNumbers ? [] : [tx.days(c.length)]), c.counted ? statusText(tx, c, hideNumbers) : tx.notCounted].join(', '),
          })) }]}
          xLabels={cycles.map((c, i) => ({ x: x(i), text: month.short(c.start) }))}
        />
      </div>
      {!hideNumbers && (
        <dl className="grid grid-cols-3 gap-2">
          {tiles.map((t) => (
            <div key={t.id} className={`flex flex-col gap-0.5 rounded-[20px] p-3 ${t.cls}`}>
              <Icon name={t.icon} size={20} />
              <dd className="text-lg font-semibold leading-tight tracking-tight text-foreground tabular-nums sm:text-xl">{t.value}</dd>
              <dt className="order-last text-[13px] leading-tight text-muted-foreground text-pretty">{t.label}</dt>
            </div>
          ))}
        </dl>
      )}
      {cycles.some((c) => !c.counted) && <p className="text-sm text-muted-foreground text-pretty">{tx.hollowPoints}</p>}
    </section>
  );
};

const CompareCard: React.FC<SharedProps> = ({ tx, lang, cycles, compared, onToggle, hideNumbers }) => {
  const month = useMonth(lang, cycles);
  const max = Math.max(NORMAL_CYCLE_MAX, ...compared.map((c) => c.cycle.length));
  const inner = 100 - compared.length * 14 + 2;
  const read = (c: CycleInterval) => (hideNumbers ? statusText(tx, c, true) : c.bleedDays === null ? tx.days(c.length) : tx.lengthAndBleed(c.length, c.bleedDays));
  const ticks = [NORMAL_CYCLE_MIN, NORMAL_CYCLE_MAX, ...(max > 42 ? [max] : [])];
  return (
    <section className={`${card} flex flex-col gap-4 min-w-0 lg:col-span-5`} aria-labelledby="patterns-compare-title">
      <div>
        <div className="flex items-baseline justify-between gap-3">
          <h2 id="patterns-compare-title" className="text-foreground text-xl font-semibold tracking-tight">{tx.compareTitle}</h2>
          <span className="shrink-0 text-sm text-muted-foreground tabular-nums">{tx.ofTotal(compared.length, SLOT_TONES.length)}</span>
        </div>
        <p className="text-muted-foreground text-sm text-pretty">{tx.compareSub}</p>
      </div>
      <div className="grid items-center gap-4 sm:max-md:grid-cols-2">
        <svg viewBox="0 -8 260 230" role="img" aria-label={compared.map(({ cycle }) => `${month.long(cycle.start)}: ${read(cycle)}`).join('. ')} fill="none" className="mx-auto block w-full max-w-[290px]">
          <path d={dialSector(inner, 109, NORMAL_CYCLE_MIN - 1, NORMAL_CYCLE_MAX, max)} className="fill-verde-soft-alt" />
          {compared.map(({ cycle, tone }, i) => {
            const r = 100 - i * 14;
            const line = { stroke: TONES[tone].color, strokeWidth: 10, strokeLinecap: 'round' as const };
            return (
              <g key={cycle.start}>
                <path d={dialArc(r, 0.8, Math.max(1, cycle.length - 0.8), max)} {...line} opacity=".32" />
                {cycle.bleedDays !== null && <path d={dialArc(r, 0.8, Math.max(1, cycle.bleedDays - 0.4), max)} {...line} />}
              </g>
            );
          })}
          {!hideNumbers && ticks.map((t) => { const [x, y] = dialPoint(119, t, max); return <text key={t} x={x} y={y} textAnchor="middle" dominantBaseline="middle" fontSize="12" className="fill-muted-foreground">{t}</text>; })}
        </svg>
        <div role="group" aria-label={tx.compareGroup} className="grid grid-cols-2 gap-1.5">
          {cycles.map((c) => {
            const tone = compared.find((p) => p.cycle === c)?.tone;
            return (
              <button key={c.start} type="button" aria-pressed={!!tone} onClick={() => onToggle(c.start)}
                className={`flex min-h-[52px] cursor-pointer items-center gap-2.5 rounded-[18px] px-2.5 py-2 text-left text-sm leading-tight transition-colors ${tone ? 'bg-secondary text-foreground' : 'text-muted-foreground hover:bg-secondary'}`}>
                <i aria-hidden="true" className="size-4 shrink-0 rounded-full border-[2.5px]" style={{ borderColor: tone ? TONES[tone].color : 'var(--border-empty)', background: tone ? TONES[tone].color : undefined }} />
                <span className="min-w-0"><b className="block font-semibold">{month.long(c.start)}</b><span className="text-[13px] text-muted-foreground">{read(c)}</span></span>
              </button>
            );
          })}
        </div>
      </div>
    </section>
  );
};

const CURVE_HEIGHT = 170;
/** Energy of the compared cycles over each other, by cycle day. Shown once two of them have entries to draw. */
const EnergyCard: React.FC<Pick<CyclesTabProps, 'tx' | 'lang' | 'logs' | 'hideNumbers'> & { compared: Compared[] }> = ({ tx, lang, compared, logs, hideNumbers }) => {
  const [box, { width }] = useSize<HTMLDivElement>();
  const month = useMonth(lang, compared.map((c) => c.cycle));
  const curves = compared.map((c) => ({ ...c, points: energyCurve(c.cycle, logs) })).filter((c) => c.points.length >= 2);
  const max = Math.max(NORMAL_CYCLE_MAX, ...curves.map((c) => c.cycle.length));
  const left = hideNumbers ? 44 : 26;
  const x = (day: number) => left + 8 + ((day - 1) / (max - 1)) * (width - left - 20);
  const y = (v: number) => 12 + ((10 - v) / 9) * (CURVE_HEIGHT - 48);
  const ticks = [1, 14, 28, 42, 56, 70, 84, 98, 112].filter((d) => d <= max);
  return (
    <section className={`${card} flex flex-col gap-3 min-w-0 lg:col-span-12 ${curves.length ? '' : 'hidden'}`} aria-labelledby="patterns-cycle-energy">
      <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-2">
        <div>
          <h2 id="patterns-cycle-energy" className="text-foreground text-xl font-semibold tracking-tight">{tx.cycleEnergyTitle}</h2>
          <p className="text-muted-foreground text-sm">{tx.cycleEnergySub}</p>
        </div>
        <ul className="flex flex-wrap gap-x-4 gap-y-1 text-sm text-foreground">
          {curves.map((c) => <li key={c.cycle.start} className="flex items-center gap-1.5"><i aria-hidden="true" className="size-3 rounded-full" style={{ background: TONES[c.tone].color }} />{month.long(c.cycle.start)}</li>)}
        </ul>
      </div>
      <div ref={box} style={{ height: CURVE_HEIGHT }}>
        {width > 0 && (
          <svg role="img" aria-label={tx.cycleEnergyTitle} width={width} height={CURVE_HEIGHT} className="block overflow-visible text-[13px]">
            <rect x={x(NORMAL_CYCLE_MIN)} y="0" width={x(NORMAL_CYCLE_MAX) - x(NORMAL_CYCLE_MIN)} height={CURVE_HEIGHT - 26} rx="12" className="fill-verde-soft-alt" />
            {curves.map((c) => (
              <g key={c.cycle.start}>
                {joinedStretches(c.points.map((p) => p.day)).map((days) => <path key={days[0]} d={`M${c.points.filter((p) => days.includes(p.day)).map((p) => `${x(p.day)} ${y(p.value)}`).join('L')}`} fill="none" stroke={TONES[c.tone].color} strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" />)}
                {c.points.map((p) => <circle key={p.day} cx={x(p.day)} cy={y(p.value)} r="4" fill={TONES[c.tone].color} />)}
              </g>
            ))}
            {([[10, hideNumbers ? tx.high : '10'], [1, hideNumbers ? tx.low : '1']] as const).map(([v, t]) => <text key={v} x={left - 8} y={y(v) + 4} textAnchor="end" className="fill-muted-foreground">{t}</text>)}
            {!hideNumbers && ticks.map((d) => <text key={d} x={x(d)} y={CURVE_HEIGHT - 6} textAnchor="middle" className="fill-muted-foreground">{d}</text>)}
          </svg>
        )}
      </div>
    </section>
  );
};

const VisitNote: React.FC<Pick<CyclesTabProps, 'tx' | 'lang' | 'cycles' | 'irregular' | 'hideNumbers' | 'userId'>> = ({ tx, lang, cycles, irregular, hideNumbers, userId }) => {
  const [status, setStatus] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle');
  const { median, shortest, longest, typical, total } = cycleSummary(cycles);
  const outside = irregular || typical < total;
  const last = cycles[cycles.length - 1];
  const save = async () => {
    setStatus('saving');
    const question = hideNumbers || median === null ? tx.cyclesQuestionPlain : tx.cyclesQuestion(fmtNumber(median, lang, 0), shortest!, longest!, typical, total);
    try {
      // The same summary is only kept once, even after coming back to the page.
      const existing = await supabase.from('visit_observations').select('id').eq('user_id', userId).eq('question', question).limit(1);
      if (existing.error) { setStatus('error'); return; }
      if (!existing.data?.length) {
        const { error } = await supabase.from('visit_observations').insert({
          user_id: userId, symptom_key: null, start_date: cycles[0].start, end_date: last.next, days_present: null, days_evaluated: null, question,
        });
        if (error) { setStatus('error'); return; }
      }
      setStatus('saved');
    } catch { setStatus('error'); }
  };
  return (
    <section className={`flex flex-wrap items-center gap-4 rounded-card p-5 sm:p-6 lg:col-span-12 ${outside ? 'bg-durazno-soft' : 'bg-verde-soft'}`}>
      <span aria-hidden="true" className={`grid size-11 shrink-0 place-items-center rounded-full bg-card ${outside ? 'text-durazno-ink' : 'text-verde-ink'}`}><Icon name={outside ? 'stethoscope' : 'check_circle'} size={22} /></span>
      <div className="flex-[1_1_240px] text-[15px] text-foreground">
        <h2 className="text-base font-semibold">{outside ? tx.cyclesNoteTitle : tx.cyclesNoteRegularTitle}</h2>
        <p className="text-pretty">{outside ? tx.cyclesNote : tx.cyclesNoteRegular}</p>
        {status === 'error' && <p role="alert" className="mt-1 text-sm text-destructive">{tx.saveError}</p>}
      </div>
      {status === 'saved'
        ? <p role="status" className="inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-foreground"><Icon name="check" size={18} />{tx.savedForVisit}</p>
        : <button type="button" disabled={status === 'saving'} onClick={() => void save()} className="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-full bg-card px-5 text-sm font-semibold text-foreground transition-colors hover:bg-segmented disabled:opacity-60"><Icon name="bookmark_add" size={18} />{status === 'saving' ? tx.saving : tx.saveForVisit}</button>}
    </section>
  );
};
