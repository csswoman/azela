'use client';

import React, { useMemo, useState, useSyncExternalStore } from 'react';
import {
  FOOD_DATABASE,
  FoodCategory,
  CATEGORY_LABELS,
  getFoodName,
  getFoodHighlight,
  getFoodImageUrl,
} from '@/data/nutritionFoods';
import { evaluatePlateProtein, type ProteinMealPlan } from '@/lib/nutrition/targets';
import { packPlate } from '@/lib/nutrition/dayMeals';
import { Icon } from '@/components/ui/Icon';
import { ProgressRing } from '@/components/ui/ProgressRing';
import { RoundPhoto } from '@/components/ui/RoundPhoto';
import { field, linkBtn, primaryBtn, roundBtn, softBtn, softPill } from '@/components/ui/classes';
import type { NewRecipe } from '@/types/recipes';
import type { Plate } from './today/usePlate';

const PHONE = '(max-width: 639px)';
const onPhoneChange = (cb: () => void) => {
  const q = window.matchMedia(PHONE);
  q.addEventListener('change', cb);
  return () => q.removeEventListener('change', cb);
};

export interface PlateToLog {
  label: string;
  protein: number;
  fat: number;
  carbs: number;
  calories: number;
}

interface PlateBuilderProps {
  plate: Plate;
  /** Name of the meal the plate is for, as shown in its button. */
  mealName: string;
  mealPlan: ProteinMealPlan;
  language: 'es' | 'en';
  hideNumbers: boolean;
  /** Logs the plate in the chosen meal; absent for guests. */
  onLog?: (plate: PlateToLog) => Promise<boolean>;
  onSaveAsRecipe?: (recipe: NewRecipe) => Promise<void>;
  /** Photos of the foods at home and of the liked ones, used by the quick filters. Absent hides the filter. */
  homeImages?: Set<string>;
  likedImages?: Set<string>;
  /** Opens the tab where the meal split is set. */
  onOpenTastes?: () => void;
}

type Filter = FoodCategory | 'all' | 'home' | 'likes';
const CATEGORIES: FoodCategory[] = ['proteins', 'carbohydrates', 'vegetables', 'fruits', 'healthy_fats', 'dairy_alternatives'];

