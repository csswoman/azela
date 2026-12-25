import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import { Icon } from '@/components/ui/Icon';
import { card, primaryBtn, softBtn } from '@/components/ui/classes';
import { TreatmentComparisonPanel } from '@/features/health/pmos/TreatmentComparison';
import { Bottle } from '@/features/skincare/ui';
import { useSkincare } from '@/features/skincare/useSkincare';
import { useAppointments } from '@/hooks/useAppointments';
import { useLabResults } from '@/hooks/useLabResults';
import { useTreatmentAnchors } from '@/hooks/useTreatmentAnchors';
import { parseLocalDate } from '@/lib/cycle/cycleEngine';
import type { PatternDay } from '@/lib/cycle/patterns';
import { phaseRuns, spreadPositions } from '@/lib/cycle/patternsView';
import { buildMoments, type HealthMoment, type MomentKind } from '@/lib/cycle/healthMoments';
import { phaseVars } from './phaseStyle';
import type { Lang, PatternsText } from './patternsText';
import { useSize } from './useSize';

interface ChangesTabProps {
  tx: PatternsText;
  lang: Lang;
  userId: string;
  /** Every day of the chosen range, oldest first. */
  days: PatternDay[];
  ranges: readonly number[];
  onRange: (range: number) => void;
}

const KIND: Record<MomentKind, { icon: string; soft: string; ink: string; solid: string; href: string }> = {
  care: { icon: 'spa', soft: 'bg-verde-soft', ink: 'text-verde-ink', solid: 'bg-verde', href: '/skincare' },
  medication: { icon: 'medication', soft: 'bg-lila-soft', ink: 'text-lila-ink', solid: 'bg-lila', href: '/log?tab=meds' },
  dose: { icon: 'tune', soft: 'bg-lila-soft', ink: 'text-lila-ink', solid: 'bg-lila', href: '/log?tab=meds' },
  mixed: { icon: 'medication', soft: 'bg-lila-soft', ink: 'text-lila-ink', solid: 'bg-lila', href: '/log?tab=meds' },
  labs: { icon: 'science', soft: 'bg-durazno-soft', ink: 'text-durazno-ink', solid: 'bg-durazno', href: '/pmos?tab=labs' },
  visit: { icon: 'event', soft: 'bg-rosa-soft', ink: 'text-vino', solid: 'bg-rosa', href: '/visit' },
};
const MARKER_GAP = 60;
const EDGE = 27;

/** Medication, routines, visits and labs on one line of time; the chosen one is compared before and after. */
export const ChangesTab: React.FC<ChangesTabProps> = ({ tx, lang, userId, days, ranges, onRange }) => {
  const treatment = useTreatmentAnchors(userId);
  const appointments = useAppointments();
  const labs = useLabResults();
  const [picked, setPicked] = useState<string | null>(null);
  const from = days[0].iso, to = days[days.length - 1].iso;
  const all = useMemo(
    () => buildMoments(treatment.anchors, appointments.items, labs.results.map((r) => r.date)).filter((m) => m.date <= to),
    [treatment.anchors, appointments.items, labs.results, to],
  );
  const moments = all.filter((m) => m.date >= from);
  const loading = treatment.loading || appointments.loading || labs.loading;
  const partial = treatment.error || !appointments.available || !!labs.error;
  // Opens on the latest change that can be compared, rather than on a visit or a lab.
  const moment = moments.find((m) => m.id === picked) ?? moments.findLast((m) => m.anchorId) ?? moments[moments.length - 1];
  const dateFmt = useMemo(() => new Intl.DateTimeFormat(lang, { day: 'numeric', month: 'short' }), [lang]);
  const date = (iso: string) => dateFmt.format(parseLocalDate(iso)).replace('.', '');
  const lastBefore = all[all.length - 1];
  const wider = lastBefore && ranges.find((r) => r > days.length && lastBefore.date >= isoBefore(to, r - 1));

  if (loading) {
    return (
      <div className="grid gap-4 lg:grid-cols-12" aria-busy="true" aria-label={tx.loadingChanges}>
        <div className="h-44 animate-pulse rounded-card bg-card lg:col-span-12" />
        <div className="h-72 animate-pulse rounded-card bg-card lg:col-span-5" />
        <div className="h-72 animate-pulse rounded-card bg-card lg:col-span-7" />
      </div>
    );
  }
  return (
    <div className="grid gap-4 lg:grid-cols-12">
      {partial && <p role="status" className="rounded-2xl bg-durazno-soft px-4 py-3 text-sm text-durazno-ink lg:col-span-12">{tx.partialChanges}</p>}
      {moment ? (
        <>
          <Timeline tx={tx} days={days} moments={moments} selected={moment} onSelect={setPicked} date={date} />
          <div className="grid gap-4 lg:col-span-12 lg:grid-cols-12 lg:grid-rows-[auto_1fr]">
            <MomentCard tx={tx} lang={lang} userId={userId} moment={moment} date={date} today={to} />
            <section className={`${card} min-w-0 lg:col-span-7 lg:row-span-2 ${moment.anchorId ? '' : 'flex flex-col items-center justify-center gap-3 text-center'}`}>
              {moment.anchorId
                ? <TreatmentComparisonPanel key={moment.anchorId} lang={lang} data={treatment} initialAnchor={moment.anchorId} grouped />
                : (
                  <>
                    <span aria-hidden="true" className={`grid size-14 place-items-center rounded-full ${KIND[moment.kind].soft} ${KIND[moment.kind].ink}`}><Icon name={KIND[moment.kind].icon} size={26} /></span>
                    <p className="max-w-[36ch] text-[15px] text-foreground text-pretty">{moment.kind === 'labs' ? tx.labsReference : tx.visitReference}</p>
                  </>
                )}
            </section>
            <AddChange tx={tx} beside />
          </div>
        </>
      ) : !partial && (
        <section className={`${card} flex flex-col items-center gap-3 py-12 text-center lg:col-span-12`}>
          <span aria-hidden="true" className="grid size-14 place-items-center rounded-full bg-verde-soft text-verde-ink"><Icon name="calendar_month" size={26} /></span>
          <h2 className="text-xl font-semibold tracking-tight text-foreground">{lastBefore ? tx.noChanges(days.length) : tx.noChangesYet}</h2>
          <p className="max-w-prose text-sm text-muted-foreground text-pretty">{lastBefore ? tx.lastChange(date(lastBefore.date)) : tx.noChangesBody}</p>
          {wider && <button type="button" onClick={() => onRange(wider)} className={primaryBtn}>{tx.seeRange(wider)}</button>}
        </section>
      )}
      {!moment && <AddChange tx={tx} />}
    </div>
  );
};

