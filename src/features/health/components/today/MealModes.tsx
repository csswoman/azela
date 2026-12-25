'use client';

import React, { useState } from 'react';
import { Icon } from '@/components/ui/Icon';
import { RoundPhoto } from '@/components/ui/RoundPhoto';
import { field, primaryBtn, softBtn } from '@/components/ui/classes';
import type { SaveMealInput, SavedMealAnalysis, UpdateMealInput } from '@/hooks/useMealAnalyses';
import { SATIETY_OPTIONS, type SatietyLevel } from '@/lib/nutrition/mealFeedback';
import {
  buildMealDisplayTitle, effectiveDate, effectiveServings, effectiveTime, isPlanEntryLogged, makeMealOperationKey, mealSlotDisplayName,
} from '@/lib/nutrition/mealIntake';
import type { MealSlot } from '@/lib/planner/week';
import type { FrequentMeal, MealEntry } from '@/services/plannerService';

const SLOTS: MealSlot[] = ['breakfast', 'lunch', 'snack', 'dinner'];
const labelCls = 'flex flex-col gap-1.5 text-sm font-semibold text-foreground';

/** "¿Cómo quedaste?" chips; tapping the chosen one clears it. */
export const FeelingChips: React.FC<{ isEs: boolean; value: SatietyLevel | null; onChange: (v: SatietyLevel | null) => void; disabled?: boolean; on?: 'card' | 'secondary' }> = ({ isEs, value, onChange, disabled, on = 'card' }) => (
  <div role="group" aria-label={isEs ? '¿Cómo quedaste?' : 'How did you feel?'} className="flex flex-wrap items-center gap-1.5">
    <span className="mr-1 text-sm font-medium text-foreground">{isEs ? '¿Cómo quedaste?' : 'How did you feel?'}</span>
    {SATIETY_OPTIONS.map((o) => (
      <button key={o.id} type="button" disabled={disabled} aria-pressed={value === o.id} onClick={() => onChange(value === o.id ? null : o.id)}
        className={`min-h-11 px-3.5 rounded-full text-sm transition-colors cursor-pointer disabled:opacity-60 ${value === o.id ? 'bg-foreground text-background font-semibold' : `${on === 'card' ? 'bg-card' : 'bg-secondary'} text-foreground font-medium hover:bg-segmented`}`}>
        {isEs ? o.es : o.en}
      </button>
    ))}
  </div>
);

const MealOption: React.FC<{ picture: string | null; title: string; note: string; children: React.ReactNode }> = ({ picture, title, note, children }) => (
  <li className="grid grid-cols-[80px_minmax(0,1fr)] items-center gap-3.5 rounded-[26px] bg-secondary p-3">
    <RoundPhoto src={picture} className="size-20" iconSize={26} />
    <div className="min-w-0 flex flex-col gap-2">
      <h4 className="text-[15px] font-semibold leading-tight text-foreground text-balance">
        {title}
        <span className="mt-1 block text-[13px] font-normal text-muted-foreground tabular-nums">{note}</span>
      </h4>
      <div className="flex flex-wrap gap-1.5">{children}</div>
    </div>
  </li>
);
const optionBtn = `${primaryBtn} !px-3.5`;
const optionSoft = 'inline-flex items-center justify-center min-h-11 px-3.5 rounded-full bg-card text-foreground text-sm font-semibold hover:bg-segmented transition-colors cursor-pointer disabled:opacity-60';

