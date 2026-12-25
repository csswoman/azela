'use client';

import React from 'react';
import { Icon } from '@/components/ui/Icon';
import { card, linkBtn, primaryBtn, softBtn } from '@/components/ui/classes';
import { MEAL_SLOTS } from '@/lib/planner/week';
import { BOARD_SLOTS, entryOn, isRest, mealOn, nextUp, petalsOf, suggestRecipes, type BoardSlot } from '@/lib/planner/weekBoard';
import { youtubeThumbnailUrl } from '@/lib/youtube';
import type { MealEntry, WorkoutEntry } from '@/services/plannerService';
import type { WeekHabitOccurrence } from '@/lib/today/todayAgenda';
import type { Planner, Spot } from '../usePlanner';
import type { DayInfo } from './dayInfo';
import { DayFlower } from './DayFlower';
import { HabitChips } from './HabitChips';
import { onSolid, SlotIcon, SlotPhoto, slotName } from './look';
import type { WeekHabits } from './useWeekHabits';

interface Props {
  isEs: boolean;
  p: Planner;
  date: string;
  info: (iso: string) => DayInfo;
  showProtein: boolean;
  phase: string;
  pictureOf: (entry: MealEntry | WorkoutEntry) => string | null;
  detailOf: (entry: MealEntry | WorkoutEntry) => string;
  onDay: (date: string) => void;
  onOpen: (spot: Spot) => void;
  onAdd: (spot: Spot) => void;
  onRecipe: (meal: MealEntry) => void;
  onFillDay: () => void;
  habits: WeekHabits | null;
  onMoveHabit: (occ: WeekHabitOccurrence) => void;
}

export const doneLabel = (slot: BoardSlot, isEs: boolean) =>
  (slot === 'workout' ? (isEs ? 'Ya lo hice' : 'Done') : (isEs ? 'Ya lo comí' : 'I ate it'));

