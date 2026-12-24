'use client';

import React, { useState } from 'react';
import { Dialog } from '@/components/ui/Dialog';
import { Icon } from '@/components/ui/Icon';
import { HABIT_LOOK, habitName } from '@/features/skincare/habitLook';
import { toneVars } from '@/features/skincare/ui';
import { enumerateDates, HABIT_STATUS_META, type CareProgressRange, type HabitCalendarDay, type HabitProgressItem, type HabitsProgressSummary } from '@/lib/summary/careProgress';
import { bestStreak, habitShare, mondayOffset, scaleByBucket, weeklyTargetOf, type CareBucket } from '@/lib/summary/careTimeline';
import { CareCard } from './CareCard';
import { cap, count, monthName, num } from './text';

type Status = HabitCalendarDay['status'];
const TRACK = 'var(--border-separator)';

interface Props {
  isEn: boolean;
  hideNumbers: boolean;
  range: CareProgressRange;
  habits: HabitsProgressSummary;
  buckets: CareBucket[];
  className?: string;
}

/** One day in a habit row. Days done in a row join into one shape; the rest are small signs. */
const DayMark: React.FC<{ status: Status; first?: boolean; last?: boolean }> = ({ status, first, last }) => {
  if (status === 'done') return <i className={`block h-3.5 bg-agua ${first ? 'rounded-l-full ml-px' : ''} ${last ? 'rounded-r-full mr-px' : ''}`} />;
  const sign: Partial<Record<Status, React.ReactNode>> = {
    partial: <i className="block size-[9px] rounded-full bg-[linear-gradient(90deg,var(--agua)_50%,var(--border-separator)_0)]" />,
    pending: <i className="block size-[9px] rounded-full ring-2 ring-inset ring-rosa" />,
    skipped: <i className="block h-[2.5px] w-[9px] rotate-45 rounded-full bg-muted-foreground" />,
    unlogged: <i className="block aspect-square w-[min(5px,55%)] rounded-full bg-border-separator" />,
    future: <i className="block aspect-square w-[min(5px,55%)] rounded-full bg-border-separator opacity-45" />,
  };
  return <i className="grid h-3.5 place-items-center">{sign[status] ?? null}</i>;
};

const DaysRow: React.FC<{ item: HabitProgressItem; buckets: CareBucket[] }> = ({ item, buckets }) => {
  const byDate = new Map(item.calendar.map((c) => [c.date, c.status]));
  // A flexible weekly habit owes nothing on a given day: only the days it was done are drawn.
  const statuses = buckets.map((b): Status => {
    const s = byDate.get(b.start) ?? 'future';
    return item.mode === 'weekly' && (s === 'unlogged' || s === 'pending') ? 'rest' : s;
  });
  return <>{statuses.map((s, i) => <DayMark key={buckets[i].start} status={s} first={statuses[i - 1] !== 'done'} last={statuses[i + 1] !== 'done'} />)}</>;
};

const SharesRow: React.FC<{ item: HabitProgressItem; buckets: CareBucket[] }> = ({ item, buckets }) => (
  <>
    {buckets.map((b) => {
      const share = b.days.length ? habitShare(item, b.start, b.end) : null;
      return (
        <i key={b.start} className="grid place-items-center">
          <i className="block aspect-square w-[min(1rem,86%)] rounded-full" style={{ background: share ? `color-mix(in oklab, var(--agua) ${Math.round(20 + share * 80)}%, ${TRACK})` : TRACK, opacity: share == null ? 0.45 : 1 }} />
        </i>
      );
    })}
  </>
);

const LevelRow: React.FC<{ item: HabitProgressItem; buckets: CareBucket[] }> = ({ item, buckets }) => {
  const values = scaleByBucket(item, buckets);
  const top = Math.max(5, ...values.map((v) => v ?? 0));
  const points = values.flatMap((v, i) => (v == null ? [] : [[((i + 0.5) / buckets.length) * 100, 22 - ((v - 1) / (top - 1)) * 20]]));
  if (!points.length) return null;
  const d = points.length > 1 ? `M${points.map((p) => p.map((n) => n.toFixed(1)).join(' ')).join('L')}` : `M${points[0].join(' ')}h.01`;
  return (
    <svg viewBox="0 0 100 24" preserveAspectRatio="none" className="col-span-full h-6 w-full overflow-visible">
      <path d={d} fill="none" stroke="var(--lila)" strokeWidth={points.length > 1 ? 2.5 : 8} vectorEffect="non-scaling-stroke" strokeLinejoin="round" strokeLinecap="round" />
    </svg>
  );
};

