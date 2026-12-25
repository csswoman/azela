'use client';

import React, { useMemo, useRef, useState } from 'react';
import { Dialog } from '@/components/ui/Dialog';
import { Icon } from '@/components/ui/Icon';
import { RoundPhoto } from '@/components/ui/RoundPhoto';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import { card, primaryBtn, softBtn } from '@/components/ui/classes';
import { useToast } from '@/features/skincare/ui';
import type { SaveMealInput, SavedMealAnalysis, UpdateMealInput } from '@/hooks/useMealAnalyses';
import { buildDaySlots, mealPicture, recordSlot, timeForSlot } from '@/lib/nutrition/dayMeals';
import type { SatietyLevel } from '@/lib/nutrition/mealFeedback';
import { SATIETY_OPTIONS } from '@/lib/nutrition/mealFeedback';
import {
  buildMealDisplayTitle, buildRepeatMealDraft, currentLocalTime, effectiveDate, effectiveServings, effectiveStatus, effectiveTime,
  hasAnyKnownNutrient, inferSlotFromTime, isCountedAsIntake, isPlanEntryLogged, makeMealOperationKey, mealIntakeNutrients, mealSlotDisplayName, mealSourceLabel,
} from '@/lib/nutrition/mealIntake';
import type { NutritionTargets, ProteinMealPlan } from '@/lib/nutrition/targets';
import { addDays, type MealSlot } from '@/lib/planner/week';
import type { FrequentMeal, MealEntry } from '@/services/plannerService';
import type { LibraryRecipe, NewRecipe } from '@/types/recipes';
import { PlateBuilder, type PlateToLog } from '../PlateBuilder';
import { DayTable, type DayIntake, type DayWater } from './DayTable';
import { EditMeal, FeelingChips, PickMeal, WriteMeal } from './MealModes';
import { usePlate } from './usePlate';

type ViewMode = 'simple' | 'portions' | 'detail';
type LogMode = 'plate' | 'pick' | 'write' | 'photo';

export interface TodayViewProps {
  isEs: boolean;
  hideNumbers: boolean;
  /** Signed in with the meal log available. Guests can still build plates. */
  canLog: boolean;
  schemaExtended: boolean;
  todayIso: string;
  mealPlan: ProteinMealPlan;
  targets: NutritionTargets;
  calorieGoal?: number | null;
  intake: DayIntake;
  water: DayWater | null;
  items: SavedMealAnalysis[];
  plannedMeals: MealEntry[];
  frequentMeals: FrequentMeal[];
  recipes: LibraryRecipe[];
  /** Foods the person avoids or is allergic to, left out of the example plate. */
  avoidNames: string[];
  homeImages?: Set<string>;
  likedImages?: Set<string>;
  onSave: (input: SaveMealInput) => Promise<SavedMealAnalysis | null>;
  onConfirm: (id: string, patch?: Omit<UpdateMealInput, 'status'>) => Promise<SavedMealAnalysis | null>;
  onUpdate: (id: string, patch: UpdateMealInput) => Promise<SavedMealAnalysis | null>;
  onRemove: (id: string) => Promise<SavedMealAnalysis | null>;
  onUseFrequentAsIntake: (meal: FrequentMeal, slot: MealSlot, time: string) => Promise<boolean>;
  onAddFrequentToPlan: (meal: FrequentMeal, slot: MealSlot) => Promise<void>;
  onOpenAnalyze: (mode: 'photo' | 'text', text?: string) => void;
  onSaveAsRecipe?: (recipe: NewRecipe) => Promise<void>;
  onOpenTastes: () => void;
}

