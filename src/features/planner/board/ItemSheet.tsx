'use client';

import React, { useState } from 'react';
import { Dialog } from '@/components/ui/Dialog';
import { Icon } from '@/components/ui/Icon';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import { field, linkBtn, primaryBtn, softBtn } from '@/components/ui/classes';
import { canAddGlucoseFromMeal } from '@/lib/pmos/mealGlucoseEntry';
import { entryOn, isRest, type BoardSlot } from '@/lib/planner/weekBoard';
import type { MealEntry, WorkoutEntry } from '@/services/plannerService';
import type { Planner } from '../usePlanner';
import { BatchFields } from './BatchFields';
import { DayChips } from './DayChips';
import type { DayInfo } from './dayInfo';
import { doneLabel } from './DayView';
import { onSolid, OptionRow, SlotPhoto, slotName } from './look';

interface Props {
  isEs: boolean;
  p: Planner;
  entry: MealEntry | WorkoutEntry;
  slot: BoardSlot;
  info: (iso: string) => DayInfo;
  picture: string | null;
  detail: string;
  onRecipe: (meal: MealEntry) => void;
  onChange: () => void;
  onAdapt: (workout: WorkoutEntry) => void;
  onRate: (workout: WorkoutEntry) => void;
  onClose: () => void;
}

const Glucose: React.FC<{ meal: MealEntry; p: Planner }> = ({ meal, p }) => {
  const t = p.t;
  const [value, setValue] = useState('');
  const [hours, setHours] = useState<1 | 2 | null>(1);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [saving, setSaving] = useState(false);
  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving) return;
    setSaving(true);
    const problem = await p.saveGlucose(meal, value, hours);
    setSaving(false);
    setMessage(problem ? { ok: false, text: problem } : { ok: true, text: t('Glucosa guardada.', 'Glucose saved.') });
    if (!problem) setValue('');
  };
  return (
    <section className="flex flex-col gap-2.5">
      <h3 className="font-semibold text-foreground">{t('Glucosa después de comer', 'Glucose after eating')}</h3>
      <form onSubmit={save} className="flex flex-wrap gap-2">
        <input inputMode="decimal" value={value} onChange={(e) => setValue(e.target.value)} placeholder="mg/dL" aria-label={t('Glucosa en mg/dL', 'Glucose in mg/dL')} className={`${field} !w-28 flex-1`} />
        <select value={hours ?? ''} onChange={(e) => setHours(e.target.value ? (Number(e.target.value) as 1 | 2) : null)} aria-label={t('Cuándo la mediste', 'When you measured it')} className={`${field} !w-40 flex-1`}>
          <option value="1">{t('1 h después', '1 h after')}</option>
          <option value="2">{t('2 h después', '2 h after')}</option>
          <option value="">{t('Otro momento', 'Another time')}</option>
        </select>
        <button type="submit" disabled={saving} className={softBtn}>{t('Guardar', 'Save')}</button>
      </form>
      {message && <p role="status" className={`text-sm font-medium ${message.ok ? 'text-verde-ink' : 'text-destructive'}`}>{message.text}</p>}
    </section>
  );
};

