'use client';

import React, { useMemo, useState } from 'react';
import { Icon } from '@/components/ui/Icon';
import { addDays, type MealSlot } from '@/lib/planner/week';
import type { FrequentMeal, MealEntry } from '@/services/plannerService';
import type { ProteinMealPlan } from '@/lib/nutrition/targets';
import { mealSlotName } from '@/lib/nutrition/targets';
import { SATIETY_OPTIONS, type SatietyLevel } from '@/lib/nutrition/mealFeedback';
import type { SaveMealInput, SavedMealAnalysis, UpdateMealInput } from '@/hooks/useMealAnalyses';
import {
  buildMealDisplayTitle,
  buildRepeatMealDraft,
  currentLocalTime,
  effectiveDate,
  effectiveServings,
  effectiveStatus,
  effectiveTime,
  hasAnyKnownNutrient,
  inferSlotFromTime,
  isCountedAsIntake,
  isPlanEntryLogged,
  makeMealOperationKey,
  mealIntakeNutrients,
  mealSlotDisplayName,
  mealSlotFromLabel,
  mealSourceLabel,
} from '@/lib/nutrition/mealIntake';

type ViewMode = 'simple' | 'portions' | 'detail';
type DrawerMode = 'none' | 'yesterday' | 'frequent' | 'plan' | 'manual';

interface TodayMealsPanelProps {
  todayIso: string;
  mealPlan: ProteinMealPlan;
  items: SavedMealAnalysis[];
  plannedMeals: MealEntry[];
  frequentMeals: FrequentMeal[];
  hideNumbers: boolean;
  isEs: boolean;
  schemaExtended: boolean;
  available: boolean;
  onSave: (input: SaveMealInput) => Promise<SavedMealAnalysis | null>;
  onConfirm: (id: string, patch?: Omit<UpdateMealInput, 'status'>) => Promise<SavedMealAnalysis | null>;
  onUpdate: (id: string, patch: UpdateMealInput) => Promise<SavedMealAnalysis | null>;
  onRemove: (id: string) => Promise<SavedMealAnalysis | null>;
  onUseFrequentAsIntake: (meal: FrequentMeal, slot: MealSlot, servings: number) => Promise<boolean>;
  onAddFrequentToPlan: (meal: FrequentMeal, slot: MealSlot) => Promise<void>;
  onJumpToPlate: () => void;
  onOpenAnalyze: (mode: 'photo' | 'text') => void;
}

const SLOTS_ORDER: MealSlot[] = ['breakfast', 'lunch', 'snack', 'dinner'];

