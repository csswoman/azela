'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { Dialog } from '@/components/ui/Dialog';
import { Icon } from '@/components/ui/Icon';
import { field, linkBtn, softBtn } from '@/components/ui/classes';
import { slotsOf } from '@/lib/planner/fromRecipes';
import type { MealSlot } from '@/lib/planner/week';
import { matchesQuery, sortForPicker } from '@/lib/planner/weekBoard';
import type { MealEntry } from '@/services/plannerService';
import type { LibraryRecipe } from '@/types/recipes';
import type { DayInfo } from './board/dayInfo';
import { PickCard, PickFooter, pickerChip, pickerRow, pickerSearch } from './board/DayChips';
import { SLOT, SlotPhoto, slotName } from './board/look';
import type { DishChoice } from './usePlanner';

type Scope = 'slot' | 'all' | 'favorites';
const PAGE = 24;

interface Props {
  isEs: boolean;
  slot: MealSlot;
  /** Day the picker was opened from; it starts selected. */
  date: string;
  days: DayInfo[];
  /** Dish each day already has in this slot. */
  taken: Record<string, string | undefined>;
  current?: MealEntry;
  recipes: LibraryRecipe[];
  showProtein: boolean;
  /** Search to start with, such as an ingredient to use up. */
  initialQuery?: string;
  dishOf: (recipe: LibraryRecipe) => DishChoice;
  onAdd: (dish: DishChoice, dates: string[]) => void;
  onClose: () => void;
}

