'use client';

import React, { useState } from 'react';
import { Icon } from '@/components/ui/Icon';
import { BOARD_SLOTS, entryOn, isRest, petalsOf, type BoardSlot } from '@/lib/planner/weekBoard';
import type { MealEntry, WorkoutEntry } from '@/services/plannerService';
import type { WeekHabitOccurrence } from '@/lib/today/todayAgenda';
import type { Planner, Spot } from '../usePlanner';
import { DayFlower } from './DayFlower';
import { HabitChips } from './HabitChips';
import { DoneMark, SLOT, SlotIcon, SlotPhoto, slotName } from './look';
import type { WeekHabits } from './useWeekHabits';
import type { DayInfo } from './dayInfo';

interface Props {
  isEs: boolean;
  p: Planner;
  info: (iso: string) => DayInfo;
  showProtein: boolean;
  pictureOf: (entry: MealEntry | WorkoutEntry) => string | null;
  onDay: (date: string) => void;
  onOpen: (spot: Spot) => void;
  onAdd: (spot: Spot) => void;
  /** Null while the habits layer is off. */
  habits: WeekHabits | null;
  onMoveHabit: (occ: WeekHabitOccurrence) => void;
}

const same = (a: Spot | null, b: Spot) => !!a && a.date === b.date && a.slot === b.slot;

