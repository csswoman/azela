'use client';

import React from 'react';
import { Icon } from '@/components/ui/Icon';
import { InfoTooltip } from '@/components/ui/InfoTooltip';
import { ProgressRing } from '@/components/ui/ProgressRing';
import { primaryBtn } from '@/components/ui/classes';
import { entryOn, nextUp } from '@/lib/planner/weekBoard';
import type { MealEntry, WorkoutEntry } from '@/services/plannerService';
import type { Planner, Spot } from '../usePlanner';
import { doneLabel } from './DayView';
import { SlotPhoto, slotName } from './look';

/** What comes next today. In other weeks, how much is left to plan. */
export const NextCard: React.FC<{
  isEs: boolean; p: Planner; onOpen: (spot: Spot) => void;
  pictureOf: (entry: MealEntry | WorkoutEntry) => string | null; detailOf: (entry: MealEntry | WorkoutEntry) => string;
}> = ({ isEs, p, onOpen, pictureOf, detailOf }) => {
  const t = p.t;
  const thisWeek = p.days.includes(p.today);
  const slot = thisWeek ? nextUp(p.plan, p.today, new Date().getHours()) : null;
  const entry = slot ? entryOn(p.plan, p.today, slot) : undefined;
  const empty = p.emptySpots.length;
  if (!slot || !entry) {
    return (
      <section className="flex items-center gap-4 rounded-[30px] bg-rosa-soft p-3.5">
        <span aria-hidden className="grid size-[92px] shrink-0 place-items-center rounded-3xl bg-card text-verde-ink"><Icon name="check" size={32} /></span>
        <div>
          <h2 className="text-[19px] font-semibold leading-tight tracking-[-0.02em] text-foreground">
            {thisWeek ? t('Nada pendiente para hoy', 'Nothing pending today') : p.days[6] < p.today ? t('Así fue esa semana', 'How that week went') : t('Una semana por delante', 'A week ahead')}
          </h2>
          <p className="mt-0.5 text-sm text-muted-foreground">
            {empty === 0 ? t('Todos los espacios están planeados.', 'Every slot is planned.') : t(`${empty} ${empty === 1 ? 'espacio sin planear' : 'espacios sin planear'}.`, `${empty} ${empty === 1 ? 'slot' : 'slots'} with no plan.`)}
          </p>
        </div>
      </section>
    );
  }
  return (
    <section aria-label={t('Lo siguiente hoy', 'Up next today')} className="grid grid-cols-[92px_minmax(0,1fr)] items-center gap-x-4 gap-y-3 rounded-[30px] bg-rosa-soft p-3.5">
      <SlotPhoto src={pictureOf(entry)} slot={slot} iconSize={32} className="size-[92px] rounded-3xl" />
      <div className="min-w-0">
        <p className="text-sm text-muted-foreground">{t('Lo siguiente hoy', 'Up next today')}: {slotName(slot, isEs).toLowerCase()}</p>
        <h2 className="line-clamp-2 text-[19px] font-semibold leading-tight tracking-[-0.02em] text-foreground">{entry.title}</h2>
        <p className="text-sm text-muted-foreground">{detailOf(entry)}</p>
      </div>
      <div className="col-span-2 flex gap-2">
        <button type="button" onClick={() => p.toggle(entry)} className={`${primaryBtn} flex-1`}><Icon name="check" size={18} weight="bold" />{doneLabel(slot, isEs)}</button>
        <button type="button" onClick={() => onOpen({ date: p.today, slot })}
          className="min-h-11 flex-1 rounded-full bg-card px-4 text-sm font-semibold text-foreground transition-colors hover:bg-segmented cursor-pointer">{t('Ver opciones', 'See options')}</button>
      </div>
    </section>
  );
};

/** Done this week and planned protein, as rings. */
export const WeekRings: React.FC<{ p: Planner; showProtein: boolean }> = ({ p, showProtein }) => {
  const t = p.t;
  return (
    <section aria-label={t('Resumen de la semana', 'Week summary')} className={`grid items-center gap-2 rounded-[30px] bg-card p-3.5 sm:px-5 ${showProtein ? 'grid-cols-2' : 'grid-cols-1'}`}>
      <div className="flex min-w-0 items-center gap-3">
        <ProgressRing value={p.done} goal={p.planned} width={10} stroke="stroke-verde" className="size-16"><Icon name="check" size={22} className="text-verde-ink" /></ProgressRing>
        <p className="text-sm leading-tight text-muted-foreground tabular-nums">
          <strong className="block text-2xl font-semibold leading-tight tracking-[-0.03em] text-foreground">{p.done}</strong>
          {t(`de ${p.planned} hechos`, `of ${p.planned} done`)}
        </p>
      </div>
      {showProtein && (
        <div className="flex min-w-0 items-center gap-3">
          <ProgressRing value={p.avgProtein ?? 0} goal={p.proteinGoal ?? 0} width={10} className="size-16"><Icon name="egg" size={22} className="text-vino" /></ProgressRing>
          <div className="min-w-0 text-sm leading-tight text-muted-foreground tabular-nums">
            <strong className="block text-2xl font-semibold leading-tight tracking-[-0.03em] text-foreground">{p.avgProtein != null ? `${p.avgProtein} g` : '—'}</strong>
            {t('proteína al día', 'protein a day')}{p.proteinGoal ? t(`, meta ${p.proteinGoal} g`, `, goal ${p.proteinGoal} g`) : ''}
            <InfoTooltip label={t('Cómo se calcula la proteína', 'How protein is worked out')}>
              {t('Es el promedio por día de la proteína de las recetas de tu semana. Los platos sin datos nutricionales no suman.', "The daily average of the protein in this week's recipes. Dishes without nutrition data are not counted.")}
            </InfoTooltip>
          </div>
        </div>
      )}
    </section>
  );
};
