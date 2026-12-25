'use client';

import { useRouter } from 'next/navigation';
import React, { useEffect, useState } from 'react';
import { Dialog } from '@/components/ui/Dialog';
import { Icon } from '@/components/ui/Icon';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import { linkBtn, primaryBtn } from '@/components/ui/classes';
import { RecipeDetailModal } from '@/features/health/components/RecipeDetailModal';
import { usesHormonalContraception } from '@/features/setup/onboarding';
import { useCycleInfo } from '@/hooks/useCycleInfo';
import { useDisplayPrefs } from '@/hooks/useDisplayPrefs';
import { useOnboardingAnswers } from '@/hooks/useOnboardingAnswers';
import { useLanguage } from '@/i18n/LanguageContext';
import type { BloomTone } from '@/lib/cycle/bloom';
import type { AdaptiveTarget } from '@/lib/exercise/adaptiveMovement';
import { applyMovementEntriesLocally, estimateAppliedEntries } from '@/lib/planner/shopping';
import { addDays, MEAL_SLOTS, parseISODate, weekStartOf } from '@/lib/planner/week';
import { dayCount, entryOn, isRest, petalsOf, type BoardSlot } from '@/lib/planner/weekBoard';
import { phaseIsUnreliable } from '@/lib/today/dailyPlan';
import type { WeekHabitOccurrence } from '@/lib/today/todayAgenda';
import { youtubeThumbnailUrl } from '@/lib/youtube';
import {
  deleteMenuTemplate, listMenuTemplates, listPantry, moveWorkoutToDate, saveMenuTemplate, saveWorkout,
  type MealEntry, type MenuTemplate, type WorkoutEntry,
} from '@/services/plannerService';
import { addMissingRecipeItemsToShopping, applyInventoryOperation } from '@/services/shoppingService';
import type { VideoPhase } from '@/types/exercises';
import type { LibraryRecipe } from '@/types/recipes';
import AdaptWorkoutModal from './AdaptWorkoutModal';
import { BatchDialog } from './board/BatchFields';
import { DayChips } from './board/DayChips';
import type { DayInfo } from './board/dayInfo';
import { DayView } from './board/DayView';
import { EmptyWeek, FillWeekDialog, type FillWay } from './board/FillWeek';
import { ItemSheet } from './board/ItemSheet';
import { KitchenCards } from './board/KitchenCards';
import { onSolid, OptionRow, slotName, SLOT } from './board/look';
import { useWeekHabits } from './board/useWeekHabits';
import { WeekBoard } from './board/WeekBoard';
import { NextCard, WeekRings } from './board/WeekSummary';
import { CookRecipeModal } from './CookRecipeModal';
import MealPicker from './MealPicker';
import MenuTemplatesDialog from './MenuTemplatesDialog';
import PostWorkoutFeelModal from './PostWorkoutFeelModal';
import { usePlanner, type Spot } from './usePlanner';
import WorkoutPicker, { INTENSITY } from './WorkoutPicker';

const PHASE_NAMES: Record<BloomTone, { es: string; en: string }> = {
  menstrual: { es: 'Fase menstrual', en: 'Menstrual phase' },
  follicular: { es: 'Fase folicular', en: 'Follicular phase' },
  ovulation: { es: 'Fase ovulatoria', en: 'Ovulatory phase' },
  luteal: { es: 'Fase lútea', en: 'Luteal phase' },
};

type Open =
  | { is: 'pick'; spot: Spot; query?: string }
  | { is: 'item'; spot: Spot }
  /** `sheet` returns to the dish's options when the recipe closes. */
  | { is: 'recipe'; meal: MealEntry; recipe: LibraryRecipe; sheet: boolean }
  | { is: 'cook'; title: string; ingredients: string[]; factor: number }
  | { is: 'adapt' | 'rate'; workout: WorkoutEntry }
  | { is: 'fill'; day?: string; way?: FillWay }
  | { is: 'habit'; habit: WeekHabitOccurrence }
  | { is: 'more' | 'menus' | 'batches' };