/** Links to where each kind of change is logged. */
const AddChange: React.FC<{ tx: PatternsText; beside?: boolean }> = ({ tx, beside = false }) => (
  <section className={`${card} flex flex-col gap-4 ${beside ? 'lg:col-span-5 lg:self-start' : 'lg:col-span-12'}`} aria-labelledby="patterns-add-title">
    <h2 id="patterns-add-title" className="text-xl font-semibold tracking-tight text-foreground">{tx.addChange}</h2>
    <ul className={`grid grid-cols-2 gap-x-3 gap-y-1.5 ${beside ? '' : 'md:grid-cols-4'}`}>
      {[
        { href: '/log?tab=symptoms', icon: 'monitoring', cls: 'bg-rosa-soft text-vino', label: tx.addSymptoms },
        { href: '/log?tab=meds', icon: 'medication', cls: 'bg-lila-soft text-lila-ink', label: tx.addMeds },
        { href: '/skincare', icon: 'spa', cls: 'bg-verde-soft text-verde-ink', label: tx.addCare },
        { href: '/pmos?tab=labs', icon: 'science', cls: 'bg-durazno-soft text-durazno-ink', label: tx.addLabs },
      ].map((l) => (
        <li key={l.href}><Link href={l.href} className="flex min-h-12 items-center gap-2.5 rounded-full pr-3 text-[15px] font-medium text-foreground transition-colors hover:bg-secondary">
          <span aria-hidden="true" className={`grid size-11 shrink-0 place-items-center rounded-full ${l.cls}`}><Icon name={l.icon} size={22} /></span>{l.label}
        </Link></li>
      ))}
    </ul>
  </section>
);

function isoBefore(iso: string, days: number): string {
  return new Date(Date.parse(`${iso}T00:00:00Z`) - days * 86_400_000).toISOString().slice(0, 10);
}

const momentTitle = (tx: PatternsText, m: HealthMoment) => tx.momentTitle[m.kind](m.items.length);

