'use client';

import React, { useId, useMemo, useState } from 'react';
import Link from 'next/link';
import { Icon } from '@/components/ui/Icon';
import { Dialog } from '@/components/ui/Dialog';
import { toneVars } from '@/features/skincare/ui';
import type {
  CareProgressRange, HabitsProgressSummary, MovementProgressSummary, NutritionProgressSummary, SkincareProgressSummary,
} from '@/lib/summary/careProgress';
import { careShares, careTotals, type CareArea, type CareBucket } from '@/lib/summary/careTimeline';
import { AREAS, bucketName, cap, count, monthName, monthShort, num, periodWords, shortDay, weekday } from './text';

interface CareRingProps {
  isEn: boolean;
  hideNumbers: boolean;
  range: CareProgressRange;
  buckets: CareBucket[];
  movement: MovementProgressSummary;
  nutrition: NutritionProgressSummary;
  skincare: SkincareProgressSummary;
  habits: HabitsProgressSummary;
}

const C = 220;
/** Degrees left open at the top, for the icons. */
const GAP = 24;
const radius = (track: number) => 203 - track * 33;

function arc(r: number, from: number, to: number): string {
  const p = (deg: number) => {
    const a = ((deg - 90) * Math.PI) / 180;
    return `${(C + r * Math.cos(a)).toFixed(2)} ${(C + r * Math.sin(a)).toFixed(2)}`;
  };
  return `M${p(from)}A${r} ${r} 0 ${to - from > 180 ? 1 : 0} 1 ${p(to)}`;
}

/** Piece of the ring under the pointer. */
function pieceAt(e: React.PointerEvent<HTMLElement>, pieces: number): number | null {
  const box = e.currentTarget.getBoundingClientRect();
  const x = ((e.clientX - box.left) / box.width) * 440 - C;
  const y = ((e.clientY - box.top) / box.height) * 440 - C;
  const distance = Math.hypot(x, y);
  if (distance < 86 || distance > 222) return null;
  const angle = ((Math.atan2(y, x) * 180) / Math.PI + 450) % 360;
  if (angle < GAP / 2 || angle > 360 - GAP / 2) return null;
  return Math.min(pieces - 1, Math.floor(((angle - GAP / 2) / (360 - GAP)) * pieces));
}