/** What a habit row says: how much, and a short line under its name. */
function describe(item: HabitProgressItem, range: CareProgressRange, isEn: boolean, hideNumbers: boolean): { value: string; hint: string; share: number } {
  const none = isEn ? 'No planned activities' : 'Sin actividades previstas';
  const kind = item.mode === 'scale' ? (isEn ? 'Scale' : 'Escala') : item.mode === 'weekly' ? (isEn ? 'Weekly goal' : 'Meta semanal') : '';
  const share = item.mode === 'scale'
    ? Math.min(1, (item.scaleAvg ?? 0) / Math.max(5, item.scaleAvg ?? 0))
    : item.mode === 'weekly'
      ? item.weeklyPlanned ? item.weeklyMet / item.weeklyPlanned : 0
      : item.scheduled ? item.done / item.scheduled : 0;
  if (item.emptyReason) return { value: '', hint: none, share: 0 };
  if (hideNumbers) return { value: '', hint: kind ? `${kind}, ${item.qualitative.toLowerCase()}` : item.qualitative, share };
  if (item.mode === 'scale') {
    return { value: item.scaleAvg != null ? `${isEn ? 'Avg' : 'Prom.'} ${num(item.scaleAvg, isEn)}` : isEn ? 'No data' : 'Sin datos', hint: item.scaleAvg != null ? `${kind}, ${item.qualitative.toLowerCase()}` : kind, share };
  }
  if (item.mode === 'weekly') {
    const target = weeklyTargetOf(item, range.end);
    return { value: isEn ? `${item.weeklyMet} of ${item.weeklyPlanned} wk` : `${item.weeklyMet} de ${item.weeklyPlanned} sem.`, hint: isEn ? `Goal: ${target} a week` : `Meta: ${target} por semana`, share };
  }
  const streak = bestStreak(item.calendar);
  return {
    value: `${item.done} ${isEn ? 'of' : 'de'} ${item.scheduled}`,
    hint: streak > 1
      ? isEn ? `Best streak: ${streak} days` : `Mejor racha: ${streak} días`
      : item.pending > 0 ? (isEn ? 'Pending today' : 'Pendiente hoy') : isEn ? 'No streak yet' : 'Sin racha aún',
    share,
  };
}

const LEGEND: { status: Status; key: 'totalDone' | 'totalPartial' | 'totalSkipped' | 'totalUnlogged' | null }[] = [
  { status: 'done', key: 'totalDone' },
  { status: 'partial', key: 'totalPartial' },
  { status: 'skipped', key: 'totalSkipped' },
  { status: 'pending', key: null },
  { status: 'unlogged', key: 'totalUnlogged' },
];

/** A row per habit with its days; each one opens its calendar. */
export const HabitsCard: React.FC<Props> = ({ isEn, hideNumbers, range, habits, buckets, className }) => {
  const [openId, setOpenId] = useState<string | null>(null);
  const open = habits.items.find((i) => i.habit.id === openId) ?? null;
  const oneDay = range.period === 'week' || range.period === 'month';
  const pending = habits.items.reduce((s, i) => s + i.pending, 0);

  return (
    <CareCard icon="check_circle" tone="agua" title={isEn ? 'Habits' : 'Hábitos'} href="/skincare" link={isEn ? 'Manage' : 'Gestionar'} className={className}>
      <ul className="flex flex-wrap gap-x-4 gap-y-1.5 text-sm text-muted-foreground tabular-nums">
        {LEGEND.map(({ status, key }) => {
          const n = key ? habits[key] : pending;
          if (!oneDay && hideNumbers) return null;
          if (!hideNumbers && !n) return null;
          return (
            <li key={status} className="inline-flex items-center gap-1.5">
              {oneDay && <span aria-hidden="true" className={status === 'done' ? 'w-6' : 'w-3'}><DayMark status={status} first last /></span>}
              {!hideNumbers && <b className="font-semibold text-foreground">{num(n, isEn)}</b>}
              {HABIT_STATUS_META[status][isEn ? 'en' : 'es'].toLowerCase()}
            </li>
          );
        })}
      </ul>

      <ul className="flex flex-col gap-1.5">
        {habits.items.map((item) => {
          const text = describe(item, range, isEn, hideNumbers);
          const scale = item.mode === 'scale';
          return (
            <li key={item.habit.id}>
              <button
                type="button"
                onClick={() => setOpenId(item.habit.id)}
                className="grid w-full grid-cols-[2.75rem_minmax(0,1fr)_auto] items-center gap-x-3 gap-y-2 rounded-2xl py-1.5 text-left cursor-pointer sm:grid-cols-[2.75rem_minmax(7.5rem,10.5rem)_minmax(0,1fr)_auto] focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary group"
              >
                <span aria-hidden="true" className={`relative grid size-11 place-items-center ${scale ? 'text-lila-ink' : 'text-agua-ink'}`}>
                  <svg viewBox="0 0 44 44" className="absolute inset-0 -rotate-90" fill="none" strokeWidth="3.5" strokeLinecap="round">
                    <circle cx="22" cy="22" r="19" stroke={TRACK} />
                    {text.share > 0 && <circle cx="22" cy="22" r="19" pathLength={100} stroke={scale ? 'var(--lila)' : 'var(--agua)'} strokeDasharray={`${text.share * 100} 200`} />}
                  </svg>
                  <Icon name={item.habit.icon || HABIT_LOOK[item.habit.type].icon} size={20} />
                </span>
                <span className="min-w-0 leading-tight">
                  <span className="block text-[15px] font-semibold text-foreground break-words group-hover:underline underline-offset-4">{habitName(item.habit, isEn ? 'en' : 'es')}</span>
                  <span className="mt-0.5 block text-[13px] text-muted-foreground tabular-nums">{text.hint}</span>
                </span>
                <span aria-hidden="true" className="order-last col-span-full grid h-6 items-center sm:order-none sm:col-span-1" style={{ gridTemplateColumns: `repeat(${buckets.length}, minmax(0, 1fr))` }}>
                  {scale ? <LevelRow item={item} buckets={buckets} /> : oneDay ? <DaysRow item={item} buckets={buckets} /> : <SharesRow item={item} buckets={buckets} />}
                </span>
                <span className="inline-flex items-center justify-end gap-1 text-sm font-semibold text-foreground whitespace-nowrap tabular-nums sm:min-w-[6rem]">
                  {text.value}<Icon name="chevron_right" size={16} className="text-muted-foreground" />
                </span>
              </button>
            </li>
          );
        })}
      </ul>

      {open && <HabitCalendar item={open} range={range} isEn={isEn} hideNumbers={hideNumbers} onClose={() => setOpenId(null)} />}
    </CareCard>
  );
};