export const TodayMealsPanel: React.FC<TodayMealsPanelProps> = ({
  todayIso,
  mealPlan,
  items,
  plannedMeals,
  frequentMeals,
  hideNumbers,
  isEs,
  schemaExtended,
  available,
  onSave,
  onConfirm,
  onUpdate,
  onRemove,
  onUseFrequentAsIntake,
  onAddFrequentToPlan,
  onJumpToPlate,
  onOpenAnalyze,
}) => {
  const t = (es: string, en: string) => (isEs ? es : en);
  const [viewMode, setViewMode] = useState<ViewMode>(hideNumbers ? 'simple' : 'portions');
  const [drawer, setDrawer] = useState<DrawerMode>('none');
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ text: string; undo?: SavedMealAnalysis } | null>(null);

  // Manual quick-log draft
  const [manualTitle, setManualTitle] = useState('');
  const [manualSlot, setManualSlot] = useState<MealSlot>(() => inferSlotFromTime(currentLocalTime(), mealPlan));
  const [manualTime, setManualTime] = useState(() => currentLocalTime());
  const [manualServings, setManualServings] = useState(1);
  const [manualFeeling, setManualFeeling] = useState<SatietyLevel | null>(null);
  const [manualNotes, setManualNotes] = useState('');

  // Inline editor state
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editDate, setEditDate] = useState(todayIso);
  const [editTime, setEditTime] = useState('12:00');
  const [editSlot, setEditSlot] = useState<MealSlot>('lunch');
  const [editServings, setEditServings] = useState(1);
  const [editFeeling, setEditFeeling] = useState<SatietyLevel | null>(null);
  const [editNotes, setEditNotes] = useState('');

  const showNotice = (text: string, undo?: SavedMealAnalysis) => {
    setNotice({ text, undo });
  };

  const yesterdayIso = useMemo(() => addDays(todayIso, -1), [todayIso]);

  const todayItems = useMemo(
    () =>
      items
        .filter((a) => effectiveDate(a) === todayIso)
        .sort((a, b) => effectiveTime(a).localeCompare(effectiveTime(b))),
    [items, todayIso],
  );

  const yesterdayItems = useMemo(
    () =>
      items
        .filter((a) => effectiveDate(a) === yesterdayIso && isCountedAsIntake(a))
        .sort((a, b) => effectiveTime(a).localeCompare(effectiveTime(b))),
    [items, yesterdayIso],
  );

  const preliminaryToday = useMemo(
    () => todayItems.filter((a) => effectiveStatus(a) === 'preliminary'),
    [todayItems],
  );

  const scheduleRows = useMemo(() => {
    return mealPlan.slots.map((slot) => {
      const mealSlot = mealSlotFromLabel(slot.label, mealPlan.mealsPerDay, slot.index);
      const logged = todayItems.filter((a) => {
        if (effectiveStatus(a) === 'preliminary') return false;
        const resolvedSlot = a.slot ?? inferSlotFromTime(effectiveTime(a), mealPlan);
        return resolvedSlot === mealSlot;
      });
      const planned = plannedMeals.filter((m) => m.slot === mealSlot);
      return {
        key: `${mealSlot}-${slot.index}`,
        slot: mealSlot,
        label: mealSlotName(slot.label, isEs ? 'es' : 'en'),
        time: slot.time,
        logged,
        planned,
      };
    });
  }, [mealPlan, todayItems, plannedMeals, isEs]);

  const startEdit = (row: SavedMealAnalysis) => {
    setEditingId(row.id);
    setEditTitle(buildMealDisplayTitle(row, isEs));
    setEditDate(effectiveDate(row));
    setEditTime(effectiveTime(row));
    setEditSlot(row.slot ?? inferSlotFromTime(effectiveTime(row), mealPlan));
    setEditServings(effectiveServings(row));
    setEditFeeling(row.feeling ?? null);
    setEditNotes(row.notes ?? '');
  };

  const handleSaveEdit = async (id: string) => {
    if (busyKey) return;
    setBusyKey(`edit:${id}`);
    try {
      const updated = await onUpdate(id, {
        title: editTitle.trim() || null,
        consumed_date: editDate,
        consumed_time: editTime,
        slot: editSlot,
        servings: editServings,
        feeling: editFeeling,
        notes: editNotes.trim() || null,
      });
      if (updated) {
        setEditingId(null);
        showNotice(t('Comida actualizada.', 'Meal updated.'));
      } else {
        showNotice(t('No se pudo actualizar esta comida.', 'Could not update this meal.'));
      }
    } finally {
      setBusyKey(null);
    }
  };

  const handleDelete = async (row: SavedMealAnalysis) => {
    if (busyKey) return;
    setBusyKey(`del:${row.id}`);
    try {
      const removed = await onRemove(row.id);
      if (removed) {
        if (editingId === row.id) setEditingId(null);
        showNotice(t('Comida eliminada.', 'Meal deleted.'), removed);
      }
    } finally {
      setBusyKey(null);
    }
  };

  const handleUndoDelete = async (row: SavedMealAnalysis) => {
    setNotice(null);
    await onSave({
      thumbnail: row.thumbnail,
      result: row.result,
      raw: row.raw ?? '',
      status: effectiveStatus(row),
      consumed_date: effectiveDate(row),
      consumed_time: effectiveTime(row),
      slot: row.slot ?? null,
      source: row.source ?? 'manual',
      title: row.title ?? null,
      servings: effectiveServings(row),
      plan_entry_id: row.plan_entry_id ?? null,
      operation_key: makeMealOperationKey('undo', row.id, Date.now()),
      feeling: row.feeling ?? null,
      notes: row.notes ?? null,
    });
  };

  const handleManualSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const title = manualTitle.trim();
    if (!title || busyKey) return;
    setBusyKey('manual');
    try {
      const saved = await onSave({
        thumbnail: null,
        result: null,
        raw: '',
        status: 'confirmed',
        consumed_date: todayIso,
        consumed_time: manualTime,
        slot: manualSlot,
        source: 'manual',
        title,
        servings: manualServings,
        operation_key: makeMealOperationKey('manual', todayIso, manualSlot, title, Date.now()),
        feeling: manualFeeling,
        notes: manualNotes.trim() || null,
      });
      if (saved) {
        setManualTitle('');
        setManualNotes('');
        setManualFeeling(null);
        setManualServings(1);
        setDrawer('none');
        showNotice(t(`"${title}" registrada hoy.`, `"${title}" logged today.`));
      } else {
        showNotice(t('No se pudo guardar el registro.', 'Could not save this entry.'));
      }
    } finally {
      setBusyKey(null);
    }
  };

  const handleRepeatYesterday = async (source: SavedMealAnalysis) => {
    const key = `repeat:${source.id}`;
    if (busyKey === key) return;
    setBusyKey(key);
    try {
      const draft = buildRepeatMealDraft(source, todayIso, currentLocalTime());
      const saved = await onSave(draft);
      if (saved) {
        showNotice(t(`"${draft.title}" repetida hoy (sin foto ni cambio en ayer).`, `"${draft.title}" repeated today (no photo copied, yesterday unchanged).`));
      } else {
        showNotice(t('No se pudo repetir esta comida.', 'Could not repeat this meal.'));
      }
    } finally {
      setBusyKey(null);
    }
  };

  const handleConfirmPreliminary = async (row: SavedMealAnalysis) => {
    const key = `confirm:${row.id}`;
    if (busyKey === key) return;
    setBusyKey(key);
    try {
      const slot = row.slot ?? inferSlotFromTime(effectiveTime(row), mealPlan);
      const updated = await onConfirm(row.id, {
        consumed_date: effectiveDate(row),
        consumed_time: effectiveTime(row),
        slot,
      });
      if (updated) {
        showNotice(t('Análisis confirmado como comida de hoy.', 'Analysis confirmed as today’s meal.'));
      }
    } finally {
      setBusyKey(null);
    }
  };

  const handleLogPlanned = async (entry: MealEntry) => {
    const key = `plan:${entry.id}`;
    if (busyKey === key) return;
    setBusyKey(key);
    try {
      const saved = await onSave({
        thumbnail: null,
        result: null,
        raw: '',
        status: 'confirmed',
        consumed_date: todayIso,
        consumed_time: currentLocalTime(),
        slot: entry.slot,
        source: 'plan',
        title: entry.title,
        servings: 1,
        plan_entry_id: entry.id,
        operation_key: makeMealOperationKey('plan', entry.id, todayIso, Date.now()),
      });
      if (saved) {
        showNotice(t(`"${entry.title}" registrada desde tu plan.`, `"${entry.title}" logged from your plan.`));
      }
    } finally {
      setBusyKey(null);
    }
  };

  const handleQuickFrequent = async (fm: FrequentMeal) => {
    const key = `freq:${fm.id}`;
    if (busyKey === key) return;
    setBusyKey(key);
    try {
      const ok = await onUseFrequentAsIntake(fm, fm.slot, 1);
      if (ok) {
        showNotice(t(`"${fm.title}" registrada como comida de hoy.`, `"${fm.title}" logged as today’s meal.`));
        setDrawer('none');
      } else {
        showNotice(t('No se pudo registrar la habitual.', 'Could not log frequent meal.'));
      }
    } finally {
      setBusyKey(null);
    }
  };

  if (!available) return null;

  const chipBtn = (active: boolean) =>
    `inline-flex items-center gap-1.5 min-h-10 px-3.5 rounded-full text-xs sm:text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap ${
      active
        ? 'bg-rosa-soft border-[1.5px] border-rosa text-vino'
        : 'bg-secondary text-foreground hover:bg-muted border border-transparent'
    }`;

  return (
    <section
      aria-labelledby="today-meals-heading"
      className="bg-card rounded-3xl p-4 sm:p-6 flex flex-col gap-4 min-w-0"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <h2 id="today-meals-heading" className="text-foreground text-lg sm:text-xl font-semibold tracking-tight text-balance">
            {t('Mis comidas de hoy', 'My meals today')}
          </h2>
          <p className="text-xs sm:text-sm text-muted-foreground text-pretty">
            {t(
              `Horario basado en tus ${mealPlan.mealsPerDay} comidas al día. Registrar aquí no cambia tu plan.`,
              `Schedule based on your ${mealPlan.mealsPerDay} meals a day. Logging here does not change your plan.`,
            )}
          </p>
        </div>

        <div role="group" aria-label={t('Modo de vista', 'View mode')} className="inline-flex items-center gap-1 bg-muted p-1 rounded-full">
          {([
            ['simple', t('Sencillo', 'Simple')],
            ['portions', t('Porciones', 'Portions')],
            ...(hideNumbers ? [] : [['detail', t('Detalle', 'Detail')]] as [ViewMode, string][]),
          ] as [ViewMode, string][]).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setViewMode(id)}
              aria-pressed={viewMode === id}
              className={`min-h-9 px-3 rounded-full text-xs font-semibold transition-colors cursor-pointer ${
                viewMode === id ? 'bg-foreground text-background' : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* Quick actions */}
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => setDrawer(drawer === 'yesterday' ? 'none' : 'yesterday')}
          aria-expanded={drawer === 'yesterday'}
          className={chipBtn(drawer === 'yesterday')}
        >
          <Icon name="history" size={16} />
          {t('Lo de ayer', 'Yesterday')}
        </button>
        <button
          type="button"
          onClick={() => setDrawer(drawer === 'frequent' ? 'none' : 'frequent')}
          aria-expanded={drawer === 'frequent'}
          className={chipBtn(drawer === 'frequent')}
        >
          <Icon name="bookmark" size={16} />
          {t('Habituales', 'Frequent')}
        </button>
        <button
          type="button"
          onClick={() => setDrawer(drawer === 'plan' ? 'none' : 'plan')}
          aria-expanded={drawer === 'plan'}
          className={chipBtn(drawer === 'plan')}
        >
          <Icon name="calendar_month" size={16} />
          {t('Mi plan', 'My plan')}
        </button>
        <button
          type="button"
          onClick={() => setDrawer(drawer === 'manual' ? 'none' : 'manual')}
          aria-expanded={drawer === 'manual'}
          className={chipBtn(drawer === 'manual')}
        >
          <Icon name="edit_note" size={16} />
          {t('Anotar rápido', 'Quick log')}
        </button>
        <button type="button" onClick={onJumpToPlate} className={chipBtn(false)}>
          <Icon name="restaurant" size={16} />
          {t('Crear plato', 'Build plate')}
        </button>
        <button type="button" onClick={() => onOpenAnalyze('photo')} className={chipBtn(false)}>
          <Icon name="photo_camera" size={16} />
          {t('Foto', 'Photo')}
        </button>
        <button type="button" onClick={() => onOpenAnalyze('text')} className={chipBtn(false)}>
          <Icon name="chat" size={16} />
          {t('Texto', 'Text')}
        </button>
      </div>

      {/* Inline quick-log drawer */}
      {drawer === 'yesterday' && (
        <div className="rounded-2xl bg-secondary p-4 flex flex-col gap-2.5">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-semibold text-foreground">{t('Repetir una comida de ayer', 'Repeat a meal from yesterday')}</h3>
            <button type="button" onClick={() => setDrawer('none')} aria-label={t('Cerrar', 'Close')} className="size-9 rounded-full inline-flex items-center justify-center text-muted-foreground hover:bg-card cursor-pointer">
              <Icon name="close" size={16} />
            </button>
          </div>
          {yesterdayItems.length === 0 ? (
            <p className="text-sm text-muted-foreground">{t('No hay comidas registradas ayer.', 'No meals logged yesterday.')}</p>
          ) : (
            <ul className="flex flex-col gap-2">
              {yesterdayItems.map((row) => (
                <li key={row.id} className="flex items-center justify-between gap-3 rounded-xl bg-card px-3 py-2">
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-foreground truncate">{buildMealDisplayTitle(row, isEs)}</p>
                    <p className="text-xs text-muted-foreground">
                      {effectiveTime(row)} · {effectiveServings(row)} {t('porc.', 'serv.')}
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={busyKey === `repeat:${row.id}`}
                    onClick={() => void handleRepeatYesterday(row)}
                    className="shrink-0 min-h-10 px-3.5 rounded-full bg-primary text-primary-foreground text-xs font-semibold hover:bg-primary/90 cursor-pointer disabled:opacity-60"
                  >
                    {t('Repetir hoy', 'Repeat today')}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {drawer === 'frequent' && (
        <div className="rounded-2xl bg-secondary p-4 flex flex-col gap-2.5">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-semibold text-foreground">{t('Registrar habitual (sin tocar tu plan)', 'Log frequent meal (keeps your plan)')}</h3>
            <button type="button" onClick={() => setDrawer('none')} aria-label={t('Cerrar', 'Close')} className="size-9 rounded-full inline-flex items-center justify-center text-muted-foreground hover:bg-card cursor-pointer">
              <Icon name="close" size={16} />
            </button>
          </div>
          {frequentMeals.length === 0 ? (
            <p className="text-sm text-muted-foreground">{t('Aún no tienes comidas habituales guardadas. Guarda una desde Recetas.', 'No frequent meals saved yet. Save one from Recipes.')}</p>
          ) : (
            <ul className="flex flex-col gap-2">
              {frequentMeals.map((fm) => (
                <li key={fm.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-card px-3 py-2">
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold text-foreground truncate">{fm.title}</p>
                    <p className="text-xs text-muted-foreground">{mealSlotDisplayName(fm.slot, isEs)}</p>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => void onAddFrequentToPlan(fm, fm.slot)}
                      className="min-h-10 px-3 rounded-full bg-secondary text-foreground text-xs font-semibold hover:bg-muted cursor-pointer"
                    >
                      {t('Al plan', 'To plan')}
                    </button>
                    <button
                      type="button"
                      disabled={busyKey === `freq:${fm.id}`}
                      onClick={() => void handleQuickFrequent(fm)}
                      className="min-h-10 px-3.5 rounded-full bg-primary text-primary-foreground text-xs font-semibold hover:bg-primary/90 cursor-pointer disabled:opacity-60"
                    >
                      {t('Ya lo comí', 'I ate this')}
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {drawer === 'plan' && (
        <div className="rounded-2xl bg-secondary p-4 flex flex-col gap-2.5">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-semibold text-foreground">{t('Comidas de mi plan de hoy', 'Today’s planned meals')}</h3>
            <button type="button" onClick={() => setDrawer('none')} aria-label={t('Cerrar', 'Close')} className="size-9 rounded-full inline-flex items-center justify-center text-muted-foreground hover:bg-card cursor-pointer">
              <Icon name="close" size={16} />
            </button>
          </div>
          {plannedMeals.length === 0 ? (
            <p className="text-sm text-muted-foreground">{t('No tienes comidas planificadas para hoy.', 'No meals planned for today.')}</p>
          ) : (
            <ul className="flex flex-col gap-2">
              {plannedMeals.map((entry) => {
                const logged = isPlanEntryLogged(entry.id, todayIso, items);
                return (
                  <li key={entry.id} className="flex items-center justify-between gap-3 rounded-xl bg-card px-3 py-2">
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-foreground truncate">{entry.title}</p>
                      <p className="text-xs text-muted-foreground">
                        {mealSlotDisplayName(entry.slot, isEs)}
                        {logged ? ` · ${t('Registrada', 'Logged')}` : ''}
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={busyKey === `plan:${entry.id}`}
                      onClick={() => void handleLogPlanned(entry)}
                      className={`shrink-0 min-h-10 px-3.5 rounded-full text-xs font-semibold cursor-pointer disabled:opacity-60 ${
                        logged ? 'bg-verde-soft text-verde-ink' : 'bg-primary text-primary-foreground hover:bg-primary/90'
                      }`}
                    >
                      {logged ? t('Otra porción', 'Add serving') : t('Ya lo comí', 'I ate this')}
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      )}

      {drawer === 'manual' && (
        <form onSubmit={handleManualSubmit} className="rounded-2xl bg-secondary p-4 flex flex-col gap-3">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-semibold text-foreground">{t('Anotar comida sin IA', 'Quick log without AI')}</h3>
            <button type="button" onClick={() => setDrawer('none')} aria-label={t('Cerrar', 'Close')} className="size-9 rounded-full inline-flex items-center justify-center text-muted-foreground hover:bg-card cursor-pointer">
              <Icon name="close" size={16} />
            </button>
          </div>
          <input
            type="text"
            required
            maxLength={160}
            value={manualTitle}
            onChange={(e) => setManualTitle(e.target.value)}
            placeholder={t('Ej. Tostada con aguacate y huevo', 'E.g. Avocado toast with egg')}
            className="min-h-11 rounded-xl bg-card border border-border px-3 text-sm text-foreground"
          />
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
            <select
              value={manualSlot}
              onChange={(e) => setManualSlot(e.target.value as MealSlot)}
              aria-label={t('Momento del día', 'Meal time')}
              className="min-h-10 rounded-xl bg-card border border-border px-3 text-xs sm:text-sm text-foreground"
            >
              {SLOTS_ORDER.map((s) => (
                <option key={s} value={s}>{mealSlotDisplayName(s, isEs)}</option>
              ))}
            </select>
            <input
              type="time"
              value={manualTime}
              onChange={(e) => setManualTime(e.target.value)}
              aria-label={t('Hora', 'Time')}
              className="min-h-10 rounded-xl bg-card border border-border px-3 text-xs sm:text-sm text-foreground"
            />
            <label className="flex items-center justify-between gap-2 rounded-xl bg-card border border-border px-3 min-h-10 text-xs sm:text-sm text-foreground">
              <span>{t('Porc.', 'Serv.')}</span>
              <input
                type="number"
                min={0.25}
                max={20}
                step={0.25}
                value={manualServings}
                onChange={(e) => setManualServings(Math.max(0.25, Number(e.target.value) || 1))}
                className="w-14 text-right bg-transparent outline-none tabular-nums"
              />
            </label>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-xs text-muted-foreground mr-1">{t('Sensación:', 'Feeling:')}</span>
            {SATIETY_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setManualFeeling(manualFeeling === opt.id ? null : opt.id)}
                className={`min-h-9 px-3 rounded-full text-xs font-semibold cursor-pointer ${
                  manualFeeling === opt.id ? 'bg-rosa-soft border border-rosa text-vino' : 'bg-card text-muted-foreground'
                }`}
              >
                {isEs ? opt.es : opt.en}
              </button>
            ))}
          </div>
          <input
            type="text"
            maxLength={500}
            value={manualNotes}
            onChange={(e) => setManualNotes(e.target.value)}
            placeholder={t('Notas opcionales', 'Optional notes')}
            className="min-h-10 rounded-xl bg-card border border-border px-3 text-xs sm:text-sm text-foreground"
          />
          <div className="flex items-center justify-end gap-2">
            <button type="submit" disabled={!manualTitle.trim() || busyKey === 'manual'} className="min-h-10 px-5 rounded-full bg-primary text-primary-foreground text-sm font-semibold hover:bg-primary/90 cursor-pointer disabled:opacity-60">
              {t('Guardar comida', 'Save meal')}
            </button>
          </div>
        </form>
      )}

      {/* Preliminary analyses pending confirmation */}
      {preliminaryToday.length > 0 && (
        <div className="rounded-2xl bg-durazno-soft p-3.5 flex flex-col gap-2">
          <p className="text-xs font-semibold text-durazno-ink">
            {t('Análisis pendientes de confirmar (aún no suman a tu día)', 'Analyses pending confirmation (not counted yet)')}
          </p>
          <ul className="flex flex-col gap-2">
            {preliminaryToday.map((row) => (
              <li key={row.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-card px-3 py-2">
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-foreground truncate">{buildMealDisplayTitle(row, isEs)}</p>
                  <p className="text-xs text-muted-foreground">{effectiveTime(row)} · {mealSourceLabel(row.source, isEs)}</p>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => void handleDelete(row)}
                    aria-label={t('Descartar análisis', 'Discard analysis')}
                    className="min-h-10 px-3 rounded-full bg-secondary text-xs font-semibold text-muted-foreground hover:text-destructive cursor-pointer"
                  >
                    {t('Descartar', 'Discard')}
                  </button>
                  <button
                    type="button"
                    disabled={busyKey === `confirm:${row.id}`}
                    onClick={() => void handleConfirmPreliminary(row)}
                    className="min-h-10 px-3.5 rounded-full bg-primary text-primary-foreground text-xs font-semibold hover:bg-primary/90 cursor-pointer disabled:opacity-60"
                  >
                    {t('Confirmar ingesta', 'Confirm meal')}
                  </button>
                </div>
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* Notice / Undo bar */}
      {notice && (
        <div role="status" className="flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-verde-soft px-4 py-2.5 text-xs sm:text-sm text-verde-ink font-medium">
          <span>{notice.text}</span>
          <div className="flex items-center gap-2">
            {notice.undo && (
              <button
                type="button"
                onClick={() => void handleUndoDelete(notice.undo!)}
                className="min-h-9 px-3 rounded-full bg-card text-foreground text-xs font-semibold cursor-pointer"
              >
                {t('Deshacer', 'Undo')}
              </button>
            )}
            <button
              type="button"
              onClick={() => setNotice(null)}
              aria-label={t('Cerrar aviso', 'Dismiss notice')}
              className="size-8 rounded-full inline-flex items-center justify-center hover:bg-card cursor-pointer"
            >
              <Icon name="close" size={14} />
            </button>
          </div>
        </div>
      )}

      {/* Meals grouped by schedule */}
      <ol className="flex flex-col gap-3">
        {scheduleRows.map((row) => (
          <li key={row.key} className="rounded-2xl bg-secondary p-3.5 sm:p-4 flex flex-col gap-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-baseline gap-2 min-w-0">
                <h3 className="text-sm sm:text-base font-semibold text-foreground">{row.label}</h3>
                <span className="text-xs text-muted-foreground tabular-nums">{row.time}</span>
              </div>
              <span className="text-xs text-muted-foreground">
                {row.logged.length === 0
                  ? t('Sin registrar', 'Not logged')
                  : t(`${row.logged.length} ${row.logged.length === 1 ? 'registro' : 'registros'}`, `${row.logged.length} logged`)}
              </span>
            </div>

            {row.logged.length > 0 && (
              <ul className="flex flex-col gap-2">
                {row.logged.map((item) => {
                  const st = effectiveStatus(item);
                  const nutrients = mealIntakeNutrients(item);
                  const hasNutrients = hasAnyKnownNutrient(nutrients);
                  const isEditing = editingId === item.id;
                  const feelingObj = SATIETY_OPTIONS.find((o) => o.id === item.feeling);

                  if (isEditing && schemaExtended) {
                    return (
                      <li key={item.id} className="rounded-xl bg-card p-3 flex flex-col gap-2.5">
                        <input
                          type="text"
                          value={editTitle}
                          maxLength={160}
                          onChange={(e) => setEditTitle(e.target.value)}
                          className="min-h-10 rounded-xl bg-secondary px-3 text-sm text-foreground"
                        />
                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                          <input type="date" value={editDate} onChange={(e) => setEditDate(e.target.value)} className="min-h-10 rounded-xl bg-secondary px-2.5 text-xs text-foreground" />
                          <input type="time" value={editTime} onChange={(e) => setEditTime(e.target.value)} className="min-h-10 rounded-xl bg-secondary px-2.5 text-xs text-foreground" />
                          <select value={editSlot} onChange={(e) => setEditSlot(e.target.value as MealSlot)} className="min-h-10 rounded-xl bg-secondary px-2.5 text-xs text-foreground">
                            {SLOTS_ORDER.map((s) => <option key={s} value={s}>{mealSlotDisplayName(s, isEs)}</option>)}
                          </select>
                          <label className="flex items-center justify-between gap-1 rounded-xl bg-secondary px-2.5 min-h-10 text-xs text-foreground">
                            <span>{t('Porc.', 'Serv.')}</span>
                            <input
                              type="number"
                              min={0.25}
                              max={20}
                              step={0.25}
                              value={editServings}
                              onChange={(e) => setEditServings(Math.max(0.25, Number(e.target.value) || 1))}
                              className="w-12 text-right bg-transparent outline-none tabular-nums"
                            />
                          </label>
                        </div>
                        <div className="flex flex-wrap items-center gap-1.5">
                          {SATIETY_OPTIONS.map((opt) => (
                            <button
                              key={opt.id}
                              type="button"
                              onClick={() => setEditFeeling(editFeeling === opt.id ? null : opt.id)}
                              className={`min-h-9 px-3 rounded-full text-xs font-semibold cursor-pointer ${
                                editFeeling === opt.id ? 'bg-rosa-soft border border-rosa text-vino' : 'bg-secondary text-muted-foreground'
                              }`}
                            >
                              {isEs ? opt.es : opt.en}
                            </button>
                          ))}
                        </div>
                        <input
                          type="text"
                          maxLength={500}
                          value={editNotes}
                          onChange={(e) => setEditNotes(e.target.value)}
                          placeholder={t('Notas', 'Notes')}
                          className="min-h-10 rounded-xl bg-secondary px-3 text-xs text-foreground"
                        />
                        <div className="flex items-center justify-end gap-2">
                          <button type="button" onClick={() => setEditingId(null)} className="min-h-10 px-3.5 rounded-full bg-secondary text-xs font-semibold text-foreground cursor-pointer">
                            {t('Cancelar', 'Cancel')}
                          </button>
                          <button
                            type="button"
                            disabled={busyKey === `edit:${item.id}`}
                            onClick={() => void handleSaveEdit(item.id)}
                            className="min-h-10 px-4 rounded-full bg-primary text-primary-foreground text-xs font-semibold cursor-pointer disabled:opacity-60"
                          >
                            {t('Guardar', 'Save')}
                          </button>
                        </div>
                      </li>
                    );
                  }

                  return (
                    <li key={item.id} className="rounded-xl bg-card px-3 py-2.5 flex items-start justify-between gap-3">
                      <div className="min-w-0 flex-1 flex flex-col gap-0.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-sm font-semibold text-foreground">{buildMealDisplayTitle(item, isEs)}</span>
                          {st === 'legacy' && (
                            <span className="inline-flex items-center px-2 min-h-5 rounded-full bg-muted text-[11px] font-medium text-muted-foreground">
                              {t('Legado', 'Legacy')}
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-muted-foreground">
                          <span className="tabular-nums">{effectiveTime(item)}</span>
                          {viewMode !== 'simple' && (
                            <>
                              {' · '}
                              <span>{effectiveServings(item)} {t('porc.', 'serv.')}</span>
                            </>
                          )}
                          {' · '}
                          <span>{mealSourceLabel(item.source, isEs)}</span>
                          {feelingObj && ` · ${isEs ? feelingObj.es : feelingObj.en}`}
                        </p>
                        {viewMode === 'detail' && !hideNumbers && (
                          <p className="text-xs text-foreground/80 tabular-nums mt-0.5">
                            {hasNutrients
                              ? [
                                  nutrients.protein !== null ? `${Math.round(nutrients.protein)} g ${t('prot.', 'prot.')}` : null,
                                  nutrients.carbs !== null ? `${Math.round(nutrients.carbs)} g ${t('carb.', 'carbs')}` : null,
                                  nutrients.fat !== null ? `${Math.round(nutrients.fat)} g ${t('grasa', 'fat')}` : null,
                                  nutrients.calories !== null ? `${Math.round(nutrients.calories)} kcal` : null,
                                ].filter(Boolean).join(' · ')
                              : t('Sin estimación nutricional', 'No nutrition estimate')}
                          </p>
                        )}
                        {item.notes && viewMode !== 'simple' && (
                          <p className="text-xs text-muted-foreground italic mt-0.5">{item.notes}</p>
                        )}
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        {schemaExtended && (
                          <button
                            type="button"
                            onClick={() => startEdit(item)}
                            aria-label={t('Editar comida', 'Edit meal')}
                            className="size-10 rounded-full inline-flex items-center justify-center text-muted-foreground hover:bg-secondary hover:text-foreground cursor-pointer"
                          >
                            <Icon name="edit" size={16} />
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => void handleDelete(item)}
                          aria-label={t('Eliminar comida', 'Delete meal')}
                          className="size-10 rounded-full inline-flex items-center justify-center text-muted-foreground hover:bg-secondary hover:text-destructive cursor-pointer"
                        >
                          <Icon name="delete" size={16} />
                        </button>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}

            {/* Show unlogged planned meals gently inside the matching slot */}
            {row.planned.filter((p) => !isPlanEntryLogged(p.id, todayIso, items)).map((p) => (
              <div key={p.id} className="flex items-center justify-between gap-2 rounded-xl border border-dashed border-border-separator px-3 py-2">
                <span className="text-xs sm:text-sm text-muted-foreground truncate">
                  {t('Plan:', 'Plan:')} {p.title}
                </span>
                <button
                  type="button"
                  disabled={busyKey === `plan:${p.id}`}
                  onClick={() => void handleLogPlanned(p)}
                  className="shrink-0 min-h-9 px-3 rounded-full bg-card text-foreground border border-border-separator text-xs font-semibold hover:bg-rosa-soft hover:text-vino cursor-pointer disabled:opacity-60"
                >
                  {t('Ya lo comí', 'I ate this')}
                </button>
              </div>
            ))}
          </li>
        ))}
      </ol>
    </section>
  );
};