/** The four cares at a glance: one ring each, one piece per day, week or month. */
export const CareRing: React.FC<CareRingProps> = ({ isEn, hideNumbers, range, buckets, movement, nutrition, skincare, habits }) => {
  const id = useId();
  const [picked, setPicked] = useState<number | null>(null);
  const [area, setArea] = useState<CareArea | null>(null);
  const [showTable, setShowTable] = useState(false);
  const { period } = range;
  const oneDay = period === 'week' || period === 'month';
  const shares = useMemo(() => buckets.map((b) => (b.days.length ? careShares(b.days) : null)), [buckets]);

  const nothing = !movement.sessions && !nutrition.loggedMealsTotal && !nutrition.plannedDone && !skincare.completed && !skincare.partial && !habits.totalDone && !habits.totalPartial;
  const starting = nothing && range.offset === 0;

  /* ------------------------------------------------------------- Words */

  const say = (i: number | null): string => {
    if (i == null) {
      const piece = period === 'year' ? (isEn ? 'a month' : 'un mes') : period === '3m' ? (isEn ? 'seven days' : 'siete días') : (isEn ? 'a day' : 'un día');
      return isEn
        ? `Each ring is one kind of care and each piece is ${piece}. The more color, the more you did. Pick one to see what happened.`
        : `Cada anillo es un cuidado y cada tramo, ${piece}. Más color es más cumplido. Elige uno para ver qué pasó.`;
    }
    const b = buckets[i];
    const name = bucketName(b, period, isEn);
    if (!b.days.length) return isEn ? `${name}: still to come.` : `${name}: todavía no llega.`;
    const t = careTotals(b.days);
    const parts: string[] = [];
    if (hideNumbers) {
      const share = shares[i]!;
      for (const a of AREAS) if (share[a.id] > 0) parts.push((isEn ? a.en : a.es).toLowerCase());
    } else {
      if (t.minutes) parts.push(isEn ? `${num(t.minutes, isEn)} min of movement` : `${num(t.minutes, isEn)} min de movimiento`);
      else if (t.activeDays) parts.push(isEn ? count(t.activeDays, 'active day', 'active days', isEn) : count(t.activeDays, 'día activo', 'días activos', isEn));
      if (t.planned) parts.push(isEn ? `${t.plannedDone} of ${t.planned} planned meals` : `${t.plannedDone} de ${t.planned} comidas del plan`);
      if (t.freeIntakes) parts.push(isEn ? count(t.freeIntakes, 'free meal', 'free meals', isEn) : count(t.freeIntakes, 'comida libre', 'comidas libres', isEn));
      if (t.routinesDone) parts.push(isEn ? `${t.routinesDone} of ${t.routines} skin routines` : `${t.routinesDone} de ${t.routines} rutinas de piel`);
      if (t.habitsDone) parts.push(isEn ? `${t.habitsDone} of ${t.habitsDue} habits` : `${t.habitsDone} de ${t.habitsDue} hábitos`);
    }
    return `${name}: ${parts.length ? parts.join(', ') : isEn ? 'no records' : 'sin registros'}.`;
  };

  const headline = (() => {
    if (starting) return isEn ? 'Your first ring starts with just one thing' : 'Tu primer anillo empieza con una sola cosa';
    if (nothing) return isEn ? 'No records in these dates' : 'Sin registros en estas fechas';
    const now = periodWords(range, isEn).now;
    if (hideNumbers) return isEn ? `${now} at a glance` : `${now}, de un vistazo`;
    const more = movement.activeDays - movement.prevActiveDays;
    if (range.offset === 0 && more > 0 && movement.prevActiveDays > 0) {
      return isEn
        ? `${now} you moved ${count(more, 'day', 'days', isEn)} more than before`
        : `${now} te moviste ${count(more, 'día', 'días', isEn)} más que antes`;
    }
    if (range.offset === 0 && skincare.prevCompleted > 0 && skincare.completed > skincare.prevCompleted) {
      return isEn ? `${now} you took more care of your skin than before` : `${now} cuidaste tu piel más que antes`;
    }
    if (movement.activeDays > 0) {
      return isEn
        ? `${now} you moved on ${movement.activeDays} of ${range.elapsedDays} days`
        : `${now} te moviste ${movement.activeDays} de ${range.elapsedDays} días`;
    }
    return isEn ? `${now} at a glance` : `${now}, de un vistazo`;
  })();

  const before = (text: string | number) => (isEn ? `before: ${text}` : `antes: ${text}`);
  const of = (a: number, b: number) => (b === 0 ? (isEn ? 'no data' : 'sin datos') : `${num(a, isEn)} ${isEn ? 'of' : 'de'} ${num(b, isEn)}`);
  const prevHabits = habits.items.reduce((s, i) => [s[0] + i.prevDone, s[1] + i.prevScheduled], [0, 0]);
  const tiles: Record<CareArea, { value: string; of?: string; label: string; hint: string }> = {
    skin: skincare.emptyReason
      ? { value: '–', label: isEn ? 'no routine planned' : 'sin rutina prevista', hint: before(of(skincare.prevCompleted, skincare.prevScheduled)) }
      : { value: num(skincare.completed, isEn), of: num(skincare.scheduled, isEn), label: isEn ? 'full routines' : 'rutinas completas', hint: before(of(skincare.prevCompleted, skincare.prevScheduled)) },
    movement: { value: num(movement.activeDays, isEn), label: isEn ? (movement.activeDays === 1 ? 'active day' : 'active days') : movement.activeDays === 1 ? 'día activo' : 'días activos', hint: before(num(movement.prevActiveDays, isEn)) },
    nutrition: nutrition.emptyReason
      ? { value: num(nutrition.freeIntakes, isEn), label: isEn ? 'free meals, no plan' : 'comidas libres, sin plan', hint: before(num(nutrition.prevFreeIntakes, isEn)) }
      : { value: num(nutrition.plannedDone, isEn), of: num(nutrition.plannedTotal, isEn), label: isEn ? 'planned meals' : 'comidas del plan', hint: before(of(nutrition.prevPlannedDone, nutrition.prevPlannedTotal)) },
    habits: habits.emptyReason
      ? { value: '–', label: isEn ? 'nothing planned' : 'nada previsto', hint: before(of(prevHabits[0], prevHabits[1])) }
      : { value: num(habits.totalDone, isEn), of: num(habits.totalScheduled, isEn), label: isEn ? 'habits done' : 'hábitos cumplidos', hint: before(of(prevHabits[0], prevHabits[1])) },
  };
  const inWords: Record<CareArea, { value: string; hint: string }> = {
    skin: { value: skincare.qualitative, hint: skincare.partial > 0 ? (isEn ? 'Includes some partial routines' : 'Incluye algunas rutinas parciales') : before(skincare.qualitativePrev.toLowerCase()) },
    movement: { value: movement.qualitative, hint: before(movement.qualitativePrev.toLowerCase()) },
    nutrition: { value: nutrition.qualitative, hint: nutrition.emptyReason ? (isEn ? 'No planned meals in this period' : 'No hay comidas planificadas en este periodo') : before(nutrition.qualitativePrev.toLowerCase()) },
    habits: {
      value: habits.emptyReason
        ? isEn ? 'No planned activities' : 'Sin actividades previstas'
        : habits.totalUnlogged > 0
          ? isEn ? 'Some days without logs' : 'Algunos días sin registro'
          : isEn ? 'Steady tracking' : 'Seguimiento constante',
      hint: isEn ? 'Rest days are not counted' : 'Los descansos no cuentan',
    },
  };
  const starters: Record<CareArea, { text: string; href: string }> = {
    skin: { text: isEn ? 'Open my routine' : 'Abrir mi rutina', href: '/skincare' },
    movement: { text: isEn ? 'Choose a workout' : 'Elegir una rutina', href: '/routines' },
    nutrition: { text: isEn ? 'Plan my meals' : 'Planificar mis comidas', href: '/planner' },
    habits: { text: isEn ? 'Check off a habit' : 'Marcar un hábito', href: '/skincare' },
  };

  /* -------------------------------------------------------------- Ring */

  const step = (360 - GAP) / buckets.length;
  const move = (e: React.KeyboardEvent) => {
    const d = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1 }[e.key];
    if (e.key === 'Escape') setPicked(null);
    if (!d) return;
    e.preventDefault();
    setPicked((p) => (p == null ? (d > 0 ? 0 : buckets.length - 1) : Math.max(0, Math.min(buckets.length - 1, p + d))));
  };
  const center = (() => {
    if (picked != null) {
      const b = buckets[picked];
      if (oneDay) return { small: cap(weekday(b.start, isEn)), big: String(Number(b.start.slice(8))) };
      if (period === 'year') return { small: b.start.slice(0, 4), big: cap(monthShort(b.start, isEn)) };
      return { small: isEn ? 'From' : 'Desde el', big: shortDay(b.start, isEn) };
    }
    if (period === 'month') return { small: cap(monthName(range.start, isEn)), big: range.isOpen ? `${isEn ? 'Day' : 'Día'} ${Number(range.end.slice(8))}` : range.start.slice(0, 4) };
    if (period === 'week') return { small: isEn ? 'Week of' : 'Semana del', big: shortDay(range.start, isEn) };
    if (period === '3m') return { small: isEn ? 'Quarter' : 'Trimestre', big: `${monthShort(range.start, isEn)} ${isEn ? 'to' : 'a'} ${monthShort(range.fullEnd, isEn)}` };
    return { small: isEn ? 'Year' : 'Año', big: range.start.slice(0, 4) };
  })();

  return (
    <section aria-labelledby={`${id}-title`} className="rounded-card bg-card p-5 pt-6 sm:p-6 lg:p-8 min-w-0">
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)] lg:items-center lg:gap-8 xl:gap-12">
        <div
          role="slider"
          tabIndex={0}
          aria-label={isEn ? 'Pieces of the ring' : 'Tramos del anillo'}
          aria-valuemin={0}
          aria-valuemax={buckets.length}
          aria-valuenow={picked == null ? 0 : picked + 1}
          aria-valuetext={say(picked)}
          onKeyDown={move}
          onPointerMove={(e) => { if (e.pointerType === 'mouse') { const i = pieceAt(e, buckets.length); if (i != null) setPicked(i); } }}
          onPointerDown={(e) => { const i = pieceAt(e, buckets.length); setPicked(e.pointerType !== 'mouse' && i === picked ? null : i); }}
          onPointerLeave={(e) => { if (e.pointerType === 'mouse') setPicked(null); }}
          className="relative mx-auto aspect-square w-full max-w-[440px] touch-pan-y cursor-pointer rounded-full focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-primary"
        >
          <svg viewBox="0 0 440 440" aria-hidden="true" className="block size-full overflow-visible">
            {AREAS.map((a, track) => {
              const r = radius(track);
              const space = Math.min(step * 0.32, ((buckets.length > 20 ? 3 : 4) / r) * 57.3);
              return (
                <g key={a.id} style={toneVars(a.tone)} opacity={area && area !== a.id ? 0.22 : 1} className="transition-opacity duration-200 motion-reduce:transition-none">
                  {buckets.map((b, i) => {
                    const share = shares[i]?.[a.id] ?? 0;
                    const from = GAP / 2 + i * step + space / 2;
                    const on = picked === i;
                    return (
                      <path
                        key={b.start}
                        d={arc(r, from, from + step - space)}
                        fill="none"
                        strokeWidth={on ? 31 : 26}
                        stroke={share > 0 ? `color-mix(in oklab, var(--c) ${Math.round(22 + 78 * share)}%, var(--border-separator))` : 'var(--border-separator)'}
                        opacity={!shares[i] ? 0.38 : picked == null || on ? 1 : 0.55}
                        className="transition-opacity duration-200 motion-reduce:transition-none"
                      />
                    );
                  })}
                  <Icon name={a.icon} size={20} x={C - 10} y={C - r - 10} weight="bold" color="var(--ct)" />
                </g>
              );
            })}
          </svg>
          <div className="pointer-events-none absolute inset-[31%] grid place-content-center justify-items-center text-center text-[13px] leading-tight text-muted-foreground">
            <span>{center.small}</span>
            <b className="mt-0.5 text-[clamp(1.5rem,6.5vw,2.25rem)] md:text-3xl lg:text-4xl font-semibold leading-none tracking-tight text-foreground whitespace-nowrap">{center.big}</b>
            {picked != null && (
              <span className="mt-2 flex gap-1">
                {AREAS.map((a) => (
                  <span key={a.id} style={toneVars(a.tone)} className={`size-6 rounded-full grid place-items-center ${(shares[picked]?.[a.id] ?? 0) >= 0.5 ? 'bg-[var(--c)] text-white dark:text-[#2A1A22]' : 'bg-secondary text-muted-foreground'}`}>
                    <Icon name={a.icon} size={14} />
                  </span>
                ))}
              </span>
            )}
          </div>
        </div>

        <div className="flex min-w-0 flex-col gap-4">
          <h2 id={`${id}-title`} className="text-[1.75rem] sm:text-4xl lg:text-[2.5rem] font-semibold leading-[1.08] tracking-[-0.03em] text-foreground text-balance">{headline}</h2>
          <div role="group" aria-label={starting ? (isEn ? 'Where to start' : 'Por dónde empezar') : (isEn ? 'Highlight one kind of care' : 'Resaltar un cuidado')} className="grid grid-cols-2 gap-2 lg:gap-3">
            {AREAS.map((a) => {
              const name = (
                <span className="flex items-center gap-1.5 text-sm font-semibold text-[var(--ct)]"><Icon name={a.icon} size={20} />{isEn ? a.en : a.es}</span>
              );
              const base = 'flex min-h-[8.5rem] min-w-0 flex-col justify-between gap-3 rounded-2xl bg-[var(--c1)] p-3.5 lg:p-4 text-left text-foreground ring-inset transition-shadow focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary';
              if (starting) {
                return (
                  <Link key={a.id} href={starters[a.id].href} style={toneVars(a.tone)} className={`${base} hover:ring-2 hover:ring-[var(--c)]`}>
                    {name}
                    <span className="flex items-end justify-between gap-2 text-lg font-semibold leading-tight tracking-tight">{starters[a.id].text}<Icon name="arrow_forward" size={20} /></span>
                  </Link>
                );
              }
              return (
                <button key={a.id} type="button" aria-pressed={area === a.id} onClick={() => setArea((v) => (v === a.id ? null : a.id))} style={toneVars(a.tone)} className={`${base} cursor-pointer ${area === a.id ? 'ring-2 ring-[var(--c)]' : ''}`}>
                  {name}
                  {hideNumbers ? (
                    <span className="text-[13px] leading-snug text-muted-foreground"><b className="mb-1 block text-lg font-semibold leading-tight tracking-tight text-foreground">{inWords[a.id].value}</b>{inWords[a.id].hint}</span>
                  ) : (
                    <span className="text-sm leading-tight tabular-nums">
                      <b className="mb-1 block text-3xl lg:text-4xl font-semibold leading-none tracking-tight">
                        {tiles[a.id].value}{tiles[a.id].of && <small className="text-base font-medium tracking-normal text-muted-foreground"> {isEn ? 'of' : 'de'} {tiles[a.id].of}</small>}
                      </b>
                      {tiles[a.id].label}
                      <span className="mt-0.5 block text-[13px] text-muted-foreground">{tiles[a.id].hint}</span>
                    </span>
                  )}
                </button>
              );
            })}
          </div>
          <p className="min-h-10 text-sm text-muted-foreground text-pretty">{say(picked)}</p>
          {!hideNumbers && !nothing && (
            <button type="button" onClick={() => setShowTable(true)} className="-mt-3 self-start min-h-11 text-sm font-semibold text-vino underline underline-offset-4 cursor-pointer">
              {isEn ? 'See the data in a table' : 'Ver los datos en tabla'}
            </button>
          )}
        </div>
      </div>

      {showTable && (
        <Dialog title={isEn ? 'Your data' : 'Tus datos'} size="md" onClose={() => setShowTable(false)}>
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-sm tabular-nums text-foreground">
              <thead>
                <tr className="text-right">
                  <th scope="col" className="p-2 text-left font-semibold">{period === 'year' ? (isEn ? 'Month' : 'Mes') : oneDay ? (isEn ? 'Day' : 'Día') : (isEn ? 'Dates' : 'Fechas')}</th>
                  <th scope="col" className="p-2 font-semibold">Min</th>
                  <th scope="col" className="p-2 font-semibold">{isEn ? 'Meals' : 'Comidas'}</th>
                  <th scope="col" className="p-2 font-semibold">{isEn ? 'Skin' : 'Piel'}</th>
                  <th scope="col" className="p-2 font-semibold">{isEn ? 'Habits' : 'Hábitos'}</th>
                </tr>
              </thead>
              <tbody>
                {buckets.filter((b) => b.days.length).map((b) => {
                  const t = careTotals(b.days);
                  const pair = (a: number, n: number) => (n ? `${a}/${n}` : '–');
                  return (
                    <tr key={b.start} className="text-right odd:bg-secondary">
                      <th scope="row" className="rounded-l-xl p-2 text-left font-normal">{oneDay ? shortDay(b.start, isEn) : bucketName(b, period, isEn)}</th>
                      <td className="p-2">{t.minutes}</td>
                      <td className="p-2">{t.planned ? pair(t.plannedDone, t.planned) : t.freeIntakes || '–'}</td>
                      <td className="p-2">{pair(t.routinesDone, t.routines)}</td>
                      <td className="rounded-r-xl p-2">{pair(t.habitsDone, t.habitsDue)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Dialog>
      )}
    </section>
  );
};