const CELL: Record<Status, string> = {
  done: 'bg-agua font-semibold text-[#2A1A22]',
  partial: 'ring-2 ring-inset ring-agua text-foreground',
  pending: 'ring-2 ring-inset ring-rosa text-foreground',
  skipped: 'line-through text-foreground',
  unlogged: 'text-muted-foreground',
  rest: 'text-muted-foreground bg-secondary',
  future: 'text-muted-foreground opacity-45',
  not_created: 'text-muted-foreground opacity-45',
};

const HabitCalendar: React.FC<{ item: HabitProgressItem; range: CareProgressRange; isEn: boolean; hideNumbers: boolean; onClose: () => void }> = ({ item, range, isEn, hideNumbers, onClose }) => {
  const lang = isEn ? 'en' : 'es';
  const byDate = new Map(item.calendar.map((c) => [c.date, c]));
  const months = [...new Set(item.calendar.map((c) => c.date.slice(0, 7)))];
  const showLevel = item.mode === 'scale' && !hideNumbers;
  const counts = item.calendar.reduce<Partial<Record<Status, number>>>((acc, c) => ({ ...acc, [c.status]: (acc[c.status] ?? 0) + 1 }), {});
  const text = describe(item, range, isEn, hideNumbers);

  return (
    <Dialog title={habitName(item.habit, lang)} description={[text.value, text.hint].filter(Boolean).join(', ')} size={months.length > 1 ? 'lg' : 'sm'} onClose={onClose}>
      <ul style={toneVars('agua')} className="flex flex-wrap gap-x-4 gap-y-2 text-sm text-muted-foreground tabular-nums">
        {(['done', 'partial', 'pending', 'unlogged', 'skipped', 'rest'] as const).filter((s) => counts[s]).map((s) => (
          <li key={s} className="inline-flex items-center gap-2">
            <span aria-hidden="true" className={`grid size-6 place-items-center rounded-full text-xs ${CELL[s]}`}>{s === 'unlogged' || s === 'skipped' ? '1' : ''}</span>
            {hideNumbers ? HABIT_STATUS_META[s][lang] : `${counts[s]} ${HABIT_STATUS_META[s][lang].toLowerCase()}`}
          </li>
        ))}
      </ul>
      <div className="grid gap-6 [grid-template-columns:repeat(auto-fit,minmax(13rem,1fr))]">
        {months.map((m) => {
          const [y, mo] = m.split('-').map(Number);
          const first = `${m}-01`;
          const days = enumerateDates(first, `${m}-${String(new Date(y, mo, 0).getDate()).padStart(2, '0')}`);
          return (
            <div key={m}>
              <h3 className="mb-2 text-base font-semibold text-foreground">{cap(monthName(first, isEn))}</h3>
              <ul className="grid grid-cols-7 justify-items-center gap-y-1 text-[13px] tabular-nums">
                {Array.from({ length: mondayOffset(first) }, (_, i) => <li key={i} aria-hidden="true" />)}
                {days.map((d) => {
                  const cell = byDate.get(d);
                  const status = cell?.status ?? 'future';
                  const n = Number(d.slice(8));
                  const level = showLevel && cell?.status === 'done' ? num(cell.value, isEn) : null;
                  return (
                    <li key={d} title={cell?.ariaLabel} className={`grid size-8 place-items-center rounded-full ${CELL[status]}`}>
                      <span aria-hidden="true">{level ?? n}</span>
                      <span className="sr-only">{n}: {level ?? (cell ? HABIT_STATUS_META[status][lang] : isEn ? 'outside the period' : 'fuera del periodo')}</span>
                    </li>
                  );
                })}
              </ul>
            </div>
          );
        })}
      </div>
      {showLevel && counts.done ? <p className="text-sm text-muted-foreground">{isEn ? `The number in color is the level you logged that day (${count(counts.done, 'day', 'days', isEn)}).` : `El número en color es el nivel que registraste ese día (${count(counts.done, 'día', 'días', isEn)}).`}</p> : null}
    </Dialog>
  );
};
