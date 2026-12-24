import React from 'react';
import { Icon } from '@/components/ui/Icon';
import { toneVars } from '@/features/skincare/ui';
import { HABIT_STATUS_META, type CareProgressRange, type RoutineDayStatus, type SkincareProgressSummary } from '@/lib/summary/careProgress';
import { mondayOffset, type CareBucket } from '@/lib/summary/careTimeline';
import { CareCard } from './CareCard';
import { bucketName, monthShort, shortDay, WEEKDAY_INITIALS } from './text';

/** Status of a routine on a day, how much was done in several days (0 to 1), or nothing planned. */
type Half = RoutineDayStatus | number | null;

const HALVES = [
  { d: 'M22 4A18 18 0 0 0 22 40Z', color: 'var(--durazno)' },
  { d: 'M26 4A18 18 0 0 1 26 40Z', color: 'var(--lila)' },
];
const EMPTY = 'var(--border-separator)';

/** A circle in two halves: morning on the left, evening on the right. */
const SplitCircle: React.FC<{ morning: Half; evening: Half; className?: string }> = ({ morning, evening, className = '' }) => (
  <svg viewBox="0 0 48 44" aria-hidden="true" className={`block h-auto w-full ${className}`}>
    {HALVES.map(({ d, color }, i) => {
      const v = i === 0 ? morning : evening;
      if (v === 'skipped') return <path key={d} d={d} fill="none" stroke="var(--muted-foreground)" strokeWidth="1.5" strokeDasharray="3 3" />;
      if (v === 'pending') return <path key={d} d={d} fill="none" stroke={color} strokeWidth="2" />;
      if (v == null) return <path key={d} d={d} fill={EMPTY} opacity=".4" />;
      const share = typeof v === 'number' ? v : v === 'done' ? 1 : v === 'partial' ? 0.42 : 0;
      return <path key={d} d={d} fill={share > 0 ? `color-mix(in oklab, ${color} ${Math.round(share * 100)}%, ${EMPTY})` : EMPTY} />;
    })}
  </svg>
);

interface Props {
  isEn: boolean;
  hideNumbers: boolean;
  range: CareProgressRange;
  today: string;
  skincare: SkincareProgressSummary;
  buckets: CareBucket[];
  className?: string;
}

export const SkinCard: React.FC<Props> = ({ isEn, hideNumbers, range, today, skincare, buckets, className }) => {
  const oneDay = range.period === 'week' || range.period === 'month';
  const say = (status: RoutineDayStatus | null) => (status ? HABIT_STATUS_META[status][isEn ? 'en' : 'es'].toLowerCase() : isEn ? 'not planned' : 'sin rutina');
  const doneShare = (b: CareBucket, time: 'morning' | 'evening') => {
    const due = b.days.filter((d) => d[time] != null);
    return due.length ? due.filter((d) => d[time] === 'done').length / due.length : null;
  };
  const totals: { key: string; half: Half; n: number; es: [string, string]; en: [string, string] }[] = [
    { key: 'partial', half: 'partial', n: skincare.partial, es: ['parcial', 'parciales'], en: ['partial', 'partial'] },
    { key: 'skipped', half: 'skipped', n: skincare.skipped, es: ['omitida', 'omitidas'], en: ['skipped', 'skipped'] },
    { key: 'unlogged', half: 'unlogged', n: skincare.unlogged, es: ['sin registro', 'sin registro'], en: ['no log', 'no log'] },
  ];

  return (
    <CareCard icon="spa" tone="verde" title={isEn ? 'Skin care' : 'Piel'} href="/skincare" link={isEn ? 'Open' : 'Ver'} className={className}>
      <div className="grid grid-cols-2 gap-2">
        {skincare.slots.map((slot) => {
          const am = slot.time === 'morning';
          const when = isEn ? (am ? 'in the morning' : 'at night') : am ? 'por la mañana' : 'por la noche';
          const value = !slot.scheduled ? (isEn ? 'Not planned' : 'Sin rutina') : hideNumbers ? slot.qualitative : isEn ? `${slot.completed} of ${slot.scheduled}` : `${slot.completed} de ${slot.scheduled}`;
          return (
            <div key={slot.time} style={toneVars(am ? 'durazno' : 'lila')} className="flex items-center gap-2.5 lg:flex-col lg:items-start 2xl:flex-row 2xl:items-center rounded-2xl bg-[var(--c1)] px-3 py-2.5 text-[13px] leading-tight text-muted-foreground">
              <Icon name={am ? 'wb_sunny' : 'bedtime'} size={26} className="text-[var(--ct)]" />
              <span className="min-w-0"><b className={`block whitespace-nowrap font-semibold tracking-tight text-foreground tabular-nums ${hideNumbers || !slot.scheduled ? 'text-sm' : 'text-lg'}`}>{value}</b>{when}</span>
            </div>
          );
        })}
      </div>

      <ul className={`grid justify-items-center gap-x-1 gap-y-1.5 text-center text-[13px] text-muted-foreground tabular-nums ${oneDay ? 'grid-cols-7' : range.period === 'year' ? 'grid-cols-4' : 'grid-cols-5'}`}>
        {oneDay && WEEKDAY_INITIALS[isEn ? 'en' : 'es'].map((d, i) => <li key={`h${i}`} aria-hidden="true">{d}</li>)}
        {range.period === 'month' && Array.from({ length: mondayOffset(range.start) }, (_, i) => <li key={`p${i}`} aria-hidden="true" />)}
        {buckets.map((b) => {
          const day = b.days[0];
          const name = bucketName(b, range.period, isEn);
          const text = !day
            ? isEn ? 'still to come' : 'todavía no llega'
            : oneDay
              ? isEn ? `morning ${say(day.morning)}, night ${say(day.evening)}` : `mañana ${say(day.morning)}, noche ${say(day.evening)}`
              : '';
          return (
            <li key={b.start} title={text ? `${name}: ${text}` : name} className={`w-full max-w-11 ${b.start === today && oneDay ? 'font-semibold text-foreground' : ''}`}>
              {oneDay
                ? <SplitCircle morning={day?.morning ?? null} evening={day?.evening ?? null} />
                : <SplitCircle morning={day ? doneShare(b, 'morning') : null} evening={day ? doneShare(b, 'evening') : null} />}
              <span className="sr-only">{name}: {text}</span>
              <span aria-hidden="true" className="whitespace-nowrap">{oneDay ? Number(b.start.slice(8)) : range.period === 'year' ? monthShort(b.start, isEn) : shortDay(b.start, isEn)}</span>
            </li>
          );
        })}
      </ul>

      {(oneDay || !hideNumbers) && (
        <ul className="flex flex-wrap gap-x-4 gap-y-1.5 text-sm text-muted-foreground tabular-nums">
          {totals.map((t) => (
            <li key={t.key} className="inline-flex items-center gap-1.5">
              {oneDay && <span className="w-5"><SplitCircle morning={t.half} evening={t.half} /></span>}
              {!hideNumbers && <b className="font-semibold text-foreground">{t.n}</b>}
              {(isEn ? t.en : t.es)[!hideNumbers && t.n === 1 ? 0 : 1]}
            </li>
          ))}
        </ul>
      )}
    </CareCard>
  );
};
