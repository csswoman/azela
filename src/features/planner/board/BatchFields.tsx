'use client';

import React, { useEffect, useId, useState } from 'react';
import { Dialog } from '@/components/ui/Dialog';
import { field, primaryBtn } from '@/components/ui/classes';
import { groupBatchCooking } from '@/lib/nutrition/realLife';
import type { MealEntry } from '@/services/plannerService';
import type { Planner } from '../usePlanner';
import type { DayInfo } from './dayInfo';
import { SlotPhoto, slotName } from './look';

const byDate = (a: MealEntry, b: MealEntry) => a.date.localeCompare(b.date);

/** What a dish is cooked with and which dish it is leftovers of. Saves on change. */
export const BatchFields: React.FC<{ meal: MealEntry; p: Planner; info: (iso: string) => DayInfo }> = ({ meal, p, info }) => {
  const t = p.t;
  const listId = useId();
  const [group, setGroup] = useState(meal.batchGroup ?? '');
  useEffect(() => setGroup(meal.batchGroup ?? ''), [meal.id, meal.batchGroup]);
  const saveGroup = () => { if (group.trim() !== (meal.batchGroup ?? '')) void p.setMealMeta(meal.id, { batchGroup: group.trim() || null }); };
  const others = p.meals.filter((m) => m.id !== meal.id && !m.leftoversFrom).sort(byDate);
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <label className="flex min-w-0 flex-col gap-1.5 text-sm font-semibold text-foreground">
        {t('Se prepara junto con', 'Cooked together with')}
        <input list={listId} autoComplete="off" value={group} onChange={(e) => setGroup(e.target.value)} onBlur={saveGroup}
          onKeyDown={(e) => { if (e.key === 'Enter') saveGroup(); }}
          placeholder={t('Por ejemplo: domingo de cocina', 'For example: Sunday prep')} className={`${field} font-normal`} />
        <datalist id={listId}>{groupBatchCooking(p.meals).map((g) => <option key={g.name} value={g.name} />)}</datalist>
      </label>
      <label className="flex min-w-0 flex-col gap-1.5 text-sm font-semibold text-foreground">
        {t('Son sobras de', 'Leftovers from')}
        <select value={meal.leftoversFrom ?? ''} disabled={p.busy} onChange={(e) => void p.setMealMeta(meal.id, { leftoversFrom: e.target.value || null })} className={`${field} font-normal`}>
          <option value="">{t('No usa sobras', 'Not leftovers')}</option>
          {others.map((m) => <option key={m.id} value={m.id}>{info(m.date).short}, {m.title}</option>)}
        </select>
      </label>
    </div>
  );
};

/** Organize the whole week's batches and leftovers from one place. */
export const BatchDialog: React.FC<{ p: Planner; info: (iso: string) => DayInfo; isEs: boolean; onClose: () => void }> = ({ p, info, isEs, onClose }) => {
  const t = p.t;
  const meals = [...p.meals].sort(byDate);
  const [id, setId] = useState(meals[0]?.id ?? '');
  const meal = meals.find((m) => m.id === id) ?? meals[0];
  const groups = groupBatchCooking(p.meals);
  return (
    <Dialog title={t('Lotes y sobras', 'Batches and leftovers')} onClose={onClose}
      description={t('Las comidas marcadas como sobras no se suman a la compra.', 'Meals marked as leftovers are not added to your shopping.')}
      footer={<button type="button" onClick={onClose} className={`${primaryBtn} w-full`}>{t('Listo', 'Done')}</button>}>
      {meal && (
        <>
          <label className="flex flex-col gap-1.5 text-sm font-semibold text-foreground">
            {t('Comida de tu semana', 'Meal of your week')}
            <select value={meal.id} onChange={(e) => setId(e.target.value)} className={`${field} font-normal`}>
              {meals.map((m) => <option key={m.id} value={m.id}>{info(m.date).short}, {slotName(m.slot, isEs).toLowerCase()}: {m.title}</option>)}
            </select>
          </label>
          <BatchFields meal={meal} p={p} info={info} />
        </>
      )}
      {groups.map((g) => (
        <section key={g.name} className="rounded-3xl bg-secondary p-4">
          <h3 className="font-semibold text-foreground">{g.name}</h3>
          <ul className="mt-2.5 flex flex-col gap-2">
            {g.meals.map((m) => (
              <li key={m.id} className="flex items-center gap-3 text-sm text-foreground">
                <SlotPhoto src={p.imageOf(m)} slot={m.slot} className="size-10 rounded-full" iconSize={17} />
                <span className="min-w-0 flex-1">{m.title}</span>
                <span className="text-muted-foreground">{info(m.date).short}</span>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </Dialog>
  );
};