/** The week at a glance: a column per day on wide screens, a row per day on the rest. */
export const WeekBoard: React.FC<Props> = ({ isEs, p, info, showProtein, pictureOf, onDay, onOpen, onAdd, habits, onMoveHabit }) => {
  const t = p.t;
  const [dragged, setDragged] = useState<Spot | null>(null);
  const [over, setOver] = useState<Spot | null>(null);
  const hasPhases = p.days.some((d) => info(d).tone);

  const canDrop = (to: Spot) => !!dragged && !same(dragged, to) && (dragged.slot === 'workout') === (to.slot === 'workout');
  const dropProps = (to: Spot) => ({
    onDragOver: (e: React.DragEvent) => { if (canDrop(to)) { e.preventDefault(); if (!same(over, to)) setOver(to); } },
    onDragLeave: () => setOver((o) => (same(o, to) ? null : o)),
    onDrop: (e: React.DragEvent) => {
      e.preventDefault();
      const entry = dragged && canDrop(to) ? entryOn(p.plan, dragged.date, dragged.slot) : undefined;
      setDragged(null);
      setOver(null);
      if (entry) void p.moveTo(entry, to);
    },
  });

  const cell = (date: string, slot: BoardSlot, small: boolean) => {
    const spot = { date, slot };
    const entry = entryOn(p.plan, date, slot);
    const place = `${slotName(slot, isEs)}, ${info(date).label}`;
    const shape = small ? 'aspect-square w-full max-w-16 rounded-full' : 'aspect-[3/2] w-full rounded-[18px]';
    const target = !small && same(over, spot) ? 'ring-2 ring-rosa ring-offset-2 ring-offset-card' : '';
    if (!entry) {
      return (
        <button type="button" disabled={p.busy} onClick={() => onAdd(spot)} {...(small ? {} : dropProps(spot))}
          aria-label={t(`Elegir ${place.toLowerCase()}`, `Choose ${place.toLowerCase()}`)}
          className={`grid place-items-center text-muted-foreground transition-colors hover:bg-rosa-soft hover:text-vino cursor-pointer disabled:cursor-default ${date === p.today ? 'bg-card' : 'bg-secondary'} ${shape} ${target}`}>
          <Icon name="add" size={small ? 16 : 18} />
        </button>
      );
    }
    const photo = <SlotPhoto src={pictureOf(entry)} slot={slot} icon={isRest(entry) ? 'bedtime' : undefined} iconSize={small ? 20 : 28} className={shape} />;
    const label = `${place}: ${entry.title}${entry.done ? t(', hecho', ', done') : ''}`;
    if (small) {
      return (
        <button type="button" onClick={() => onOpen(spot)} aria-label={label} className="relative w-full max-w-16 rounded-full cursor-pointer">
          {photo}
          {entry.done && <DoneMark className="-right-0.5 -top-0.5 size-[21px] ring-2 ring-card" size={12} />}
        </button>
      );
    }
    return (
      <button type="button" onClick={() => onOpen(spot)} aria-label={label} title={entry.title} draggable={!p.busy}
        onDragStart={(e) => { e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', entry.title); setDragged(spot); }}
        onDragEnd={() => { setDragged(null); setOver(null); }}
        {...dropProps(spot)}
        className={`relative block w-full rounded-[18px] text-left cursor-pointer transition-opacity ${same(dragged, spot) ? 'opacity-40' : ''} ${target}`}>
        {photo}
        {entry.done && <DoneMark className="right-1.5 top-1.5 size-[26px]" size={14} />}
        <span className="mx-0.5 mb-1 mt-1.5 line-clamp-2 text-[13px] font-medium leading-tight text-foreground">{entry.title}</span>
      </button>
    );
  };

  const dayButton = (date: string, small: boolean) => {
    const day = info(date);
    const grams = showProtein ? p.dayProtein(date) : null;
    return (
      <button type="button" onClick={() => onDay(date)} aria-label={t(`Ver ${day.summary}`, `View ${day.summary}`)}
        className={`grid justify-items-center rounded-2xl leading-none cursor-pointer focus-visible:outline-2 focus-visible:outline-primary ${small ? 'gap-0.5 text-[13px] font-semibold' : 'w-full gap-1 text-sm font-medium'}`}>
        <span className={day.isToday ? 'font-semibold text-vino' : small ? 'text-foreground' : 'text-muted-foreground'}>{day.isToday ? t('Hoy', 'Today') : day.short}</span>
        <DayFlower petals={petalsOf(p.plan, date, p.today)} label={day.number} today={day.isToday} className={small ? 'w-[52px] sm:w-16' : 'w-full max-w-24'} />
        {hasPhases && <span data-phase={day.tone ?? undefined} title={day.phaseName} className={`size-1.5 rounded-full ${day.tone ? 'bg-phase' : 'bg-transparent'}`} />}
        {!small && <span className="min-h-4 text-[13px] text-muted-foreground tabular-nums">{grams != null ? t(`${grams} g prot.`, `${grams} g prot.`) : ''}</span>}
      </button>
    );
  };

  const habitsOf = (date: string, stacked: boolean) => habits && (habits.byDay[date]?.length ?? 0) > 0 && (
    <HabitChips isEs={isEs} habits={habits.byDay[date]} stacked={stacked} onToggle={(o) => void habits.toggle(o)} onMove={onMoveHabit} />
  );

  return (
    <section aria-label={t('Tu semana', 'Your week')} aria-busy={p.busy} className="rounded-[32px] bg-card px-2.5 py-3.5 sm:p-5">
      {/* A column per day */}
      <div className="hidden xl:grid grid-cols-[5.5rem_repeat(7,minmax(0,1fr))] gap-x-3 gap-y-2.5">
        {p.days.map((date, i) => date === p.today && (
          <span key={date} aria-hidden style={{ gridColumn: i + 2, gridRow: `1 / span ${habits ? 7 : 6}` }} className="-mx-1.5 -my-2 rounded-[26px] bg-rosa-soft" />
        ))}
        {BOARD_SLOTS.map((slot, i) => (
          <span key={slot} style={{ gridColumn: 1, gridRow: i + 2 }} className="flex flex-col items-center gap-1.5 self-start pt-3 text-[13px] font-medium text-muted-foreground">
            <SlotIcon slot={slot} />
            {slotName(slot, isEs)}
          </span>
        ))}
        {p.days.map((date, i) => (
          <div key={date} role="group" aria-label={info(date).label} className="contents">
            <div style={{ gridColumn: i + 2, gridRow: 1 }} className="relative">{dayButton(date, false)}</div>
            {BOARD_SLOTS.map((slot, row) => (
              <div key={slot} style={{ gridColumn: i + 2, gridRow: row + 2 }} className="relative min-w-0">{cell(date, slot, false)}</div>
            ))}
            {habits && <div style={{ gridColumn: i + 2, gridRow: 7 }} className="relative min-w-0 pt-1">{habitsOf(date, true)}</div>}
          </div>
        ))}
        {habits && (
          <span style={{ gridColumn: 1, gridRow: 7 }} className="flex flex-col items-center gap-1.5 self-start pt-2 text-[13px] font-medium text-muted-foreground">
            <span aria-hidden className="grid size-11 place-items-center rounded-full bg-verde-soft-alt text-verde-ink"><Icon name="checklist" size={20} /></span>
            {t('Hábitos', 'Habits')}
          </span>
        )}
      </div>

      {/* A row per day */}
      <div className="flex flex-col gap-1 xl:hidden">
        <div aria-hidden className="grid grid-cols-[58px_repeat(5,minmax(0,1fr))] gap-1.5 px-1 pb-0.5 sm:grid-cols-[84px_repeat(5,minmax(0,1fr))]">
          <span />
          {BOARD_SLOTS.map((slot) => <Icon key={slot} name={SLOT[slot].icon} size={20} className={`justify-self-center ${SLOT[slot].ink}`} />)}
        </div>
        {p.days.map((date) => (
          <div key={date} role="group" aria-label={info(date).label} className={`rounded-3xl p-1 ${date === p.today ? 'bg-rosa-soft' : ''}`}>
            <div className="grid grid-cols-[58px_repeat(5,minmax(0,1fr))] items-center gap-1.5 sm:grid-cols-[84px_repeat(5,minmax(0,1fr))]">
              {dayButton(date, true)}
              {BOARD_SLOTS.map((slot) => <div key={slot} className="grid justify-items-center">{cell(date, slot, true)}</div>)}
            </div>
            {habits && <div className="px-1.5 pb-1.5 pt-2 empty:hidden">{habitsOf(date, false)}</div>}
          </div>
        ))}
      </div>

      {habits?.empty && <p className="mx-1.5 mt-3 text-sm text-muted-foreground">{t('No hay hábitos programados esta semana.', 'No habits scheduled this week.')}</p>}
      <p className="mx-1.5 mt-3 text-sm text-muted-foreground text-pretty">
        <span className="hidden xl:inline">{t('Arrastra una foto a otro día para moverla. ', 'Drag a picture to another day to move it. ')}</span>
        {t('Cada pétalo es un espacio del día: suave si está planeado, lleno si ya lo hiciste.', 'Each petal is a slot of the day: soft when planned, full once done.')}
        {hasPhases && t(' El punto indica la fase estimada de tu ciclo.', ' The dot shows the estimated phase of your cycle.')}
      </p>
    </section>
  );
};