/** Today: the day's meals on a table and, under it, the chosen meal with every way to log it. */
export const TodayView: React.FC<TodayViewProps> = ({
  isEs, hideNumbers, canLog, schemaExtended, todayIso, mealPlan, targets, calorieGoal, intake, water, items, plannedMeals, frequentMeals, recipes,
  avoidNames, homeImages, likedImages, onSave, onConfirm, onUpdate, onRemove, onUseFrequentAsIntake, onAddFrequentToPlan, onOpenAnalyze, onSaveAsRecipe, onOpenTastes,
}) => {
  const t = (es: string, en: string) => (isEs ? es : en);
  const { notify, toast } = useToast(isEs ? 'es' : 'en');
  const plate = usePlate(avoidNames, targets);
  const mealRef = useRef<HTMLElement>(null);
  const [slot, setSlot] = useState<MealSlot>(() => inferSlotFromTime(currentLocalTime(), mealPlan));
  const [mode, setMode] = useState<LogMode>('plate');
  const [adding, setAdding] = useState(false);
  const [viewChoice, setView] = useState<ViewMode>('portions');
  const view: ViewMode = hideNumbers && viewChoice === 'detail' ? 'portions' : viewChoice;
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [editing, setEditing] = useState<SavedMealAnalysis | null>(null);

  const todayItems = useMemo(
    () => items.filter((a) => effectiveDate(a) === todayIso).sort((a, b) => effectiveTime(a).localeCompare(effectiveTime(b))),
    [items, todayIso],
  );
  const yesterdayItems = useMemo(() => {
    const yesterday = addDays(todayIso, -1);
    return items.filter((a) => effectiveDate(a) === yesterday && isCountedAsIntake(a)).sort((a, b) => effectiveTime(a).localeCompare(effectiveTime(b)));
  }, [items, todayIso]);
  const preliminary = todayItems.filter((a) => effectiveStatus(a) === 'preliminary');
  const pendingPlan = plannedMeals.filter((p) => !isPlanEntryLogged(p.id, todayIso, items));
  const slots = useMemo(
    () => buildDaySlots(todayItems, mealPlan, isEs, plannedMeals.map((p) => p.slot)),
    [todayItems, mealPlan, isEs, plannedMeals],
  );
  const current = slots.find((s) => s.slot === slot) ?? slots[0];
  const mealName = current.label.toLowerCase();
  const open = current.logged.length === 0 || adding;

  const pictureOf = (meal: { title: string; ingredients?: string[]; recipeId?: string | null }) => mealPicture(meal, recipes);
  const pictureOfRow = (row: SavedMealAnalysis) => {
    if (row.thumbnail) return row.thumbnail;
    const planned = row.plan_entry_id ? plannedMeals.find((p) => p.id === row.plan_entry_id) : undefined;
    return pictureOf({ title: buildMealDisplayTitle(row, isEs), ingredients: planned?.ingredients });
  };
  const timeFor = (s: MealSlot) => timeForSlot(s, mealPlan, currentLocalTime());

  const selectSlot = (next: MealSlot) => {
    setSlot(next);
    setAdding(false);
    requestAnimationFrame(() => {
      const el = mealRef.current;
      if (el && el.getBoundingClientRect().top > window.innerHeight * 0.8) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  };

  /** Runs one action at a time per key and turns a failure into a message. */
  const run = async (key: string, failure: string, action: () => Promise<boolean>) => {
    if (busyKey) return false;
    setBusyKey(key);
    try {
      const ok = await action();
      if (!ok) notify(failure);
      return ok;
    } catch {
      notify(failure);
      return false;
    } finally {
      setBusyKey(null);
    }
  };
  const couldNotSave = t('No se pudo guardar el registro.', 'Could not save this entry.');

  const saveMeal = (key: string, input: SaveMealInput, message: (title: string) => string) => run(key, couldNotSave, async () => {
    const saved = await onSave(input);
    if (!saved) return false;
    setSlot(recordSlot(saved, mealPlan));
    setAdding(false);
    notify(message(input.title ?? ''), () => onRemove(saved.id));
    return true;
  });

  const logPlanned = (entry: MealEntry) => saveMeal(`plan:${entry.id}`, {
    thumbnail: null, result: null, raw: '', status: 'confirmed', source: 'plan', title: entry.title, servings: 1, slot: entry.slot,
    consumed_date: todayIso, consumed_time: timeFor(entry.slot), plan_entry_id: entry.id,
    operation_key: makeMealOperationKey('plan', entry.id, todayIso, Date.now()),
  }, (title) => t(`"${title}" registrada desde tu plan.`, `"${title}" logged from your plan.`));

  const repeat = (row: SavedMealAnalysis) => saveMeal(
    `repeat:${row.id}`,
    buildRepeatMealDraft(row, todayIso, timeFor(current.slot), current.slot),
    (title) => t(`"${title}" repetida hoy.`, `"${title}" repeated today.`),
  );

  const logFrequent = (fm: FrequentMeal) => run(`freq:${fm.id}`, couldNotSave, async () => {
    const ok = await onUseFrequentAsIntake(fm, current.slot, timeFor(current.slot));
    if (ok) {
      setAdding(false);
      notify(t(`"${fm.title}" registrada como comida de hoy.`, `"${fm.title}" logged as today’s meal.`));
    }
    return ok;
  });

  const planFrequent = (fm: FrequentMeal) => run(`freq:${fm.id}`, t('No se pudo añadir al plan.', 'Could not add to plan.'), async () => {
    await onAddFrequentToPlan(fm, current.slot);
    return true;
  });

  const logPlate = async (p: PlateToLog) => {
    const range = (n: number) => ({ min: Math.round(n), max: Math.round(n) });
    const ok = await saveMeal('plate', {
      thumbnail: null, raw: '', status: 'confirmed', source: 'plate', title: p.label, servings: 1, slot: current.slot,
      consumed_date: todayIso, consumed_time: timeFor(current.slot),
      operation_key: makeMealOperationKey('plate', todayIso, p.label, Date.now()),
      result: {
        name: p.label, summary: '', foods: [], calories: range(p.calories),
        macros: { protein: range(p.protein), carbs: range(p.carbs), fat: range(p.fat) },
        micronutrients: [], score: null, protein: null, suggestions: [],
      },
    }, () => t(`Plato registrado en ${mealName}.`, `Plate logged to ${mealName}.`));
    if (ok) plate.reset();
    return ok;
  };

  const remove = (row: SavedMealAnalysis) => run(`del:${row.id}`, t('No se pudo eliminar esta comida.', 'Could not delete this meal.'), async () => {
    const removed = await onRemove(row.id);
    if (!removed) return false;
    notify(t('Comida eliminada.', 'Meal deleted.'), () => onSave({
      thumbnail: removed.thumbnail, result: removed.result, raw: removed.raw ?? '', status: effectiveStatus(removed),
      consumed_date: effectiveDate(removed), consumed_time: effectiveTime(removed), slot: removed.slot ?? null, source: removed.source ?? 'manual',
      title: removed.title ?? null, servings: effectiveServings(removed), plan_entry_id: removed.plan_entry_id ?? null,
      operation_key: makeMealOperationKey('undo', removed.id, Date.now()), feeling: removed.feeling ?? null, notes: removed.notes ?? null,
    }));
    return true;
  });

  const update = (row: SavedMealAnalysis, patch: UpdateMealInput) => run(`edit:${row.id}`, t('No se pudo actualizar esta comida.', 'Could not update this meal.'), async () => {
    const updated = await onUpdate(row.id, patch);
    return Boolean(updated);
  });

  const confirm = (row: SavedMealAnalysis) => run(`confirm:${row.id}`, couldNotSave, async () => {
    const rowSlot = recordSlot(row, mealPlan);
    const updated = await onConfirm(row.id, { consumed_date: effectiveDate(row), consumed_time: effectiveTime(row), slot: rowSlot });
    if (updated) {
      setSlot(rowSlot);
      notify(t('Análisis confirmado como comida de hoy.', 'Analysis confirmed as today’s meal.'));
    }
    return Boolean(updated);
  });

  const heading = adding && current.logged.length > 0
    ? t('Añade algo más', 'Add something else')
    : mode === 'plate' || !canLog
      ? t(`Arma tu ${mealName}`, `Build your ${mealName}`)
      : ({
          breakfast: t('¿Qué comiste en el desayuno?', 'What did you have for breakfast?'),
          lunch: t('¿Qué comiste en el almuerzo?', 'What did you have for lunch?'),
          snack: t('¿Qué comiste en la merienda?', 'What did you have as a snack?'),
          dinner: t('¿Qué comiste en la cena?', 'What did you have for dinner?'),
        } as const)[current.slot];
  const preview: DayIntake = plate.isSample || (canLog && (!open || mode !== 'plate'))
    ? { protein: 0, fat: 0, calories: 0 }
    : { protein: plate.totals.protein, fat: plate.totals.fat, calories: plate.totals.calories };
  const h2 = 'text-xl sm:text-[22px] font-semibold tracking-tight text-foreground text-balance';
  const iconBtn = 'size-11 rounded-full grid place-items-center text-foreground hover:bg-card transition-colors cursor-pointer disabled:opacity-60';

  return (
    <div className="flex flex-col gap-4 min-w-0">
      <DayTable isEs={isEs} hideNumbers={hideNumbers} slots={slots} selected={current.slot} onSelect={selectSlot} plan={mealPlan} targets={targets}
        calorieGoal={calorieGoal} intake={intake} preview={preview} water={water} pendingPlan={canLog ? pendingPlan : []}
        onLogPlanned={(p) => void logPlanned(p)} busy={busyKey !== null} pictureOf={pictureOfRow} />

      {canLog && preliminary.length > 0 && (
        <section aria-labelledby="pending-analyses" className="rounded-card bg-durazno-soft p-5 flex flex-col gap-3">
          <h2 id="pending-analyses" className="font-semibold text-foreground text-pretty">
            {t('Por confirmar', 'To confirm')}
            <span className="block text-sm font-normal text-muted-foreground">{t('Estos análisis aún no suman a tu día.', 'These analyses do not count toward your day yet.')}</span>
          </h2>
          <ul className="flex flex-col gap-3">
            {preliminary.map((row) => (
              <li key={row.id} className="flex flex-wrap items-center gap-3">
                <RoundPhoto src={pictureOfRow(row)} className="size-14" />
                <p className="flex-1 min-w-40 text-[15px] font-semibold leading-snug text-foreground">
                  {buildMealDisplayTitle(row, isEs)}
                  <span className="block text-sm font-normal text-muted-foreground tabular-nums">{effectiveTime(row)}, {mealSourceLabel(row.source, isEs).toLowerCase()}</span>
                </p>
                <div className="flex gap-2">
                  <button type="button" disabled={busyKey !== null} onClick={() => void confirm(row)} className={`${primaryBtn} !px-4`}>{t('Confirmar', 'Confirm')}</button>
                  <button type="button" disabled={busyKey !== null} onClick={() => void remove(row)} className={`${softBtn} !bg-card !px-4`}>{t('Descartar', 'Discard')}</button>
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section ref={mealRef} aria-labelledby="chosen-meal" className={`${card} scroll-mt-4 min-w-0`}>
        {current.logged.length > 0 && (
          <div className="flex flex-col gap-3">
            <div className="mb-1 flex flex-wrap items-center justify-between gap-3">
              <h2 id="chosen-meal" className={h2}>{t(`Tu ${mealName}`, `Your ${mealName}`)}</h2>
              <SegmentedControl<ViewMode> label={t('Cuánto detalle ver', 'How much detail to show')} value={view} onChange={setView}
                options={[
                  { id: 'simple', label: t('Sencillo', 'Simple') },
                  { id: 'portions', label: t('Porciones', 'Portions') },
                  ...(hideNumbers ? [] : [{ id: 'detail' as const, label: t('Detalle', 'Detail') }]),
                ]} />
            </div>
            <ul className="flex flex-col gap-3">
              {current.logged.map((row) => {
                const title = buildMealDisplayTitle(row, isEs);
                const servings = effectiveServings(row);
                const feeling = SATIETY_OPTIONS.find((o) => o.id === row.feeling);
                const n = mealIntakeNutrients(row);
                return (
                  <li key={row.id} className="grid grid-cols-[72px_minmax(0,1fr)] sm:grid-cols-[72px_minmax(0,1fr)_auto] items-center gap-x-3.5 gap-y-2 rounded-[26px] bg-verde-soft p-3">
                    <RoundPhoto src={pictureOfRow(row)} className="size-[72px]" iconSize={26} />
                    <div className="min-w-0">
                      <h3 className="text-[17px] font-semibold leading-snug text-foreground text-balance">{title}</h3>
                      <p className="mt-0.5 text-sm text-muted-foreground tabular-nums">
                        {effectiveTime(row)}
                        {view !== 'simple' && `, ${servings} ${servings === 1 ? t('porción', 'serving') : t('porciones', 'servings')}`}
                        {effectiveStatus(row) !== 'legacy' && `. ${mealSourceLabel(row.source, isEs)}`}
                        {feeling && `. ${isEs ? feeling.es : feeling.en}`}
                      </p>
                      {view === 'detail' && (
                        <p className="mt-0.5 text-sm text-foreground tabular-nums">
                          {hasAnyKnownNutrient(n)
                            ? [
                                n.protein !== null && `${Math.round(n.protein)} ${t('g de proteína', 'g protein')}`,
                                n.carbs !== null && `${Math.round(n.carbs)} ${t('g de carbohidratos', 'g carbs')}`,
                                n.fat !== null && `${Math.round(n.fat)} ${t('g de grasa', 'g fat')}`,
                                n.calories !== null && `${Math.round(n.calories)} kcal`,
                              ].filter(Boolean).join(', ')
                            : t('Sin estimación nutricional', 'No nutrition estimate')}
                        </p>
                      )}
                      {row.notes && view !== 'simple' && <p className="mt-0.5 text-sm text-muted-foreground text-pretty">{row.notes}</p>}
                    </div>
                    <div className="flex max-sm:col-span-2 max-sm:justify-end">
                      {schemaExtended && (
                        <button type="button" onClick={() => setEditing(row)} aria-label={t(`Editar ${title}`, `Edit ${title}`)} className={iconBtn}><Icon name="edit" size={18} /></button>
                      )}
                      <button type="button" disabled={busyKey !== null} onClick={() => void remove(row)} aria-label={t(`Eliminar ${title}`, `Delete ${title}`)} className={iconBtn}><Icon name="delete" size={18} /></button>
                    </div>
                    {schemaExtended && !feeling && (
                      <div className="col-span-full">
                        <FeelingChips isEs={isEs} value={null} disabled={busyKey !== null} onChange={(v: SatietyLevel | null) => void update(row, { feeling: v })} />
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
            {!open && (
              <button type="button" onClick={() => setAdding(true)} className={`${softBtn} self-start`}>
                <Icon name="add" size={18} />{t('Añadir algo más', 'Add something else')}
              </button>
            )}
          </div>
        )}

        {open && (
          <div className={current.logged.length > 0 ? 'mt-8' : ''}>
            <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
              <h2 id={current.logged.length > 0 ? undefined : 'chosen-meal'} className={h2}>{heading}</h2>
              {canLog && (
                <SegmentedControl<LogMode> label={t('Cómo quieres anotarlo', 'How you want to log it')} value={mode} onChange={setMode} className="max-sm:w-full"
                  options={[
                    { id: 'plate', label: t('Armar plato', 'Build plate') },
                    { id: 'pick', label: t('Elegir', 'Pick') },
                    { id: 'write', label: t('Escribir', 'Write') },
                    { id: 'photo', label: t('Foto', 'Photo') },
                  ]} />
              )}
            </div>
            {(mode === 'plate' || !canLog) && (
              <PlateBuilder plate={plate} mealName={mealName} mealPlan={mealPlan} language={isEs ? 'es' : 'en'} hideNumbers={hideNumbers}
                onLog={canLog ? logPlate : undefined} onSaveAsRecipe={onSaveAsRecipe} homeImages={homeImages} likedImages={likedImages} onOpenTastes={onOpenTastes} />
            )}
            {canLog && mode === 'pick' && (
              <PickMeal isEs={isEs} todayIso={todayIso} slot={current.slot} items={items} plannedMeals={plannedMeals} yesterday={yesterdayItems} frequent={frequentMeals}
                busyKey={busyKey} pictureOf={pictureOf} onLogPlanned={(e) => void logPlanned(e)} onRepeat={(r) => void repeat(r)}
                onLogFrequent={(f) => void logFrequent(f)} onPlanFrequent={(f) => void planFrequent(f)} />
            )}
            {canLog && mode === 'write' && (
              <WriteMeal key={current.slot} isEs={isEs} todayIso={todayIso} slot={current.slot} timeFor={timeFor} busy={busyKey !== null}
                onSave={(input) => saveMeal('manual', input, (title) => t(`"${title}" registrada en ${mealSlotDisplayName(input.slot ?? current.slot, true).toLowerCase()}.`, `"${title}" logged.`))}
                onEstimate={(text) => onOpenAnalyze('text', text)} />
            )}
            {canLog && mode === 'photo' && (
              <button type="button" onClick={() => onOpenAnalyze('photo')}
                className="w-full max-w-xl flex flex-col items-center gap-2 rounded-[26px] bg-secondary px-5 py-8 text-center font-semibold text-foreground hover:bg-segmented transition-colors cursor-pointer">
                <span className="size-16 rounded-full grid place-items-center bg-rosa-soft text-vino"><Icon name="photo_camera" size={28} /></span>
                {t('Sube una foto de tu plato', 'Upload a photo of your plate')}
                <span className="text-sm font-normal text-muted-foreground text-pretty">{t('Azela estima lo que tiene y tú confirmas antes de sumarlo a tu día.', 'Azela estimates what is in it and you confirm before it counts toward your day.')}</span>
              </button>
            )}
          </div>
        )}
      </section>

      {editing && (
        <Dialog title={t('Editar comida', 'Edit meal')} onClose={() => setEditing(null)}>
          <EditMeal isEs={isEs} row={editing} slot={recordSlot(editing, mealPlan)} busy={busyKey !== null} onCancel={() => setEditing(null)}
            onSave={(patch) => void update(editing, patch).then((ok) => {
              if (!ok) return;
              setEditing(null);
              notify(t('Comida actualizada.', 'Meal updated.'));
            })} />
        </Dialog>
      )}
      {toast}
    </div>
  );
};