/** One day: what comes next in big, then its five slots to check off or fill. */
export const DayView: React.FC<Props> = ({ isEs, p, date, info, showProtein, phase, pictureOf, detailOf, onDay, onOpen, onAdd, onRecipe, onFillDay, habits, onMoveHabit }) => {
  const t = p.t;
  const day = info(date);
  const next = nextUp(p.plan, date, day.isToday ? new Date().getHours() : 0);
  const nextEntry = next ? entryOn(p.plan, date, next) : undefined;
  const planned = BOARD_SLOTS.some((slot) => entryOn(p.plan, date, slot));
  const full = BOARD_SLOTS.every((slot) => entryOn(p.plan, date, slot));
  const pendingMeals = MEAL_SLOTS.some((slot) => { const m = mealOn(p.plan, date, slot); return m && !m.done; });
  const grams = showProtein ? p.dayProtein(date) : null;
  const petals = petalsOf(p.plan, date, p.today);

  const suggestions = (slot: BoardSlot): { key: string; title: string; image: string; add: () => void }[] => {
    if (slot === 'workout') {
      const used = new Set(p.workouts.map((w) => w.videoId));
      return p.videos.filter((v) => !used.has(v.id))
        .sort((a, b) => Number(b.phases.includes(phase as never)) - Number(a.phases.includes(phase as never)))
        .slice(0, 2)
        .map((v) => ({ key: v.id, title: v.title, image: youtubeThumbnailUrl(v.videoId), add: () => { const w = p.workoutChoice(v.id); if (w) void p.addWorkout(w, [date]); } }));
    }
    return suggestRecipes(p.recipes, slot, date, p.meals.map((m) => m.title), p.avoid)
      .map((r) => ({ key: r.id, title: r.title, image: r.imageUrl as string, add: () => void p.addMeal(slot, p.dishOf(r), [date]) }));
  };

  return (
    <div className="flex flex-col gap-4">
      <div role="group" aria-label={t('Días', 'Days')} className="grid grid-cols-7 gap-0.5 rounded-[30px] bg-card px-1.5 py-2.5 sm:p-3">
        {p.days.map((d) => {
          const i = info(d);
          return (
            <button key={d} type="button" aria-pressed={d === date} aria-label={i.summary} onClick={() => onDay(d)}
              className={`grid justify-items-center gap-1 rounded-[22px] px-px pb-1.5 pt-2 text-sm cursor-pointer transition-colors ${d === date ? 'bg-secondary font-semibold text-foreground' : 'font-medium text-muted-foreground hover:bg-secondary/60'}`}>
              {i.isToday ? t('Hoy', 'Today') : i.short}
              <DayFlower petals={petalsOf(p.plan, d, p.today)} label={i.number} today={i.isToday} className="w-full max-w-[78px]" />
            </button>
          );
        })}
      </div>

      <div className="grid gap-4 lg:grid-cols-2 lg:items-start">
        {next && nextEntry ? (
          <section aria-label={t('Lo siguiente', 'Up next')} className="overflow-hidden rounded-[32px] bg-card">
            <SlotPhoto src={pictureOf(nextEntry)} slot={next} iconSize={72} className="aspect-video max-h-96 w-full sm:aspect-[4/3]" />
            <div className="p-5 sm:p-6">
              <p className="text-sm text-muted-foreground">{day.isToday ? t('Lo siguiente', 'Up next') : t('Pendiente', 'Pending')}: {slotName(next, isEs).toLowerCase()}</p>
              <h2 className="mb-1.5 mt-0.5 text-2xl font-semibold leading-tight tracking-[-0.02em] text-foreground text-balance">{nextEntry.title}</h2>
              <p className="text-sm text-muted-foreground">{detailOf(nextEntry)}</p>
              <div className="mt-4 flex flex-wrap gap-2">
                <button type="button" onClick={() => p.toggle(nextEntry)} className={`${primaryBtn} flex-1`}><Icon name="check" size={18} weight="bold" />{doneLabel(next, isEs)}</button>
                {'kind' in nextEntry || !p.recipeOf(nextEntry)
                  ? <button type="button" onClick={() => onOpen({ date, slot: next })} className={`${softBtn} flex-1`}>{t('Ver opciones', 'See options')}</button>
                  : <button type="button" onClick={() => onRecipe(nextEntry)} className={`${softBtn} flex-1`}>{t('Ver receta', 'View recipe')}</button>}
              </div>
            </div>
          </section>
        ) : (
          <section className="flex flex-col items-start rounded-[32px] bg-card p-6">
            <DayFlower petals={petals} label={day.number} today={day.isToday} className="mb-3 w-36" />
            <h2 className="text-2xl font-semibold tracking-[-0.02em] text-foreground">{planned ? t('Nada pendiente', 'Nothing pending') : t('Día libre por ahora', 'A free day so far')}</h2>
            <p className="mt-1 text-sm text-muted-foreground text-pretty">
              {planned ? t('Lo que planeaste para este día ya está.', 'What you planned for this day is done.') : t('Toca una foto de la lista para añadirla, o llena el día completo.', 'Tap a picture in the list to add it, or fill the whole day.')}
            </p>
          </section>
        )}

        <section aria-labelledby="day-heading" className={`${card} min-w-0`}>
          <div className="mb-4 flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
            <div>
              <h2 id="day-heading" className="text-xl font-semibold tracking-[-0.02em] text-foreground">{day.weekday} {day.date}</h2>
              {showProtein && (
                <p className="text-sm text-muted-foreground tabular-nums">
                  {grams != null
                    ? t(`${grams} g de proteína planeados`, `${grams} g of protein planned`) + (p.proteinGoal ? t(`, tu meta es ${p.proteinGoal} g`, `, your goal is ${p.proteinGoal} g`) : '')
                    : t('Sin proteína calculada todavía', 'No protein worked out yet')}
                </p>
              )}
            </div>
            {day.phaseName && <span data-phase={day.tone ?? undefined} className="rounded-full bg-phase-soft px-3 py-1 text-[13px] font-semibold text-phase">{day.phaseName}</span>}
          </div>

          <ul className="flex flex-col gap-2">
            {BOARD_SLOTS.map((slot) => {
              const entry = entryOn(p.plan, date, slot);
              const name = slotName(slot, isEs);
              if (entry) {
                return (
                  <li key={slot} className="grid grid-cols-[62px_minmax(0,1fr)_auto] items-center gap-3.5">
                    <SlotPhoto src={pictureOf(entry)} slot={slot} icon={isRest(entry) ? 'bedtime' : undefined} className="size-[62px] rounded-full" />
                    <button type="button" onClick={() => onOpen({ date, slot })} className="min-h-[52px] rounded-2xl text-left cursor-pointer">
                      <span className="block text-sm text-muted-foreground">{name}</span>
                      <span className="block font-semibold leading-tight text-foreground">{entry.title}</span>
                      <span className="block text-sm text-muted-foreground">{detailOf(entry)}</span>
                    </button>
                    {!isRest(entry) && (
                      <button type="button" role="checkbox" aria-checked={entry.done} onClick={() => p.toggle(entry)}
                        aria-label={t(`Marcar como hecho: ${entry.title}`, `Mark as done: ${entry.title}`)}
                        className={`grid size-[46px] place-items-center rounded-full transition-colors cursor-pointer ${entry.done ? `bg-verde ${onSolid}` : 'bg-secondary text-muted-foreground hover:bg-verde-soft-alt hover:text-verde-ink'}`}>
                        <Icon name="check" size={20} weight="bold" />
                      </button>
                    )}
                  </li>
                );
              }
              return (
                <li key={slot} className="grid grid-cols-[62px_minmax(0,1fr)_auto] items-center gap-3.5">
                  <SlotIcon slot={slot} className="size-[62px]" size={24} />
                  <button type="button" disabled={p.busy} onClick={() => onAdd({ date, slot })} className="min-h-[52px] rounded-2xl text-left cursor-pointer">
                    <span className="block font-semibold leading-tight text-foreground">{name}</span>
                    <span className="block text-sm text-muted-foreground">{t('Elegir', 'Choose')}</span>
                  </button>
                  <span className="flex gap-1.5">
                    {suggestions(slot).map((s) => (
                      <button key={s.key} type="button" disabled={p.busy} onClick={s.add} title={s.title} aria-label={t(`Añadir ${s.title}`, `Add ${s.title}`)}
                        className="rounded-full cursor-pointer transition-transform motion-safe:hover:scale-105 disabled:opacity-50">
                        <SlotPhoto src={s.image} slot={slot} className="size-[46px] rounded-full" />
                      </button>
                    ))}
                    <button type="button" disabled={p.busy} onClick={() => onAdd({ date, slot })}
                      aria-label={t(`Ver más opciones: ${name.toLowerCase()}`, `See more options: ${name.toLowerCase()}`)}
                      className="grid size-[46px] place-items-center rounded-full bg-secondary text-muted-foreground transition-colors hover:bg-segmented cursor-pointer">
                      <Icon name="add" size={18} />
                    </button>
                  </span>
                </li>
              );
            })}
          </ul>

          {habits && (
            <div className="mt-5 flex flex-col gap-2.5">
              <h3 className="font-semibold text-foreground">{t('Rutinas y hábitos', 'Routines & habits')}</h3>
              {habits.byDay[date]?.length
                ? <HabitChips isEs={isEs} habits={habits.byDay[date]} onToggle={(o) => void habits.toggle(o)} onMove={onMoveHabit} />
                : <p className="text-sm text-muted-foreground">{t('Nada programado para este día.', 'Nothing scheduled for this day.')}</p>}
            </div>
          )}

          <div className="mt-4 flex flex-wrap gap-x-5">
            {!full && <button type="button" disabled={p.busy} onClick={onFillDay} className={linkBtn}><Icon name="auto_awesome" size={17} />{t('Llenar este día', 'Fill this day')}</button>}
            {pendingMeals && date < p.days[6] && <button type="button" disabled={p.busy} onClick={() => void p.shift(date)} className={linkBtn}><Icon name="move_day" size={17} />{t('Mover lo pendiente un día', 'Move pending meals a day')}</button>}
            {planned && <button type="button" disabled={p.busy} onClick={() => void p.copyDayNext(date)} className={linkBtn}><Icon name="content_copy" size={17} />{t('Copiar al día siguiente', 'Copy to the next day')}</button>}
            {planned && <button type="button" disabled={p.busy} onClick={() => void p.clearDay(date)} className={linkBtn}><Icon name="delete" size={17} />{t('Vaciar el día', 'Clear the day')}</button>}
          </div>
        </section>
      </div>
    </div>
  );
};