const WeeklyPlanner: React.FC = () => {
  const { language } = useLanguage();
  const isEs = language === 'es';
  const lang = isEs ? 'es' : 'en';
  const router = useRouter();
  const { hideNumbers } = useDisplayPrefs();
  const showProtein = !hideNumbers;
  const { cycleInfo } = useCycleInfo();
  const answers = useOnboardingAnswers();
  const phaseReliable = !!cycleInfo && !cycleInfo.paused && !phaseIsUnreliable({ ...cycleInfo, hormonal: usesHormonalContraception(answers) });
  const phase = phaseReliable ? cycleInfo.phase : '';

  const [weekStart, setWeekStart] = useState(() => {
    if (typeof window !== 'undefined') {
      const w = new URLSearchParams(window.location.search).get('week');
      if (w && /^\d{4}-\d{2}-\d{2}$/.test(w)) return weekStartOf(parseISODate(w));
    }
    return weekStartOf();
  });
  const [view, setView] = useState<'day' | 'week'>('week');
  const [chosenDay, setChosenDay] = useState<string | null>(null);
  const [showHabits, setShowHabits] = useState(() =>
    typeof window !== 'undefined' && (new URLSearchParams(window.location.search).get('layers') ?? '').split(',').includes('habits'));
  const [open, setOpen] = useState<Open | null>(null);
  const [templates, setTemplates] = useState<MenuTemplate[] | null>(null);
  const [templatesError, setTemplatesError] = useState<string | null>(null);
  const close = () => setOpen(null);

  useEffect(() => {
    // Seven days with pictures need room: smaller screens start on today.
    if (window.matchMedia('(max-width: 1023px)').matches) setView('day');
    // The shopping list moved to Nutrition; older links to it still arrive here.
    const params = new URLSearchParams(window.location.search);
    if (params.get('tab') === 'shopping' || window.location.hash === '#grocery-title') router.replace(`/nutrition?tab=shopping&week=${weekStart}`);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // ---- Dates in words
  const noDots = (s: string) => s.replace(/\./g, '');
  const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
  const format = (iso: string, options: Intl.DateTimeFormatOptions) => noDots(parseISODate(iso).toLocaleDateString(lang, options));
  const shortDate = (iso: string) => (isEs ? `${parseISODate(iso).getDate()} ${format(iso, { month: 'short' })}` : format(iso, { month: 'short', day: 'numeric' }));
  const dayLabel = (iso: string) => `${format(iso, { weekday: 'long' })} ${parseISODate(iso).getDate()}`;

  const p = usePlanner({ weekStart, isEs, phase, dayLabel });
  const { t, days, today } = p;
  const thisWeek = weekStartOf(parseISODate(today));
  const day = chosenDay && days.includes(chosenDay) ? chosenDay : days.includes(today) ? today : days[0];
  const habits = useWeekHabits(days, showHabits);

  /** Projects the cycle phase onto any date; null when the cycle cannot be projected reliably. */
  const phaseOn = (iso: string): BloomTone | null => {
    if (!cycleInfo || !phaseReliable || cycleInfo.periodLength == null || cycleInfo.ovulationDay == null) return null;
    const diff = Math.round((parseISODate(iso).getTime() - parseISODate(today).getTime()) / 86400000);
    const len = cycleInfo.cycleLength;
    const cycleDay = ((((cycleInfo.cycleDay - 1 + diff) % len) + len) % len) + 1;
    if (cycleDay <= cycleInfo.periodLength) return 'menstrual';
    if (cycleDay < cycleInfo.ovulationDay) return 'follicular';
    return cycleDay <= cycleInfo.ovulationDay + 1 ? 'ovulation' : 'luteal';
  };
  const info = (iso: string): DayInfo => {
    const tone = phaseOn(iso);
    const phaseName = tone ? PHASE_NAMES[tone][lang] : undefined;
    const planned = petalsOf(p.plan, iso, today).filter((x) => x !== 'empty').length;
    const { done } = dayCount(p.plan, iso);
    return {
      iso, tone, phaseName,
      short: cap(format(iso, { weekday: 'short' })), weekday: cap(format(iso, { weekday: 'long' })), label: dayLabel(iso), date: shortDate(iso),
      number: parseISODate(iso).getDate(), isToday: iso === today,
      summary: `${dayLabel(iso)}${phaseName ? `, ${phaseName.toLowerCase()}` : ''}: ${t(`${planned} de 5 espacios planeados, ${done} ${done === 1 ? 'hecho' : 'hechos'}`, `${planned} of 5 slots planned, ${done} done`)}`,
    };
  };

  // ---- What a planned item looks like
  const pictureOf = (entry: MealEntry | WorkoutEntry): string | null => {
    if (!('kind' in entry)) return p.imageOf(entry);
    const video = entry.kind === 'video' ? p.videos.find((v) => v.id === entry.videoId) : undefined;
    return video ? youtubeThumbnailUrl(video.videoId) : null;
  };
  const detailOf = (entry: MealEntry | WorkoutEntry): string => {
    if (isRest(entry)) return t('Descansar también cuenta', 'Rest counts too');
    if ('kind' in entry) {
      const video = p.videos.find((v) => v.id === entry.videoId);
      const minutes = entry.durationMinutes ?? video?.durationMinutes;
      return [minutes && `${minutes} min`, entry.kind === 'video' ? video && INTENSITY[video.intensity][lang] : t('entreno de fuerza', 'strength workout')].filter(Boolean).join(', ');
    }
    const recipe = p.recipeOf(entry);
    const grams = showProtein ? p.proteinOf(entry) : null;
    return [
      entry.leftoversFrom && t('Sobras', 'Leftovers'),
      grams && t(`${grams} g de proteína`, `${grams} g protein`),
      recipe?.readyInMinutes && `${recipe.readyInMinutes} min`,
      !recipe && t('Plato sin receta guardada', 'Dish without a saved recipe'),
    ].filter(Boolean).join(', ');
  };
  const takenIn = (slot: BoardSlot) => Object.fromEntries(days.map((d) => [d, entryOn(p.plan, d, slot)?.title]));

  // ---- Opening things
  const openRecipe = (meal: MealEntry, sheet = false) => {
    const recipe = p.recipeOf(meal);
    if (recipe) setOpen({ is: 'recipe', meal, recipe, sheet });
  };
  const openMenus = () => {
    setOpen({ is: 'menus' });
    setTemplatesError(null);
    listMenuTemplates().then(setTemplates).catch((err) => {
      console.error('Menu templates error:', err);
      setTemplates([]);
      setTemplatesError(t('No se pudieron cargar tus menús.', 'Could not load your menus.'));
    });
  };
  const openDay = (date: string) => {
    setChosenDay(date);
    if (view === 'week') {
      setView('day');
      document.getElementById('planner-scroll')?.scrollTo({ top: 0 });
    }
  };
  /** Looks for dishes with a food, for the next free meal of the week. */
  const useFood = (food: string) => {
    const free = p.emptySpots.filter((s) => s.slot !== 'workout' && (s.date >= today || days[6] < today));
    const best = free.find((s) => s.slot === 'lunch' || s.slot === 'dinner') ?? free[0] ?? { date: day, slot: 'lunch' as const };
    setOpen({ is: 'pick', spot: best, query: food });
  };
  const goTo = (week: string) => { setWeekStart(week); setChosenDay(null); };

  const empty = p.emptySpots.length;
  const started = p.meals.length + p.workouts.length > 0;
  const sheetEntry = open?.is === 'item' ? entryOn(p.plan, open.spot.date, open.spot.slot) : undefined;
  const range = `${parseISODate(days[0]).getMonth() === parseISODate(days[6]).getMonth() ? (isEs ? parseISODate(days[0]).getDate() : shortDate(days[0])) : shortDate(days[0])} ${t('al', 'to')} ${shortDate(days[6])}`;
  const phaseName = phase ? PHASE_NAMES[phase.toLowerCase() as BloomTone]?.[lang] ?? phase : t('Fase sin determinar', 'Phase undetermined');
  const barBtn = 'inline-flex min-h-[50px] items-center justify-center gap-2 rounded-full px-4 text-sm font-semibold whitespace-nowrap transition-colors cursor-pointer';

  return (
    <div id="planner-scroll" className="flex-1 overflow-y-auto h-full scrollbar-hide">
      <div className="max-w-page mx-auto flex flex-col gap-4 px-4 py-6 pb-36 sm:px-6 sm:py-8 md:pb-28 lg:px-8">
        <header className="flex flex-wrap items-center gap-2 sm:gap-3">
          <h1 className="text-[26px] font-semibold leading-tight tracking-[-0.025em] text-foreground max-lg:min-w-max max-lg:flex-1 sm:text-4xl">{t('Plan semanal', 'Weekly plan')}</h1>
          <span data-phase={phase ? phase.toLowerCase() : undefined} className={`inline-flex min-h-9 items-center max-lg:order-last lg:mr-auto gap-1.5 rounded-full px-3.5 text-sm font-semibold ${phase ? 'bg-phase-soft text-phase' : 'bg-card text-muted-foreground'}`}>
            <Icon name="eco" size={16} />
            {cycleInfo?.paused ? t('Modo embarazo', 'Pregnancy mode') : `${phaseName}${cycleInfo?.cycleDay ? t(`, día ${cycleInfo.cycleDay}`, `, day ${cycleInfo.cycleDay}`) : ''}`}
          </span>
          {p.loaded && started && (
            <button type="button" disabled={p.busy || empty === 0} onClick={() => setOpen({ is: 'fill' })} aria-label={empty ? t('Llenar mi semana', 'Fill my week') : undefined} className={`${primaryBtn} max-sm:px-4`}>
              <Icon name={empty ? 'auto_awesome' : 'check'} size={18} className="max-sm:hidden" />
              {p.filling ? t('Llenando…', 'Filling…') : empty === 0 ? t('Completa', 'Complete') : <span>{t('Llenar', 'Fill')} {empty}<span className="max-lg:hidden"> {empty === 1 ? t('espacio', 'slot') : t('espacios', 'slots')}</span></span>}
            </button>
          )}
          <button type="button" onClick={() => setOpen({ is: 'more' })} aria-label={t('Más opciones', 'More options')} className="grid size-11 shrink-0 place-items-center rounded-full bg-card text-foreground transition-colors hover:bg-segmented cursor-pointer">
            <Icon name="more_horiz" size={22} weight="bold" />
          </button>
        </header>

        {p.error && (
          <div role="alert" className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-3xl bg-destructive/10 px-4 py-2 text-sm text-destructive">
            <Icon name="warning" size={18} />
            <span className="min-w-0 flex-1">{p.error}</span>
            <button type="button" disabled={p.busy} onClick={p.retry} className="min-h-11 rounded-full px-3 font-semibold hover:bg-destructive/10 cursor-pointer">{t('Reintentar', 'Retry')}</button>
            {p.loaded && <button type="button" onClick={p.dismissError} aria-label={t('Cerrar', 'Close')} className="grid size-11 place-items-center rounded-full hover:bg-destructive/10 cursor-pointer"><Icon name="close" size={16} /></button>}
          </div>
        )}
        {p.filling && (
          <p role="status" className="flex items-center gap-2.5 rounded-3xl bg-rosa-soft px-4 py-3 text-sm font-medium text-vino">
            <Icon name="progress_activity" size={18} className="motion-safe:animate-spin" />
            {p.filling === 'ai' ? t('La IA está armando tu plan. Puede tardar un momento.', 'The AI is building your plan. It can take a moment.') : t('Buscando entre tus recetas.', 'Looking through your recipes.')}
          </p>
        )}

        {p.loaded && !started && <EmptyWeek p={p} isEs={isEs} onWay={(way) => (way === 'menu' ? openMenus() : setOpen({ is: 'fill', way }))} />}
        {p.loaded && started && view === 'week' && (
          <div className="grid gap-4 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]">
            <NextCard isEs={isEs} p={p} pictureOf={pictureOf} detailOf={detailOf} onOpen={(spot) => setOpen({ is: 'item', spot })} />
            <WeekRings p={p} showProtein={showProtein} />
          </div>
        )}

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="flex min-w-0 flex-[1_1_210px] items-center rounded-full bg-card p-[3px] sm:max-w-[340px]">
            <button type="button" onClick={() => goTo(addDays(weekStart, -7))} aria-label={t('Semana anterior', 'Previous week')} className="grid size-11 shrink-0 place-items-center rounded-full bg-secondary transition-colors hover:bg-segmented cursor-pointer"><Icon name="chevron_left" size={18} weight="bold" /></button>
            <span aria-live="polite" className="min-w-0 flex-1 truncate px-1 text-center text-[15px] font-semibold text-foreground">{range}</span>
            <button type="button" onClick={() => goTo(addDays(weekStart, 7))} aria-label={t('Semana siguiente', 'Next week')} className="grid size-11 shrink-0 place-items-center rounded-full bg-secondary transition-colors hover:bg-segmented cursor-pointer"><Icon name="chevron_right" size={18} weight="bold" /></button>
          </div>
          {(weekStart !== thisWeek || (view === 'day' && day !== today)) && (
            <button type="button" onClick={() => goTo(thisWeek)} className={`${barBtn} bg-card text-vino hover:bg-segmented`}>{t('Hoy', 'Today')}</button>
          )}
          <SegmentedControl<'day' | 'week'> label={t('Vista', 'View')} value={view} onChange={setView} className="flex-[1_1_150px] !bg-card sm:max-w-[250px]"
            options={[{ id: 'day', label: t('Día', 'Day') }, { id: 'week', label: t('Semana', 'Week') }]} />
          <button type="button" aria-pressed={showHabits} onClick={() => setShowHabits((v) => !v)} className={`${barBtn} ${showHabits ? 'bg-verde-soft-alt text-verde-ink' : 'bg-card text-foreground hover:bg-segmented'}`}>
            <Icon name="checklist" size={18} />
            <span className="lg:hidden">{t('Hábitos', 'Habits')}</span><span className="max-lg:hidden">{t('Rutinas y hábitos', 'Routines & habits')}</span>
          </button>
        </div>

        {!p.loaded ? (!p.error && (
          <div role="status" aria-label={t('Cargando tu semana', 'Loading your week')} className="grid grid-cols-7 gap-2 rounded-[32px] bg-card p-4 motion-safe:animate-pulse">
            {days.map((d) => <span key={d} className="mx-auto aspect-square w-full max-w-24 rounded-full bg-secondary" />)}
            <span className="col-span-7 mt-2 h-64 rounded-3xl bg-secondary" />
          </div>
        )) : view === 'week' ? (
          <WeekBoard key={weekStart} isEs={isEs} p={p} info={info} showProtein={showProtein} pictureOf={pictureOf} onDay={openDay}
            onOpen={(spot) => setOpen({ is: 'item', spot })} onAdd={(spot) => setOpen({ is: 'pick', spot })}
            habits={showHabits ? habits : null} onMoveHabit={(habit) => setOpen({ is: 'habit', habit })} />
        ) : (
          <>
            <DayView key={weekStart} isEs={isEs} p={p} date={day} info={info} showProtein={showProtein} phase={phase.toLowerCase()} pictureOf={pictureOf} detailOf={detailOf} onDay={openDay}
              onOpen={(spot) => setOpen({ is: 'item', spot })} onAdd={(spot) => setOpen({ is: 'pick', spot })} onRecipe={openRecipe} onFillDay={() => setOpen({ is: 'fill', day })}
              habits={showHabits ? habits : null} onMoveHabit={(habit) => setOpen({ is: 'habit', habit })} />
            {started && <WeekRings p={p} showProtein={showProtein} />}
          </>
        )}

        {p.loaded && <KitchenCards p={p} hideNumbers={hideNumbers} weekStart={weekStart} onUse={useFood} onBatches={() => setOpen({ is: 'batches' })} />}
      </div>

      {p.toast && !open && (
        <div role="status" className="fixed bottom-24 left-1/2 z-[56] flex w-max max-w-[calc(100vw-2rem)] -translate-x-1/2 items-center gap-3 rounded-3xl bg-foreground py-1 pl-5 pr-2 text-sm text-background md:bottom-6">
          <span className="min-w-0 py-2.5 pr-2">{p.toast.text}</span>
          {p.toast.undo && <button type="button" disabled={p.busy} onClick={() => void p.undo()} className="min-h-11 shrink-0 px-3 font-semibold underline underline-offset-4 cursor-pointer">{t('Deshacer', 'Undo')}</button>}
          {p.toast.week && <button type="button" onClick={() => { const w = p.toast?.week; p.setToast(null); if (w) { goTo(weekStartOf(parseISODate(w))); setChosenDay(w); } }} className="min-h-11 shrink-0 px-3 font-semibold underline underline-offset-4 cursor-pointer">{t('Ver semana', 'View week')}</button>}
        </div>
      )}

      {open?.is === 'pick' && open.spot.slot !== 'workout' && (
        <MealPicker isEs={isEs} slot={open.spot.slot} date={open.spot.date} days={days.map(info)} taken={takenIn(open.spot.slot)} recipes={p.recipes} showProtein={showProtein} initialQuery={open.query}
          current={p.meals.find((m) => m.date === open.spot.date && m.slot === open.spot.slot)} dishOf={p.dishOf} onClose={close}
          onAdd={(dish, dates) => { const { slot } = open.spot; close(); if (slot !== 'workout') void p.addMeal(slot, dish, dates); }} />
      )}
      {open?.is === 'pick' && open.spot.slot === 'workout' && (
        <WorkoutPicker isEs={isEs} date={open.spot.date} days={days.map(info)} taken={takenIn('workout')} videos={p.videos} routines={p.routines} phase={phase.toLowerCase() as VideoPhase}
          current={p.workouts.find((w) => w.date === open.spot.date)} choiceOf={p.workoutChoice} onClose={close}
          onAdd={(choice, dates) => { close(); void p.addWorkout(choice, dates); }} />
      )}
      {open?.is === 'item' && sheetEntry && (
        <ItemSheet key={sheetEntry.id} isEs={isEs} p={p} entry={sheetEntry} slot={open.spot.slot} info={info} picture={pictureOf(sheetEntry)} detail={detailOf(sheetEntry)}
          onRecipe={(m) => openRecipe(m, true)} onChange={() => setOpen({ is: 'pick', spot: open.spot })}
          onAdapt={(workout) => setOpen({ is: 'adapt', workout })} onRate={(workout) => setOpen({ is: 'rate', workout })} onClose={close} />
      )}
      {open?.is === 'fill' && <FillWeekDialog p={p} isEs={isEs} day={open.day ? info(open.day) : undefined} initialWay={open.way} onMenus={openMenus} onClose={close} />}
      {open?.is === 'batches' && <BatchDialog p={p} info={info} isEs={isEs} onClose={close} />}

      {open?.is === 'more' && (
        <Dialog title={t('Más opciones', 'More options')} onClose={close} size="sm" bodyClassName="flex flex-col gap-2">
          <OptionRow icon="bookmark" soft="bg-verde-soft-alt" ink="text-verde-ink" title={t('Menús guardados', 'Saved menus')} detail={t('Usa uno o guarda esta semana', 'Use one or save this week')} onClick={openMenus} />
          <OptionRow icon="history" soft="bg-lila-soft" ink="text-lila-ink" title={t('Repetir la semana pasada', 'Repeat last week')} detail={t('Copia a los espacios vacíos', 'Copies into the empty slots')} disabled={p.busy} onClick={() => { close(); void p.repeatLastWeek(); }} />
          <OptionRow icon="move_day" soft="bg-durazno-soft" ink="text-durazno-ink" title={t('Mover lo pendiente un día', 'Move pending meals a day')} disabled={p.busy || p.meals.length === 0}
            detail={days.includes(today) ? t('Si hoy no pudiste, pasa las comidas a mañana', 'If today did not work out, move the meals to tomorrow') : t('Desde el lunes', 'From Monday on')}
            onClick={() => { close(); void p.shift(days.includes(today) ? today : weekStart); }} />
          <OptionRow icon="delete" soft="bg-rosa-soft" ink="text-vino" title={t('Vaciar semana', 'Clear week')} detail={t('Quita comidas y entrenos. Puedes deshacerlo', 'Removes meals and workouts. You can undo it')} disabled={p.busy || !started} onClick={() => { close(); void p.clearAll(); }} />
        </Dialog>
      )}

      {open?.is === 'habit' && (
        <Dialog title={open.habit.habit.name} description={cap(dayLabel(open.habit.date))} onClose={close} size="sm">
          <h3 className="font-semibold text-foreground">{t('Mover solo esta vez', 'Move just this once')}</h3>
          <DayChips isEs={isEs} days={days.map(info)} taken={{}} selected={new Set([open.habit.date])} onPick={(date) => { habits.move(open.habit, date); close(); }} />
          <p className="text-sm text-muted-foreground">{t('Tu horario habitual no cambia.', 'Your usual schedule stays the same.')}</p>
        </Dialog>
      )}

      {open?.is === 'adapt' && (
        <AdaptWorkoutModal isEs={isEs} workout={open.workout} onClose={close}
          onApply={async (next: AdaptiveTarget) => {
            const { date } = open.workout;
            await p.change(() => saveWorkout({ date, kind: next.kind, videoId: next.videoId, title: next.title, durationMinutes: next.durationMinutes }), `${next.title}: ${dayLabel(date)}.`);
          }}
          onMove={async (date: string) => {
            await p.change(() => moveWorkoutToDate(open.workout, date, { title: t('Día de descanso', 'Rest day') }), t(`${open.workout.title}: ahora el ${dayLabel(date)}.`, `${open.workout.title}: now on ${dayLabel(date)}.`));
          }} />
      )}
      {open?.is === 'rate' && <PostWorkoutFeelModal isEs={isEs} workout={open.workout} onClose={close} />}

      {open?.is === 'recipe' && (
        <RecipeDetailModal recipe={open.recipe} suggestions={[]} pantryItems={p.pantry} todayIso={today}
          onAddMissingToShopping={async (missing) => {
            await addMissingRecipeItemsToShopping(missing, open.meal.title, weekStart);
            await p.refresh();
          }}
          onClose={() => setOpen(open.sheet ? { is: 'item', spot: { date: open.meal.date, slot: open.meal.slot } } : null)}
          actions={
            <>
              <button type="button" className={linkBtn} onClick={() => setOpen({
                is: 'cook', title: open.meal.title, ingredients: open.meal.ingredients.length > 0 ? open.meal.ingredients : open.recipe.ingredients,
                factor: Math.max(open.meal.servings ?? 1, p.settings.defaultServings),
              })}>
                <Icon name="soup_kitchen" size={17} />{t('Preparé esta receta', 'I cooked this')}
              </button>
              <button type="button" disabled={p.busy} className={linkBtn} onClick={() => setOpen({ is: 'pick', spot: { date: open.meal.date, slot: open.meal.slot } })}>
                <Icon name="swap_horiz" size={17} />{t('Cambiar plato', 'Change dish')}
              </button>
              {(() => {
                const live = p.meals.find((m) => m.id === open.meal.id);
                return live && (
                  <button type="button" role="checkbox" aria-checked={live.done} onClick={() => p.toggle(live)} className={`${primaryBtn} ${live.done ? `!bg-verde ${onSolid}` : ''}`}>
                    <Icon name="check" size={17} weight="bold" />{live.done ? t('Comido', 'Eaten') : t('Ya lo comí', 'I ate it')}
                  </button>
                );
              })()}
            </>
          } />
      )}
      {open?.is === 'cook' && (
        <CookRecipeModal isEs={isEs} title={open.title} ingredients={open.ingredients} pantry={p.pantry} today={today} factor={open.factor} onClose={close}
          onConfirm={async (entries, opId) => {
            p.setPantry((prev) => applyMovementEntriesLocally(prev, entries));
            const res = await applyInventoryOperation({ operationId: opId, kind: 'cook_recipe', weekStart, title: open.title, entries, localAppliedEntries: estimateAppliedEntries(p.pantry, entries) });
            p.setToast({ text: t('Uso registrado en tu cocina.', 'Usage saved to your kitchen.') });
            if (res.syncState === 'saved') listPantry().then(p.setPantry).catch(() => undefined);
          }} />
      )}
      {open?.is === 'menus' && (
        <MenuTemplatesDialog isEs={isEs} weekLabel={range} weekMealCount={p.meals.length} defaultName={t(`Menú del ${range}`, `Menu ${range}`)} templates={templates} loadError={templatesError} busy={p.busy}
          slotLabels={Object.fromEntries(MEAL_SLOTS.map((s) => [s, slotName(s, isEs)])) as Record<(typeof MEAL_SLOTS)[number], string>}
          slotIcons={Object.fromEntries(MEAL_SLOTS.map((s) => [s, SLOT[s].icon])) as Record<(typeof MEAL_SLOTS)[number], string>}
          dayNames={days.map((d) => info(d).short)}
          onSave={async (name) => { const saved = await saveMenuTemplate(name, weekStart, p.meals); setTemplates((prev) => [saved, ...(prev ?? [])]); }}
          onApply={(menu, replace) => { close(); void p.applyMenu(menu, replace); }}
          onDelete={async (menu) => {
            try {
              await deleteMenuTemplate(menu.id);
              setTemplates((prev) => (prev ?? []).filter((x) => x.id !== menu.id));
            } catch { setTemplatesError(t('No se pudo eliminar el menú.', 'Could not delete the menu.')); }
          }}
          onClose={close} />
      )}
    </div>
  );
};

export default WeeklyPlanner;