/** A plate you fill with foods: each circle grows with its grams and the ring shows the protein. */
export const PlateBuilder: React.FC<PlateBuilderProps> = ({
  plate, mealName, mealPlan: plan, language: lang, hideNumbers, onLog, onSaveAsRecipe, homeImages, likedImages, onOpenTastes,
}) => {
  const isEn = lang === 'en';
  const t = (es: string, en: string) => (isEn ? en : es);
  const fmt = (n: number, digits = 1) => n.toLocaleString(isEn ? 'en-US' : 'es-ES', { maximumFractionDigits: digits });
  const { items, totals, isSample } = plate;

  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<Filter>('all');
  const [page, setPage] = useState(0);
  const [message, setMessage] = useState<{ text: string; error?: boolean } | null>(null);
  const [busy, setBusy] = useState<'log' | 'recipe' | null>(null);
  const isPhone = useSyncExternalStore(onPhoneChange, () => window.matchMedia(PHONE).matches, () => false);
  const perPage = isPhone ? 5 : 8;

  const verdict = evaluatePlateProtein(totals.protein, plan);
  const hasProteinFood = items.some((i) => i.food.category === 'proteins');
  const canFit = hasProteinFood && Math.abs(totals.protein - plan.perMealGrams) >= 3;
  const circles = useMemo(() => packPlate(items.map((i) => i.grams)), [items]);

  const verdictText = verdict.status === 'low'
    ? t(`Te faltan unos ${verdict.missingGrams} g para el mínimo de esta comida.`, `About ${verdict.missingGrams} g short of this meal's minimum.`)
    : verdict.status === 'good'
      ? t('Buena cantidad para una comida.', 'Good amount for one meal.')
      : verdict.status === 'high'
        ? verdict.mealsCovered < 1.5
          ? t('Un poco más de lo necesario para una comida; puedes repartirla.', 'A bit more than one meal needs; you can split it.')
          : t(`Equivale a unas ${fmt(verdict.mealsCovered)} comidas de proteína. Pasa parte a otra comida.`, `About ${fmt(verdict.mealsCovered)} meals of protein. Move some to another meal.`)
        : '';

  const foods = useMemo(() => {
    const q = query.toLowerCase().trim();
    const images = filter === 'home' ? homeImages : filter === 'likes' ? likedImages : null;
    return FOOD_DATABASE.filter((food) => {
      if (images ? !images.has(getFoodImageUrl(food)) : filter !== 'all' && food.category !== filter) return false;
      return !q || [getFoodName(food, lang), food.name, getFoodHighlight(food, lang) || ''].some((s) => s.toLowerCase().includes(q));
    });
  }, [query, filter, lang, homeImages, likedImages]);
  const pageCount = Math.max(1, Math.ceil(foods.length / perPage));
  const currentPage = Math.min(page, pageCount - 1);
  const pageFoods = foods.slice(currentPage * perPage, (currentPage + 1) * perPage);

  const filters: { id: Filter; label: string; icon?: string }[] = [
    { id: 'all', label: t('Todos', 'All') },
    ...(homeImages ? [{ id: 'home' as const, label: t('Tengo en casa', 'At home'), icon: 'kitchen' }] : []),
    ...(likedImages ? [{ id: 'likes' as const, label: t('Me gustan', 'I like'), icon: 'favorite' }] : []),
    ...CATEGORIES.map((id) => ({ id, label: CATEGORY_LABELS[id][lang] })),
  ];

  const handleLog = async () => {
    if (items.length === 0 || !onLog || busy) return;
    setBusy('log');
    setMessage(null);
    try {
      const ok = await onLog({
        label: items.map((i) => getFoodName(i.food, lang).replace(/\s*\(.*?\)/g, '')).slice(0, 3).join(', '),
        protein: totals.protein,
        fat: totals.fat,
        carbs: totals.carbohydrates,
        calories: totals.calories,
      });
      if (!ok) setMessage({ text: t('No se pudo registrar el plato. Inténtalo de nuevo.', 'Could not log the plate. Try again.'), error: true });
    } finally {
      setBusy(null);
    }
  };

  const handleSaveToRecipes = async () => {
    if (items.length === 0 || !onSaveAsRecipe || busy) return;
    setBusy('recipe');
    setMessage(null);
    try {
      const title = hideNumbers
        ? t('Mi plato', 'My plate')
        : t(`Plato Alto en Proteína (${totals.protein}g P · ${totals.calories} kcal)`, `High-Protein Plate (${totals.protein}g P · ${totals.calories} kcal)`);
      const ingredients = items.map((item) => {
        const foodLabel = getFoodName(item.food, lang);
        if (hideNumbers) return `${item.grams}g ${foodLabel}`;
        const p = Math.round((item.food.protein * item.grams) / 100);
        const c = Math.round((item.food.calories * item.grams) / 100);
        return t(`${item.grams}g de ${foodLabel} (~${p}g proteína, ${c} kcal)`, `${item.grams}g ${foodLabel} (~${p}g protein, ${c} kcal)`);
      });
      const steps = isEn
        ? [
            'Weigh and cook each ingredient using your preferred method (grill, oven, or steam).',
            'Plate by pairing your main protein source with the chosen carbohydrates and vegetables.',
            hideNumbers
              ? 'Enjoy this meal at your own pace.'
              : `Enjoy this plate providing ${totals.protein}g protein and ${totals.calories} kcal. Leave about ${plan.spacingHours} hours before your next protein meal.`,
          ]
        : [
            'Pesar y cocinar cada alimento según el método preferido (plancha, horno o vapor).',
            'Emplatar combinando la fuente principal de proteína con los carbohidratos y vegetales seleccionados.',
            hideNumbers
              ? 'Disfrutar este plato con calma.'
              : `Disfrutar este plato que aporta ${totals.protein}g de proteína y ${totals.calories} kcal. Deja unas ${plan.spacingHours} horas antes de tu siguiente comida con proteína.`,
          ];
      const builderTag = t('Constructor de Platos', 'Plate Builder');
      await onSaveAsRecipe({
        title,
        description: hideNumbers
          ? t('Plato armado con el constructor de platos.', 'Plate built with the plate builder.')
          : t(
              `Plato con buena proteína para tu músculo y tu glucosa. Aporta ${totals.protein}g de proteína (${totals.proteinPercentOfDaily}% de tu meta diaria; la meta por comida es ${plan.perMealRange[0]}-${plan.perMealRange[1]}g).`,
              `High-protein plate for your muscle and blood sugar. Provides ${totals.protein}g protein (${totals.proteinPercentOfDaily}% of your daily target; per-meal target is ${plan.perMealRange[0]}-${plan.perMealRange[1]}g).`,
            ),
        language: lang,
        readyInMinutes: 20,
        servings: 1,
        ingredients,
        steps,
        nutrition: { calories: totals.calories, protein: totals.protein, carbohydrates: totals.carbohydrates, fat: totals.fat },
        tags: hideNumbers || verdict.status === 'low' ? [builderTag] : [t('Alto en Proteína', 'High Protein'), builderTag],
      });
      setMessage({ text: t('Guardado en tus Recetas.', 'Saved to your Recipes.') });
    } catch {
      setMessage({ text: t('No se pudo guardar la receta. Inténtalo de nuevo.', 'Could not save the recipe. Try again.'), error: true });
    } finally {
      setBusy(null);
    }
  };

  const plateNames = items.map((i) => getFoodName(i.food, lang)).join(', ');

  return (
    <div className="flex flex-col gap-8 min-w-0">
      <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)] gap-6 lg:gap-9 lg:items-center">
        {/* The plate */}
        <div className="min-w-0">
          <div role="img" aria-label={items.length ? t(`Plato con ${plateNames}`, `Plate with ${plateNames}`) : t('Plato vacío', 'Empty plate')}
            className="relative mx-auto w-full max-w-[340px] aspect-square">
            {!hideNumbers && <ProgressRing value={totals.protein} goal={plan.perMealGrams} mark={plan.perMealRange[0]} width={4} className="!absolute inset-0 size-full" />}
            <span className="absolute inset-[8%] rounded-full bg-white dark:bg-[#EDE4EA] border-[18px] border-[#F3E9ED] dark:border-[#D9CDD6]" />
            {items.map((item, i) => (
              <span key={item.food.id} style={{ left: `${circles[i].left}%`, top: `${circles[i].top}%`, width: `${circles[i].size}%`, height: `${circles[i].size}%` }}
                className="absolute -translate-x-1/2 -translate-y-1/2 rounded-full border-[3px] border-white dark:border-[#EDE4EA] transition-all duration-300 motion-reduce:transition-none">
                <RoundPhoto src={getFoodImageUrl(item.food)} className="size-full" />
              </span>
            ))}
            {items.length === 0 && (
              <p className="absolute inset-[24%] grid place-content-center text-center text-[15px] leading-snug text-[#6E5A64]">
                {t('Tu plato está vacío. Suma alimentos de la lista de abajo.', 'Your plate is empty. Add foods from the list below.')}
              </p>
            )}
          </div>

          {items.length > 0 && (hideNumbers ? (
            <p className="mt-3 text-center text-[15px] text-muted-foreground text-pretty">
              {hasProteinFood
                ? t(`Una porción de proteína como la de este plato, ${plan.mealsPerDay} veces al día, funciona mejor que juntarla en una sola comida.`, `A portion of protein like this plate, ${plan.mealsPerDay} times a day, works better than crowding it into one meal.`)
                : t('Agrega una fuente de proteína del tamaño de tu palma para que este plato te sostenga.', 'Add a palm-sized protein source to help this meal sustain you.')}
            </p>
          ) : (
            <>
              <div role="status" className="mt-3 text-center">
                <p className="text-muted-foreground tabular-nums">
                  <strong className="text-3xl font-semibold tracking-[-0.035em] text-vino">{fmt(totals.protein)} g</strong>{' '}
                  {t(`de ~${plan.perMealGrams} g de proteína`, `of ~${plan.perMealGrams} g of protein`)}
                </p>
                <p className="mt-0.5 text-[15px] text-muted-foreground text-pretty">
                  {verdictText} {t(`El punto marca el mínimo, ${plan.perMealRange[0]} g.`, `The dot marks the minimum, ${plan.perMealRange[0]} g.`)}
                </p>
                {canFit && (
                  <button type="button" onClick={() => plate.fit(plan.perMealGrams)} className={linkBtn}>
                    <Icon name="auto_fix_high" size={18} />
                    {t(`Ajustar a ${plan.perMealGrams} g`, `Fit to ${plan.perMealGrams} g`)}
                  </button>
                )}
              </div>
              <dl className="mt-2 flex justify-center gap-6 text-center text-sm text-muted-foreground">
                {[
                  { label: 'kcal', value: fmt(totals.calories, 0) },
                  { label: t('carbohidratos', 'carbs'), value: `${fmt(totals.carbohydrates, 0)} g` },
                  { label: t('grasas', 'fat'), value: `${fmt(totals.fat, 0)} g` },
                ].map((m) => (
                  <div key={m.label} className="flex flex-col-reverse">
                    <dt>{m.label}</dt>
                    <dd className="text-[19px] font-semibold tracking-tight text-foreground tabular-nums">{m.value}</dd>
                  </div>
                ))}
              </dl>
            </>
          ))}
        </div>

        {/* What is on it */}
        <div className="flex flex-col gap-3 min-w-0">
          <div className="flex items-center justify-between gap-3 min-h-11">
            <h3 className="font-semibold text-foreground">
              {t('En tu plato', 'On your plate')}
              {isSample && items.length > 0 && <span className="text-sm font-normal text-muted-foreground"> ({t('de ejemplo', 'an example')})</span>}
            </h3>
            {items.length > 0 && <button type="button" onClick={plate.clear} className={linkBtn}>{t('Vaciar', 'Clear')}</button>}
          </div>
          <ul className="flex flex-col gap-3 sm:gap-2.5">
            {items.map(({ food, grams }) => {
              const name = getFoodName(food, lang);
              const step = 'size-11 shrink-0 rounded-full grid place-items-center text-foreground hover:bg-card transition-colors cursor-pointer';
              return (
                <li key={food.id} className="grid grid-cols-[52px_minmax(0,1fr)] sm:grid-cols-[56px_minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1.5">
                  <RoundPhoto src={getFoodImageUrl(food)} className="max-sm:row-span-2 w-[52px] h-[52px] sm:w-14 sm:h-14" />
                  <p className="min-w-0 text-[15px] font-semibold leading-snug text-foreground text-balance">
                    {name}
                    {!hideNumbers && (
                      <span className="mt-0.5 block text-sm font-normal text-muted-foreground tabular-nums">
                        {fmt((food.calories * grams) / 100, 0)} kcal, <span className="font-semibold text-vino">{fmt((food.protein * grams) / 100)} {t('g de proteína', 'g of protein')}</span>
                      </span>
                    )}
                  </p>
                  <div className="flex items-center justify-between">
                    <span className="flex items-center rounded-full bg-secondary p-0.5">
                      <button type="button" onClick={() => plate.setGrams(food.id, grams - 10)} aria-label={t(`Quitar 10 g de ${name}`, `Remove 10 g of ${name}`)} className={step}>
                        <Icon name="remove" size={16} weight="bold" />
                      </button>
                      <label className="flex items-baseline justify-center text-[15px] font-semibold text-foreground tabular-nums">
                        <span className="sr-only">{t(`Gramos de ${name}`, `Grams of ${name}`)}</span>
                        <input type="number" min="0" max="1000" step="5" inputMode="numeric" value={grams}
                          onChange={(e) => { const v = parseInt(e.target.value, 10); if (v > 0) plate.setGrams(food.id, v); }}
                          className="w-10 min-h-11 bg-transparent text-right text-base sm:text-[15px] rounded focus-visible:outline-2 focus-visible:outline-primary [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none" />
                        <span className="pl-1">g</span>
                      </label>
                      <button type="button" onClick={() => plate.setGrams(food.id, grams + 10)} aria-label={t(`Añadir 10 g de ${name}`, `Add 10 g of ${name}`)} className={step}>
                        <Icon name="add" size={16} weight="bold" />
                      </button>
                    </span>
                    <button type="button" onClick={() => plate.remove(food.id)} aria-label={t(`Quitar ${name}`, `Remove ${name}`)}
                      className="size-11 shrink-0 rounded-full grid place-items-center text-muted-foreground hover:bg-secondary hover:text-destructive transition-colors cursor-pointer">
                      <Icon name="close" size={16} weight="bold" />
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
          {items.length > 0 && (
            <>
              <div className="flex flex-wrap gap-2 pt-1">
                {onLog && (
                  <button type="button" disabled={!!busy} onClick={() => void handleLog()} className={`${primaryBtn} flex-1 basis-48`}>
                    {busy === 'log' ? t('Registrando…', 'Logging…') : t(`Registrar en ${mealName}`, `Log to ${mealName}`)}
                  </button>
                )}
                {onSaveAsRecipe && (
                  <button type="button" disabled={!!busy} onClick={() => void handleSaveToRecipes()} className={softBtn}>
                    <Icon name="bookmark_add" size={18} />
                    {busy === 'recipe' ? t('Guardando…', 'Saving…') : t('Guardar como receta', 'Save as recipe')}
                  </button>
                )}
              </div>
              {message && <p role={message.error ? 'alert' : 'status'} className={`text-sm font-medium ${message.error ? 'text-destructive' : 'text-verde-ink'}`}>{message.text}</p>}
              <p className="text-sm text-muted-foreground tabular-nums">
                {t(
                  `${items.length} ${items.length === 1 ? 'alimento' : 'alimentos'}, ${totals.totalWeightGrams} g en total.`,
                  `${items.length} ${items.length === 1 ? 'food' : 'foods'}, ${totals.totalWeightGrams} g in total.`,
                )}
                {onOpenTastes && (
                  <>
                    {' '}{t('El reparto por comida se ajusta en', 'The split per meal is set in')}{' '}
                    <button type="button" onClick={onOpenTastes} className="font-semibold text-vino hover:underline underline-offset-4 cursor-pointer">{t('Mis gustos', 'My tastes')}</button>.
                  </>
                )}
              </p>
            </>
          )}
        </div>
      </div>

      {/* Catalog */}
      <div className="flex flex-col gap-3 min-w-0">
        <h3 id="plate-catalog" className="text-[19px] font-semibold tracking-tight text-foreground">{t('Suma alimentos', 'Add foods')}</h3>
        <div className="relative">
          <Icon name="search" size={20} className="absolute left-4 top-1/2 -translate-y-1/2 text-muted-foreground pointer-events-none" />
          <input type="search" value={query} onChange={(e) => { setQuery(e.target.value); setPage(0); }}
            aria-label={t('Buscar alimento', 'Search food')} placeholder={t('Buscar alimento, por ejemplo pollo', 'Search food, for example chicken')}
            className={`${field} !pl-12`} />
        </div>
        <div role="group" aria-label={t('Categorías', 'Categories')} className="flex gap-2 overflow-x-auto scrollbar-hide -mx-1 px-1 py-1">
          {filters.map((f) => (
            <button key={f.id} type="button" aria-pressed={filter === f.id} onClick={() => { setFilter(f.id); setPage(0); }} className={`${softPill(filter === f.id)} shrink-0 whitespace-nowrap`}>
              {f.icon && <Icon name={f.icon} size={17} />}{f.label}
            </button>
          ))}
        </div>

        {foods.length === 0 ? (
          <p className="py-4 text-sm text-muted-foreground">
            {filter === 'home' && homeImages?.size === 0
              ? t('Aún no has añadido nada en Mi cocina.', 'You have not added anything to My kitchen yet.')
              : t('No hay alimentos con esa búsqueda.', 'No foods match that search.')}{' '}
            <button type="button" onClick={() => { setFilter('all'); setQuery(''); setPage(0); }} className={linkBtn}>{t('Ver todos', 'See all')}</button>
          </p>
        ) : (
          <ul aria-labelledby="plate-catalog" className="grid grid-cols-1 md:grid-cols-2 gap-2">
            {pageFoods.map((food) => {
              const inPlate = items.find((p) => p.food.id === food.id);
              const name = getFoodName(food, lang);
              const highlight = getFoodHighlight(food, lang);
              return (
                <li key={food.id} className="grid grid-cols-[76px_minmax(0,1fr)_44px] items-center gap-3.5 rounded-[26px] bg-secondary p-2.5 pr-3">
                  <RoundPhoto src={getFoodImageUrl(food)} className="size-[76px]" />
                  <div className="min-w-0">
                    <h4 className="text-[15px] font-semibold leading-tight text-foreground text-balance">{name}</h4>
                    {!hideNumbers && (
                      <p className="mt-1 text-sm text-foreground tabular-nums">
                        <span className="font-semibold text-vino">{fmt(food.protein)} {t('g proteína', 'g protein')}</span>, {food.calories} kcal
                      </p>
                    )}
                    {highlight && <p className="mt-0.5 text-[13px] leading-snug text-muted-foreground line-clamp-2">{highlight}</p>}
                  </div>
                  <button type="button" onClick={() => plate.add(food)}
                    aria-label={inPlate
                      ? t(`Añadir ${food.defaultServingGrams} g más de ${name}`, `Add ${food.defaultServingGrams} g more of ${name}`)
                      : t(`Añadir ${name}, porción de ${food.defaultServingGrams} g`, `Add ${name}, ${food.defaultServingGrams} g serving`)}
                    className={`size-11 rounded-full grid place-items-center transition-colors cursor-pointer ${inPlate ? 'bg-verde-ink text-card' : 'bg-card text-foreground hover:bg-segmented'}`}>
                    <Icon name={inPlate ? 'check' : 'add'} size={18} weight="bold" />
                  </button>
                </li>
              );
            })}
          </ul>
        )}
        {pageCount > 1 && (
          <nav aria-label={t('Páginas del catálogo', 'Catalog pages')} className="flex items-center justify-center gap-3 pt-1 text-sm text-muted-foreground tabular-nums">
            <button type="button" onClick={() => setPage(currentPage - 1)} disabled={currentPage === 0} aria-label={t('Página anterior', 'Previous page')} className={roundBtn}>
              <Icon name="chevron_left" size={18} weight="bold" />
            </button>
            <span aria-live="polite">{t(`Página ${currentPage + 1} de ${pageCount}`, `Page ${currentPage + 1} of ${pageCount}`)}</span>
            <button type="button" onClick={() => setPage(currentPage + 1)} disabled={currentPage >= pageCount - 1} aria-label={t('Página siguiente', 'Next page')} className={roundBtn}>
              <Icon name="chevron_right" size={18} weight="bold" />
            </button>
          </nav>
        )}
        {!hideNumbers && <p className="text-center text-sm text-muted-foreground">{t('Valores por 100 g', 'Values per 100 g')}</p>}
      </div>
    </div>
  );
};