/** The range as a line colored by phase, with a round button per moment. */
const Timeline: React.FC<{ tx: PatternsText; days: PatternDay[]; moments: HealthMoment[]; selected: HealthMoment; onSelect: (id: string) => void; date: (iso: string) => string }> = ({ tx, days, moments, selected, onSelect, date }) => {
  const [box, { width }] = useSize<HTMLDivElement>();
  // Many moments on a phone need more room than the screen: the line then slides sideways.
  const line = Math.max(width, (moments.length - 1) * MARKER_GAP + EDGE * 2);
  const at = (i: number) => (i / Math.max(1, days.length - 1)) * line;
  const spots = spreadPositions(moments.map((m) => at(days.findIndex((d) => d.iso === m.date))), line, MARKER_GAP, EDGE);
  return (
    <section className={`${card} flex min-w-0 flex-col gap-4 lg:col-span-12`} aria-labelledby="patterns-changes-title">
      <div>
        <h2 id="patterns-changes-title" className="text-xl font-semibold tracking-tight text-foreground">{tx.changesTitle(moments.length, days.length)}</h2>
        <p className="text-sm text-muted-foreground text-pretty">{tx.changesSub}</p>
      </div>
      <div ref={box} className="-my-2 overflow-x-auto py-2 scrollbar-hide">
        {width > 0 && (
          <div role="group" aria-label={tx.changesTitle(moments.length, days.length)} className="relative h-[92px]" style={{ width: line }}>
            {phaseRuns(days).map((run) => (
              <i key={run.from} aria-hidden="true" className="absolute top-5 h-3.5 rounded-full bg-[color-mix(in_srgb,var(--c)_45%,var(--card))]"
                style={{ ...phaseVars(run.phase), left: at(run.from), width: Math.max(8, Math.min(line, at(run.to + 1)) - at(run.from) - 3) }} />
            ))}
            {moments.map((m, i) => {
              const k = KIND[m.kind], on = m === selected;
              return (
                <React.Fragment key={m.id}>
                  <button type="button" aria-pressed={on} onClick={() => onSelect(m.id)} aria-label={`${momentTitle(tx, m)}, ${date(m.date)}`}
                    className={`absolute top-0 grid size-[54px] -translate-x-1/2 cursor-pointer place-items-center rounded-full outline-none ring-[5px] ring-card transition-colors focus-visible:ring-foreground ${on ? `${k.solid} text-white dark:text-background` : `${k.soft} ${k.ink}`}`} style={{ left: spots[i] }}>
                    <Icon name={k.icon} size={24} />
                    {m.items.length > 1 && <span aria-hidden="true" className="absolute -right-1 -top-1 grid h-[22px] min-w-[22px] place-items-center rounded-full bg-foreground px-1 text-[13px] font-semibold leading-none text-background">{m.items.length}</span>}
                  </button>
                  {on && <span aria-hidden="true" className="absolute top-[64px] whitespace-nowrap text-[13px] font-semibold text-foreground" style={{ left: spots[i], transform: `translateX(-${Math.round((spots[i] / line) * 100)}%)` }}>{date(m.date)}</span>}
                </React.Fragment>
              );
            })}
            {(() => {
              const spot = spots[moments.indexOf(selected)];
              return (
                <>
                  {spot > 110 && <span className="absolute left-0 top-[64px] text-[13px] text-muted-foreground">{date(days[0].iso)}</span>}
                  {line - spot > 90 && <span className="absolute right-0 top-[64px] text-[13px] text-muted-foreground">{tx.today.toLowerCase()}</span>}
                </>
              );
            })()}
          </div>
        )}
      </div>
    </section>
  );
};

/** What happened that day: products as their bottles, the rest as icons. */
const MomentCard: React.FC<{ tx: PatternsText; lang: Lang; userId: string; moment: HealthMoment; date: (iso: string) => string; today: string }> = ({ tx, lang, userId, moment, date, today }) => {
  const { products } = useSkincare(userId);
  const k = KIND[moment.kind];
  const ago = Math.round((Date.parse(today) - Date.parse(moment.date)) / 86_400_000);
  const when = ago === 0 ? tx.today : `${date(moment.date)}, ${tx.daysAgo(ago)}`;
  const links = moment.kind === 'mixed' ? (['medication', 'care'] as const) : ([moment.kind] as const);
  return (
    <section className={`${card} flex min-w-0 flex-col gap-4 lg:col-span-5 lg:self-start`} aria-labelledby="patterns-moment-title">
      <div>
        <h2 id="patterns-moment-title" className="text-xl font-semibold tracking-tight text-foreground">{momentTitle(tx, moment)}</h2>
        <p className="text-sm text-muted-foreground">{when}</p>
      </div>
      <ul lang={lang} className={`flex flex-1 flex-wrap content-center items-end justify-center gap-x-2.5 gap-y-5 rounded-3xl px-2 py-6 lg:min-h-60 ${k.soft}`}>
        {(moment.items.length ? moment.items : [{ id: moment.id, kind: moment.kind, label: '' }]).map((item) => {
          const product = item.kind === 'care' ? products.find((p) => `care:${p.id}` === item.id) : undefined;
          const style = KIND[item.kind];
          return (
            <li key={item.id} className="flex w-[82px] flex-col items-center gap-2 text-center text-[13px] font-medium leading-tight text-foreground">
              {product ? <Bottle product={product} className="h-[104px]" />
                : <span aria-hidden="true" className={`grid size-[76px] place-items-center rounded-full bg-card ${style.ink}`}><Icon name={style.icon} size={34} /></span>}
              {item.label && <span className="max-w-full break-words">{item.label}</span>}
            </li>
          );
        })}
      </ul>
      {moment.anchorId && moment.items.length > 1 && <p className="text-sm text-muted-foreground text-pretty">{tx.comparedTogether}</p>}
      <div className="flex flex-wrap gap-2">{links.map((l) => <Link key={l} href={KIND[l].href} className={softBtn}>{tx.momentLink[l]}</Link>)}</div>
    </section>
  );
};