/** Meals already known: today's plan, yesterday's meals and the usual ones. */
export const PickMeal: React.FC<{
  isEs: boolean;
  todayIso: string;
  slot: MealSlot;
  items: SavedMealAnalysis[];
  plannedMeals: MealEntry[];
  yesterday: SavedMealAnalysis[];
  frequent: FrequentMeal[];
  busyKey: string | null;
  pictureOf: (meal: { title: string; ingredients?: string[]; recipeId?: string | null }) => string | null;
  onLogPlanned: (entry: MealEntry) => void;
  onRepeat: (row: SavedMealAnalysis) => void;
  onLogFrequent: (meal: FrequentMeal) => void;
  onPlanFrequent: (meal: FrequentMeal) => void;
}> = ({ isEs, todayIso, slot, items, plannedMeals, yesterday, frequent, busyKey, pictureOf, onLogPlanned, onRepeat, onLogFrequent, onPlanFrequent }) => {
  const t = (es: string, en: string) => (isEs ? es : en);
  const planned = [...plannedMeals].sort((a, b) => Number(b.slot === slot) - Number(a.slot === slot) || SLOTS.indexOf(a.slot) - SLOTS.indexOf(b.slot));
  const list = 'grid grid-cols-[repeat(auto-fill,minmax(min(100%,17rem),1fr))] gap-2.5';
  const heading = 'mb-2.5 font-semibold text-foreground';
  const empty = 'text-sm text-muted-foreground text-pretty';
  return (
    <div className="flex flex-col gap-6">
      <section>
        <h3 className={heading}>{t('De tu plan de hoy', 'From today’s plan')}</h3>
        {planned.length === 0 ? <p className={empty}>{t('No tienes comidas planificadas para hoy.', 'No meals planned for today.')}</p> : (
          <ul className={list}>
            {planned.map((entry) => {
              const logged = isPlanEntryLogged(entry.id, todayIso, items);
              return (
                <MealOption key={entry.id} picture={pictureOf(entry)} title={entry.title}
                  note={`${mealSlotDisplayName(entry.slot, isEs)}${logged ? t(', registrada', ', logged') : ''}`}>
                  <button type="button" disabled={busyKey === `plan:${entry.id}`} onClick={() => onLogPlanned(entry)} className={logged ? optionSoft : optionBtn}>
                    {logged ? t('Otra porción', 'Add serving') : t('Ya lo comí', 'I ate this')}
                  </button>
                </MealOption>
              );
            })}
          </ul>
        )}
      </section>
      <section>
        <h3 className={heading}>{t('Lo de ayer', 'From yesterday')}</h3>
        {yesterday.length === 0 ? <p className={empty}>{t('No hay comidas registradas ayer.', 'No meals logged yesterday.')}</p> : (
          <ul className={list}>
            {yesterday.map((row) => {
              const title = buildMealDisplayTitle(row, isEs);
              const servings = effectiveServings(row);
              return (
                <MealOption key={row.id} picture={row.thumbnail ?? pictureOf({ title })} title={title}
                  note={t(`Ayer a las ${effectiveTime(row)}`, `Yesterday at ${effectiveTime(row)}`) + (servings !== 1 ? t(`, ${servings} porciones`, `, ${servings} servings`) : '')}>
                  <button type="button" disabled={busyKey === `repeat:${row.id}`} onClick={() => onRepeat(row)} className={optionBtn}>{t('Repetir hoy', 'Repeat today')}</button>
                </MealOption>
              );
            })}
          </ul>
        )}
      </section>
      <section>
        <h3 className={heading}>{t('Tus habituales', 'Your usual meals')}</h3>
        {frequent.length === 0 ? <p className={empty}>{t('Aún no tienes comidas habituales guardadas. Guarda una desde Recetas.', 'No frequent meals saved yet. Save one from Recipes.')}</p> : (
          <ul className={list}>
            {frequent.map((fm) => (
              <MealOption key={fm.id} picture={pictureOf(fm)} title={fm.title} note={mealSlotDisplayName(fm.slot, isEs)}>
                <button type="button" disabled={busyKey === `freq:${fm.id}`} onClick={() => onLogFrequent(fm)} className={optionBtn}>{t('Ya lo comí', 'I ate this')}</button>
                <button type="button" disabled={busyKey === `freq:${fm.id}`} onClick={() => onPlanFrequent(fm)} className={optionSoft}>{t('Al plan', 'To plan')}</button>
              </MealOption>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
};

/** The fields shared by writing a meal and editing one. */
interface Draft { title: string; date: string; slot: MealSlot; time: string; servings: string; feeling: SatietyLevel | null; notes: string }
const servingsOf = (d: Draft) => Math.min(20, Math.max(0.25, Number(d.servings) || 1));

const DraftFields: React.FC<{ isEs: boolean; draft: Draft; set: (patch: Partial<Draft>) => void; withDate?: boolean }> = ({ isEs, draft, set, withDate }) => {
  const t = (es: string, en: string) => (isEs ? es : en);
  return (
    <>
      <label className={labelCls}>
        {t('¿Qué comiste?', 'What did you eat?')}
        <input className={field} required maxLength={160} value={draft.title} onChange={(e) => set({ title: e.target.value })}
          placeholder={t('Por ejemplo, tostada con aguacate y huevo', 'For example, avocado toast with egg')} />
      </label>
      <div className={`grid grid-cols-2 gap-3 ${withDate ? '' : 'sm:grid-cols-3'}`}>
        <label className={labelCls}>
          {t('Comida', 'Meal')}
          <select className={field} value={draft.slot} onChange={(e) => set({ slot: e.target.value as MealSlot })}>
            {SLOTS.map((s) => <option key={s} value={s}>{mealSlotDisplayName(s, isEs)}</option>)}
          </select>
        </label>
        {withDate && (
          <label className={labelCls}>
            {t('Fecha', 'Date')}
            <input className={field} type="date" required value={draft.date} onChange={(e) => set({ date: e.target.value })} />
          </label>
        )}
        <label className={labelCls}>
          {t('Hora', 'Time')}
          <input className={field} type="time" required value={draft.time} onChange={(e) => set({ time: e.target.value })} />
        </label>
        <label className={labelCls}>
          {t('Porciones', 'Servings')}
          <input className={field} type="number" min="0.25" max="20" step="0.25" inputMode="decimal" value={draft.servings} onChange={(e) => set({ servings: e.target.value })} />
        </label>
      </div>
      <FeelingChips isEs={isEs} value={draft.feeling} onChange={(feeling) => set({ feeling })} on="secondary" />
      <label className={labelCls}>
        {t('Notas (opcional)', 'Notes (optional)')}
        <input className={field} maxLength={500} value={draft.notes} onChange={(e) => set({ notes: e.target.value })} />
      </label>
    </>
  );
};

/** Writes a meal by hand, or hands the text over to the AI estimate. */
export const WriteMeal: React.FC<{
  isEs: boolean;
  todayIso: string;
  slot: MealSlot;
  timeFor: (slot: MealSlot) => string;
  busy: boolean;
  onSave: (input: SaveMealInput) => Promise<boolean>;
  onEstimate: (text: string) => void;
}> = ({ isEs, todayIso, slot, timeFor, busy, onSave, onEstimate }) => {
  const t = (es: string, en: string) => (isEs ? es : en);
  const [draft, setDraft] = useState<Draft>(() => ({ title: '', date: todayIso, slot, time: timeFor(slot), servings: '1', feeling: null, notes: '' }));
  const set = (patch: Partial<Draft>) => setDraft((d) => ({ ...d, ...patch, ...(patch.slot ? { time: timeFor(patch.slot) } : {}) }));
  const title = draft.title.trim();
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title || busy) return;
    const ok = await onSave({
      thumbnail: null, result: null, raw: '', status: 'confirmed', source: 'manual', title,
      consumed_date: todayIso, consumed_time: draft.time, slot: draft.slot, servings: servingsOf(draft),
      operation_key: makeMealOperationKey('manual', todayIso, draft.slot, title, Date.now()),
      feeling: draft.feeling, notes: draft.notes.trim() || null,
    });
    if (ok) setDraft((d) => ({ ...d, title: '', servings: '1', feeling: null, notes: '' }));
  };
  return (
    <form onSubmit={submit} className="flex max-w-3xl flex-col gap-4">
      <DraftFields isEs={isEs} draft={draft} set={set} />
      <div className="flex flex-wrap gap-2">
        <button type="submit" disabled={!title || busy} className={primaryBtn}>{t('Guardar comida', 'Save meal')}</button>
        <button type="button" onClick={() => onEstimate(title)} className={softBtn}>
          <Icon name="auto_awesome" size={18} />
          {t('Estimar nutrientes con IA', 'Estimate nutrients with AI')}
        </button>
      </div>
    </form>
  );
};

/** Body of the edit window. */
export const EditMeal: React.FC<{
  isEs: boolean;
  row: SavedMealAnalysis;
  slot: MealSlot;
  busy: boolean;
  onSave: (patch: UpdateMealInput) => void;
  onCancel: () => void;
}> = ({ isEs, row, slot, busy, onSave, onCancel }) => {
  const t = (es: string, en: string) => (isEs ? es : en);
  const [draft, setDraft] = useState<Draft>(() => ({
    title: buildMealDisplayTitle(row, isEs), date: effectiveDate(row), slot, time: effectiveTime(row),
    servings: String(effectiveServings(row)), feeling: row.feeling ?? null, notes: row.notes ?? '',
  }));
  return (
    <form className="flex flex-col gap-4" onSubmit={(e) => {
      e.preventDefault();
      if (busy) return;
      onSave({
        title: draft.title.trim() || null, consumed_date: draft.date, consumed_time: draft.time, slot: draft.slot,
        servings: servingsOf(draft), feeling: draft.feeling, notes: draft.notes.trim() || null,
      });
    }}>
      <DraftFields isEs={isEs} draft={draft} set={(patch) => setDraft((d) => ({ ...d, ...patch }))} withDate />
      <div className="flex justify-end gap-2">
        <button type="button" onClick={onCancel} className={softBtn}>{t('Cancelar', 'Cancel')}</button>
        <button type="submit" disabled={busy || !draft.title.trim()} className={primaryBtn}>{t('Guardar', 'Save')}</button>
      </div>
    </form>
  );
};