/** Choose one dish, from the recipes or written by hand, and add it to one or more days. */
const MealPicker: React.FC<Props> = ({ isEs, slot, date, days, taken, current, recipes, showProtein, initialQuery = '', dishOf, onAdd, onClose }) => {
  const t = (es: string, en: string) => (isEs ? es : en);
  const [query, setQuery] = useState(initialQuery);
  const [scope, setScope] = useState<Scope>(initialQuery ? 'all' : 'slot');
  const [visible, setVisible] = useState(PAGE);
  const [picked, setPicked] = useState<LibraryRecipe | null>(null);
  const [dates, setDates] = useState(() => new Set([date]));
  const [own, setOwn] = useState<{ title: string; ingredients: string } | null>(null);
  const name = slotName(slot, isEs).toLowerCase();

  useEffect(() => setVisible(PAGE), [query, scope]);

  const results = useMemo(() => sortForPicker(recipes
    .filter((r) => (scope === 'slot' ? slotsOf(r).includes(slot) : scope === 'favorites' ? r.isFavorite : true))
    .filter((r) => !query.trim() || matchesQuery(`${r.title} ${r.ingredients.join(' ')} ${r.tags.join(' ')}`, query))), [recipes, query, scope, slot]);

  const confirm = () => {
    const dish = own
      ? { title: own.title.trim(), ingredients: own.ingredients.split(',').map((s) => s.trim()).filter(Boolean) }
      : picked && dishOf(picked);
    if (dish?.title) onAdd(dish, days.map((d) => d.iso).filter((d) => dates.has(d)));
  };

  const footer = (
    <PickFooter isEs={isEs} days={days} taken={taken} selected={dates} onChange={setDates} onConfirm={confirm}
      chosen={own ? own.title.trim() : picked?.title ?? ''}
      missing={own ? t('Escribe el nombre', 'Write the name') : t('Elige una receta', 'Choose a recipe')} />
  );

  if (own) {
    return (
      <Dialog title={t('Escribir mi propio plato', 'Write my own dish')} onClose={onClose} size="md" footer={footer}>
        <label className="flex flex-col gap-1.5 text-sm font-semibold text-foreground">
          {t('Nombre del plato', 'Dish name')}
          <input autoFocus className={`${field} font-normal`} value={own.title} onChange={(e) => setOwn({ ...own, title: e.target.value })} />
        </label>
        <label className="flex flex-col gap-1.5 text-sm font-semibold text-foreground">
          {t('Ingredientes, separados por coma', 'Ingredients, separated by commas')}
          <textarea rows={3} className={`${field} py-3 font-normal`} value={own.ingredients} onChange={(e) => setOwn({ ...own, ingredients: e.target.value })}
            placeholder={t('Se suman a tu lista de compras', 'They go to your shopping list')} />
        </label>
        <button type="button" onClick={() => setOwn(null)} className={`${linkBtn} self-start`}><Icon name="chevron_left" size={16} />{t('Volver a las recetas', 'Back to the recipes')}</button>
      </Dialog>
    );
  }

  const writeOwn = () => setOwn({ title: current?.title ?? query, ingredients: current?.ingredients.join(', ') ?? '' });

  return (
    <Dialog
      title={t(`Elegir ${name}`, `Choose ${name}`)}
      description={current ? t(`Ahora: ${current.title}`, `Now: ${current.title}`) : undefined}
      onClose={onClose} size="xl" tall footer={footer}
      toolbar={
        <>
          <label className="relative block">
            <span className="sr-only">{t('Buscar receta', 'Search recipe')}</span>
            <Icon name="search" size={19} className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-muted-foreground" />
            <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t('Nombre, ingrediente o etiqueta', 'Name, ingredient or tag')} className={pickerSearch} />
          </label>
          <div role="group" aria-label={t('Mostrar', 'Show')} className={pickerRow}>
            <button type="button" aria-pressed={scope === 'slot'} onClick={() => setScope('slot')} className={pickerChip(scope === 'slot')}><Icon name={SLOT[slot].icon} size={17} />{t(`Para ${name}`, `For ${name}`)}</button>
            <button type="button" aria-pressed={scope === 'all'} onClick={() => setScope('all')} className={pickerChip(scope === 'all')}><Icon name="menu_book" size={17} />{t('Todas', 'All')}</button>
            <button type="button" aria-pressed={scope === 'favorites'} onClick={() => setScope('favorites')} className={pickerChip(scope === 'favorites')}><Icon name="favorite" size={17} />{t('Favoritas', 'Favorites')}</button>
            <button type="button" onClick={writeOwn} className={pickerChip(false)}><Icon name="edit" size={17} />{current ? t('Editar a mano', 'Edit by hand') : t('Escribir mi plato', 'Write my dish')}</button>
          </div>
        </>
      }
    >
      <p aria-live="polite" className="text-sm text-muted-foreground tabular-nums">{results.length} {t(results.length === 1 ? 'receta' : 'recetas', results.length === 1 ? 'recipe' : 'recipes')}</p>
      {results.length === 0 ? (
        <div className="flex flex-col items-center gap-3 py-10 text-center">
          <p className="max-w-xs text-sm text-muted-foreground text-pretty">
            {scope === 'favorites' && !query.trim() ? t('Aún no tienes recetas favoritas.', 'You have no favorite recipes yet.')
              : scope === 'all' ? t('Ninguna receta coincide. Puedes escribir tu propio plato.', 'No recipes match. You can write your own dish.')
              : t('Ninguna receta coincide. Prueba con «Todas» o escribe tu propio plato.', 'No recipes match. Try "All" or write your own dish.')}
          </p>
          <button type="button" onClick={writeOwn} className={softBtn}><Icon name="edit" size={17} />{t('Escribir mi plato', 'Write my dish')}</button>
        </div>
      ) : (
        <ul className="grid grid-cols-2 gap-x-3 gap-y-5 sm:grid-cols-3 lg:grid-cols-4">
          {results.slice(0, visible).map((r) => (
            <li key={r.id} className="relative">
              <PickCard title={r.title} selected={picked?.id === r.id} onClick={() => setPicked(picked?.id === r.id ? null : r)}
                detail={[
                  showProtein && r.nutrition?.protein ? t(`${Math.round(r.nutrition.protein)} g de proteína`, `${Math.round(r.nutrition.protein)} g protein`) : null,
                  r.readyInMinutes ? `${r.readyInMinutes} min` : null,
                ].filter(Boolean).join(', ')}
                photo={<SlotPhoto src={r.imageUrl} slot={slot} iconSize={36} className="aspect-[4/3] w-full rounded-3xl" />} />
              {r.isFavorite && <span className="pointer-events-none absolute left-2.5 top-2.5 grid size-8 place-items-center rounded-full bg-card text-vino"><Icon name="favorite" size={16} weight="fill" /></span>}
            </li>
          ))}
        </ul>
      )}
      {results.length > visible && <button type="button" onClick={() => setVisible((n) => n + PAGE)} className={`${softBtn} self-center`}>{t('Ver más', 'Show more')}</button>}
    </Dialog>
  );
};

export default MealPicker;