/** Everything you can do with one planned dish or workout. */
export const ItemSheet: React.FC<Props> = ({ isEs, p, entry, slot, info, picture, detail, onRecipe, onChange, onAdapt, onRate, onClose }) => {
  const t = p.t;
  const [mode, setMode] = useState<'copy' | 'move'>('copy');
  const meal = 'kind' in entry ? null : entry;
  const workout = 'kind' in entry ? entry : null;
  const rest = isRest(entry);
  const video = workout?.kind === 'video' ? p.videos.find((v) => v.id === workout.videoId) : undefined;
  const source = meal?.leftoversFrom ? p.meals.find((m) => m.id === meal.leftoversFrom) : undefined;
  const taken = Object.fromEntries(p.days.map((d) => [d, entryOn(p.plan, d, slot)?.title]));

  return (
    <Dialog title={entry.title} description={`${slotName(slot, isEs)}, ${info(entry.date).label}`} onClose={onClose} size="md" bodyClassName="flex flex-col gap-6">
      <div className="flex flex-col gap-3">
        <SlotPhoto src={picture} slot={slot} icon={rest ? 'bedtime' : undefined} iconSize={56} className="aspect-video max-h-64 w-full rounded-[26px]" />
        <p className="text-sm text-muted-foreground">
          {[detail, meal?.batchGroup && t(`Lote: ${meal.batchGroup}`, `Batch: ${meal.batchGroup}`), source && t(`Sobras de ${source.title}`, `Leftovers from ${source.title}`)].filter(Boolean).join('. ')}
        </p>
        <div className="grid grid-cols-2 gap-2">
          {!rest && (
            <button type="button" role="checkbox" aria-checked={entry.done} onClick={() => p.toggle(entry)}
              className={`${primaryBtn} col-span-2 ${entry.done ? `!bg-verde ${onSolid}` : ''}`}>
              <Icon name="check" size={18} weight="bold" />{entry.done ? (meal ? t('Comido', 'Eaten') : t('Hecho', 'Done')) : doneLabel(slot, isEs)}
            </button>
          )}
          {meal && p.recipeOf(meal) && <button type="button" onClick={() => onRecipe(meal)} className={`${softBtn} !px-3`}><Icon name="menu_book" size={18} />{t('Ver receta', 'View recipe')}</button>}
          {video && <a href={video.url} target="_blank" rel="noopener noreferrer" className={`${softBtn} !px-3 no-underline`}><Icon name="play_arrow" size={18} />{t('Ver video', 'Watch video')}</a>}
          <button type="button" disabled={p.busy} onClick={onChange} className={`${softBtn} !px-3`}><Icon name="swap_horiz" size={18} />{t('Cambiar', 'Change')}</button>
        </div>
        {meal && !p.recipeOf(meal) && meal.ingredients.length > 0 && <p className="text-sm text-foreground text-pretty"><span className="font-semibold">{t('Ingredientes', 'Ingredients')}:</span> {meal.ingredients.join(', ')}</p>}
      </div>

      {meal && canAddGlucoseFromMeal(meal.done, p.canGlucose) && <Glucose meal={meal} p={p} />}
      {workout && !rest && (workout.done
        ? <OptionRow icon="sentiment_satisfied" soft="bg-durazno-soft" ink="text-durazno-ink" title={t('¿Cómo te sentiste?', 'How did you feel?')} detail={t('Anota tu ánimo y tu energía', 'Note your mood and energy')} onClick={() => onRate(workout)} />
        : <OptionRow icon="tune" soft="bg-verde-soft-alt" ink="text-verde-ink" title={t('¿No te sientes para esto hoy?', 'Not up for this today?')} detail={t('Hazlo más corto, más suave o descansa', 'Make it shorter, lighter, or rest')} onClick={() => onAdapt(workout)} />)}

      <section className="flex flex-col gap-2.5">
        <h3 className="font-semibold text-foreground">{t('Llevarlo a otro día', 'Take it to another day')}</h3>
        <SegmentedControl<'copy' | 'move'> label={t('Copiar o mover', 'Copy or move')} value={mode} onChange={setMode} className="self-start"
          options={[{ id: 'copy', label: t('Copiar', 'Copy') }, { id: 'move', label: t('Mover', 'Move') }]} />
        <DayChips isEs={isEs} days={p.days.map(info)} taken={taken} disabledDay={entry.date} busy={p.busy}
          onPick={(date) => { onClose(); void (mode === 'copy' ? p.copyTo(entry, date) : p.moveTo(entry, { date, slot })); }} />
        <p className="text-sm text-muted-foreground">
          {mode === 'copy' ? t('El punto marca los días que ya tienen algo: se reemplaza.', 'A dot marks days that already have something: it gets replaced.') : t('Si el día ya tiene algo, se intercambian.', 'If the day already has something, they trade places.')}
        </p>
      </section>

      {meal && (
        <section className="flex flex-col gap-2.5">
          <h3 className="font-semibold text-foreground">{t('Lotes y sobras', 'Batches and leftovers')}</h3>
          <BatchFields meal={meal} p={p} info={info} />
        </section>
      )}

      <button type="button" disabled={p.busy} onClick={() => { onClose(); void p.remove(entry); }} className={`${linkBtn} self-start`}><Icon name="delete" size={17} />{t('Quitar del plan', 'Remove from the plan')}</button>
    </Dialog>
  );
};
