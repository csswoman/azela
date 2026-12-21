'use client';

import React, { useState, useMemo, useEffect } from 'react';
import {
  FOOD_DATABASE,
  FoodItem,
  FoodCategory,
  CATEGORY_LABELS,
  getFoodName,
  getFoodHighlight,
} from '@/data/nutritionFoods';
import {
  calculatePlateTotals,
  calculateNutritionTargets,
  buildProteinMealPlan,
  evaluatePlateProtein,
  fitPlateProtein,
  mealSlotName,
  PlateIngredient,
  NutritionTargets,
  ProteinMealPlan,
} from '@/lib/nutrition/targets';
import { Icon } from '@/components/ui/Icon';
import { useDisplayPrefs } from '@/hooks/useDisplayPrefs';
import { useLanguage } from '@/i18n/LanguageContext';
import type { NewRecipe } from '@/types/recipes';

const FOODS_PER_PAGE = 8;

export interface PlateSummary {
  protein: number;
  fat: number;
  calories: number;
}

interface PlateBuilderProps {
  weightKg: number;
  /** Height in cm, optional; adjusts targets for larger bodies. */
  heightCm?: number;
  onSaveAsRecipe?: (recipe: NewRecipe) => Promise<void>;
  /** Logs the current built plate into today's saved intake. */
  onLogToToday?: (plate: { label: string; protein: number; fat: number; carbs: number; calories: number }) => Promise<boolean>;
  /** Food names the user avoids in My tastes, excluded from the initial sample plate. */
  avoidNames?: string[];
  language?: 'es' | 'en';
  /** Daily protein split into meals; the plate is rated as one of those meals. */
  mealPlan?: ProteinMealPlan;
  /** Opens the tab where the meal split is set. */
  onOpenTastes?: () => void;
  /** Reports the plate totals so the day's targets can count them. */
  onTotalsChange?: (totals: PlateSummary) => void;
}

/** Slot whose time has most recently passed; before the first meal, the first one. */
const currentSlotIndex = (plan: ProteinMealPlan) => {
  const now = new Date();
  const minutes = now.getHours() * 60 + now.getMinutes();
  let index = 0;
  plan.slots.forEach((slot, i) => {
    const [h, m] = slot.time.split(':').map(Number);
    if (h * 60 + m <= minutes) index = i;
  });
  return index;
};

export const PlateBuilder: React.FC<PlateBuilderProps> = ({
  weightKg,
  heightCm,
  onSaveAsRecipe,
  onLogToToday,
  avoidNames = [],
  language = 'es',
  mealPlan,
  onOpenTastes,
  onTotalsChange,
}) => {
  const { language: contextLang } = useLanguage();
  const activeLang = language || contextLang;
  const isEn = activeLang === 'en';
  const lang = isEn ? 'en' : 'es';
  const { hideNumbers } = useDisplayPrefs();
  const fmt = (n: number, digits = 1) => n.toLocaleString(isEn ? 'en-US' : 'es-ES', { maximumFractionDigits: digits });
  const [plate, setPlate] = useState<PlateIngredient[]>(() => {
    const avoided = avoidNames.map((n) => n.toLowerCase());
    const defaults: PlateIngredient[] = [
      { food: FOOD_DATABASE.find((f) => f.id === 'pechuga-pollo')!, grams: 120 },
      { food: FOOD_DATABASE.find((f) => f.id === 'arroz-blanco')!, grams: 100 },
      { food: FOOD_DATABASE.find((f) => f.id === 'brocoli-cocido')!, grams: 100 },
    ];
    return defaults.filter((item) => {
      const esN = getFoodName(item.food, 'es').toLowerCase();
      const enN = getFoodName(item.food, 'en').toLowerCase();
      return !avoided.some((a) => esN.includes(a) || enN.includes(a));
    });
  });

  const [isSamplePlate, setIsSamplePlate] = useState(true);
  const [catalogOpen, setCatalogOpen] = useState(false);

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<FoodCategory | 'all'>('all');
  const [page, setPage] = useState(0);
  const [saveSuccessMsg, setSaveSuccessMsg] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [isLogging, setIsLogging] = useState(false);

  const targets: NutritionTargets = useMemo(
    () => calculateNutritionTargets(weightKg, heightCm),
    [weightKg, heightCm]
  );

  const plateTotals = useMemo(
    () => calculatePlateTotals(plate, targets),
    [plate, targets]
  );

  useEffect(() => {
    onTotalsChange?.({ protein: plateTotals.protein, fat: plateTotals.fat, calories: plateTotals.calories });
  }, [plateTotals, onTotalsChange]);

  const plan: ProteinMealPlan = useMemo(
    () => mealPlan ?? buildProteinMealPlan(targets, 4),
    [mealPlan, targets]
  );
  const [slotChoice, setSlotChoice] = useState<number | null>(null);
  const slotIndex = Math.min(slotChoice ?? currentSlotIndex(plan), plan.slots.length - 1);
  const slot = plan.slots[slotIndex];
  const slotName = slot ? mealSlotName(slot.label, lang) : '';

  const verdict = evaluatePlateProtein(plateTotals.protein, plan);
  const hasProteinFood = plate.some((i) => i.food.category === 'proteins');
  const canFit = hasProteinFood && Math.abs(plateTotals.protein - plan.perMealGrams) >= 3;
  const handleFitToMeal = () => {
    setIsSamplePlate(false);
    setPlate((prev) => fitPlateProtein(prev, plan.perMealGrams));
  };
  const barPct = Math.min(100, Math.round((plateTotals.protein / Math.max(plan.perMealRange[1], 1)) * 100));

  const filteredFoods = useMemo(() => {
    return FOOD_DATABASE.filter((food) => {
      const matchesCategory =
        selectedCategory === 'all' || food.category === selectedCategory;
      const q = searchQuery.toLowerCase().trim();
      const name = getFoodName(food, lang).toLowerCase();
      const highlight = (getFoodHighlight(food, lang) || '').toLowerCase();
      const matchesSearch =
        !q ||
        name.includes(q) ||
        food.name.toLowerCase().includes(q) ||
        highlight.includes(q);
      return matchesCategory && matchesSearch;
    });
  }, [searchQuery, selectedCategory, lang]);

  const handleAddFood = (food: FoodItem) => {
    setIsSamplePlate(false);
    setPlate((prev) => {
      const existing = prev.find((item) => item.food.id === food.id);
      if (existing) {
        return prev.map((item) =>
          item.food.id === food.id
            ? { ...item, grams: item.grams + food.defaultServingGrams }
            : item
        );
      }
      return [...prev, { food, grams: food.defaultServingGrams }];
    });
  };

  const handleRemoveFood = (foodId: string) => {
    setIsSamplePlate(false);
    setPlate((prev) => prev.filter((item) => item.food.id !== foodId));
  };

  const handleUpdateGrams = (foodId: string, grams: number) => {
    setIsSamplePlate(false);
    const safeGrams = Math.max(0, Math.min(1000, grams));
    if (safeGrams === 0) {
      handleRemoveFood(foodId);
    } else {
      setPlate((prev) =>
        prev.map((item) =>
          item.food.id === foodId ? { ...item, grams: safeGrams } : item
        )
      );
    }
  };

  const handleSaveToRecipes = async () => {
    if (plate.length === 0 || !onSaveAsRecipe) return;
    setIsSaving(true);
    setSaveSuccessMsg(null);
    try {
      const title = hideNumbers
        ? (isEn ? 'My plate' : 'Mi plato')
        : (isEn
            ? `High-Protein Plate (${plateTotals.protein}g P · ${plateTotals.calories} kcal)`
            : `Plato Alto en Proteína (${plateTotals.protein}g P · ${plateTotals.calories} kcal)`);
      const ingredients = plate.map((item) => {
        const foodLabel = getFoodName(item.food, lang);
        if (hideNumbers) return `${item.grams}g ${foodLabel}`;
        const p = Math.round((item.food.protein * item.grams) / 100);
        const c = Math.round((item.food.calories * item.grams) / 100);
        return isEn
          ? `${item.grams}g ${foodLabel} (~${p}g protein, ${c} kcal)`
          : `${item.grams}g de ${foodLabel} (~${p}g proteína, ${c} kcal)`;
      });
      const steps = isEn
        ? [
            'Weigh and cook each ingredient using your preferred method (grill, oven, or steam).',
            'Plate by pairing your main protein source with the chosen carbohydrates and vegetables.',
            hideNumbers
              ? 'Enjoy this meal at your own pace.'
              : `Enjoy this plate providing ${plateTotals.protein}g protein and ${plateTotals.calories} kcal. Leave about ${plan.spacingHours} hours before your next protein meal.`,
          ]
        : [
            'Pesar y cocinar cada alimento según el método preferido (plancha, horno o vapor).',
            'Emplatar combinando la fuente principal de proteína con los carbohidratos y vegetales seleccionados.',
            hideNumbers
              ? 'Disfrutar este plato con calma.'
              : `Disfrutar este plato que aporta ${plateTotals.protein}g de proteína y ${plateTotals.calories} kcal. Deja unas ${plan.spacingHours} horas antes de tu siguiente comida con proteína.`,
          ];

      await onSaveAsRecipe({
        title,
        description: hideNumbers
          ? (isEn ? 'Plate built with the plate builder.' : 'Plato armado con el constructor de platos.')
          : (isEn
              ? `High-protein plate for your muscle and blood sugar. Provides ${plateTotals.protein}g protein (${plateTotals.proteinPercentOfDaily}% of your daily target; per-meal target is ${plan.perMealRange[0]}-${plan.perMealRange[1]}g).`
              : `Plato con buena proteína para tu músculo y tu glucosa. Aporta ${plateTotals.protein}g de proteína (${plateTotals.proteinPercentOfDaily}% de tu meta diaria; la meta por comida es ${plan.perMealRange[0]}-${plan.perMealRange[1]}g).`),
        language: isEn ? 'en' : 'es',
        readyInMinutes: 20,
        servings: 1,
        ingredients,
        steps,
        nutrition: {
          calories: plateTotals.calories,
          protein: plateTotals.protein,
          carbohydrates: plateTotals.carbohydrates,
          fat: plateTotals.fat,
        },
        tags: isEn
          ? (hideNumbers || verdict.status === 'low' ? ['Plate Builder'] : ['High Protein', 'Plate Builder'])
          : (hideNumbers || verdict.status === 'low' ? ['Constructor de Platos'] : ['Alto en Proteína', 'Constructor de Platos']),
      });

      setSaveSuccessMsg(isEn ? 'Plate saved to your Recipes!' : '¡Plato guardado con éxito en tus Recetas!');
      setTimeout(() => setSaveSuccessMsg(null), 4000);
    } catch {
      setSaveSuccessMsg(isEn ? 'Error saving recipe. Try again.' : 'Error al guardar la receta. Inténtalo de nuevo.');
    } finally {
      setIsSaving(false);
    }
  };

  const categories: (FoodCategory | 'all')[] = [
    'all',
    'proteins',
    'carbohydrates',
    'vegetables',
    'fruits',
    'healthy_fats',
    'dairy_alternatives',
  ];

  const pageCount = Math.max(1, Math.ceil(filteredFoods.length / FOODS_PER_PAGE));
  const currentPage = Math.min(page, pageCount - 1);
  const pageFoods = filteredFoods.slice(currentPage * FOODS_PER_PAGE, (currentPage + 1) * FOODS_PER_PAGE);

  const verdictText = (() => {
    if (verdict.status === 'low') {
      return isEn
        ? <>About <strong className="text-foreground">{verdict.missingGrams} g</strong> short of this meal&apos;s target.</>
        : <>Te faltan unos <strong className="text-foreground">{verdict.missingGrams} g</strong> para la meta de esta comida.</>;
    }
    if (verdict.status === 'good') return isEn ? 'Good amount for one meal.' : 'Buena cantidad para una comida.';
    if (verdict.status === 'high') {
      if (verdict.mealsCovered < 1.5) {
        return isEn ? 'A bit more than one meal needs; you can split it.' : 'Un poco más de lo necesario para una comida; puedes repartirla.';
      }
      return isEn
        ? <>About <strong className="text-foreground">{fmt(verdict.mealsCovered)} meals</strong> of protein. Move some to another meal.</>
        : <>Equivale a unas <strong className="text-foreground">{fmt(verdict.mealsCovered)} comidas</strong> de proteína. Pasa parte a otra comida.</>;
    }
    return null;
  })();

  return (
    <section aria-labelledby="plate-title" className="w-full bg-card rounded-3xl p-5 sm:p-8 flex flex-col gap-6">
      {/* Header + meal picker */}
      <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
        <div className="min-w-0">
          <h2 id="plate-title" className="text-foreground text-lg sm:text-xl font-semibold tracking-tight text-balance">
            {isEn ? 'Build your plate' : 'Arma tu plato'}
          </h2>
          <p className="text-sm text-muted-foreground text-pretty mt-0.5">
            {isEn ? 'Pick the meal and add foods from the catalog. Your split is set in ' : 'Elige la comida y suma alimentos del catálogo. Tu reparto se ajusta en '}
            {onOpenTastes ? (
              <button type="button" onClick={onOpenTastes} className="font-semibold text-vino hover:underline underline-offset-4">
                {isEn ? 'My tastes' : 'Mis gustos'}
              </button>
            ) : (
              <span className="font-semibold text-foreground">{isEn ? 'My tastes' : 'Mis gustos'}</span>
            )}
            .
          </p>
        </div>
        {plan.slots.length > 0 && (
          <div role="group" aria-label={isEn ? 'Meal' : 'Comida'} className="flex flex-wrap sm:flex-nowrap gap-1 bg-secondary p-1 rounded-3xl sm:rounded-full shrink-0 max-w-full">
            {plan.slots.map((s, i) => (
              <button
                key={s.index}
                type="button"
                aria-pressed={i === slotIndex}
                onClick={() => setSlotChoice(i)}
                className={`flex-1 sm:flex-none shrink-0 min-h-11 px-3 sm:px-5 rounded-full text-xs sm:text-sm whitespace-nowrap transition-colors tabular-nums cursor-pointer ${
                  i === slotIndex ? 'bg-foreground text-background font-semibold' : 'text-muted-foreground hover:text-foreground'
                }`}
              >
                {mealSlotName(s.label, lang)}
                {!hideNumbers && <> · ~{s.proteinGrams} g</>}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Plate */}
      <div className="rounded-3xl bg-secondary p-4 sm:p-6 grid grid-cols-1 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] gap-5 lg:gap-6 items-start">
        <div className="flex flex-col gap-4 min-w-0">
          <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-lg font-semibold text-foreground">
                {isEn ? 'Your plate' : 'Tu plato'}
                {slotName && <span className="font-semibold"> · {slotName.toLowerCase()}</span>}
              </h3>
              {isSamplePlate && plate.length > 0 && (
                <span className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-card text-muted-foreground text-xs font-medium">
                  {isEn ? 'Sample plate' : 'Plato de ejemplo'}
                </span>
              )}
            </div>
            <span className="text-sm text-muted-foreground tabular-nums">
              {isEn
                ? `${plate.length} ${plate.length === 1 ? 'food' : 'foods'} · ${plateTotals.totalWeightGrams} g`
                : `${plate.length} ${plate.length === 1 ? 'alimento' : 'alimentos'} · ${plateTotals.totalWeightGrams} g`}
            </span>
          </div>

          {!hideNumbers && (
            <dl className="grid grid-cols-4 gap-2">
              {[
                { label: 'kcal', value: fmt(plateTotals.calories, 0), strong: false },
                { label: isEn ? 'Protein' : 'Proteína', value: `${fmt(plateTotals.protein)} g`, strong: true },
                { label: isEn ? 'Carbs' : 'Carbs', value: `${fmt(plateTotals.carbohydrates, 0)} g`, strong: false },
                { label: isEn ? 'Fats' : 'Grasas', value: `${fmt(plateTotals.fat, 0)} g`, strong: false },
              ].map((m) => (
                <div key={m.label} className="rounded-2xl bg-card px-1 py-3 text-center min-w-0 flex flex-col-reverse">
                  <dt className={`text-sm ${m.strong ? 'text-vino' : 'text-muted-foreground'}`}>{m.label}</dt>
                  <dd className={`text-lg sm:text-xl font-semibold tabular-nums tracking-tight ${m.strong ? 'text-vino' : 'text-foreground'}`}>{m.value}</dd>
                </div>
              ))}
            </dl>
          )}

          {!hideNumbers && plate.length > 0 && (
            <div className="rounded-2xl bg-card p-4 flex flex-col gap-2.5">
              <div className="flex flex-wrap justify-between items-baseline gap-x-3 gap-y-1 text-sm">
                <span className="text-foreground">{isEn ? 'Protein in this meal' : 'Proteína de esta comida'}</span>
                <span className="tabular-nums text-muted-foreground">
                  <strong className="font-semibold text-foreground">{fmt(plateTotals.protein)} g</strong>
                  {isEn
                    ? ` of ~${plan.perMealGrams} g (min ${plan.perMealRange[0]}–${plan.perMealRange[1]} g)`
                    : ` de ~${plan.perMealGrams} g (mín. ${plan.perMealRange[0]}–${plan.perMealRange[1]} g)`}
                </span>
              </div>
              <div
                role="meter"
                aria-valuemin={0}
                aria-valuemax={plan.perMealRange[1]}
                aria-valuenow={Math.min(plan.perMealRange[1], plateTotals.protein)}
                aria-label={isEn ? 'Plate protein versus meal target' : 'Proteína de este plato frente a la meta de una comida'}
                className="w-full h-2 bg-secondary rounded-full overflow-hidden"
              >
                <div className="h-full rounded-full bg-rosa transition-[width] duration-300" style={{ width: `${barPct}%` }} />
              </div>
              <p role="status" className="text-sm text-muted-foreground text-pretty">{verdictText}</p>
              {canFit && (
                <button
                  type="button"
                  onClick={handleFitToMeal}
                  className="self-start inline-flex items-center gap-1.5 min-h-10 text-sm font-semibold text-vino hover:underline underline-offset-4"
                >
                  <Icon name="auto_fix_high" size={16} weight="bold" />
                  {isEn ? `Fit to ${plan.perMealGrams} g` : `Ajustar a ${plan.perMealGrams} g`}
                </button>
              )}
            </div>
          )}

          {hideNumbers && plate.length > 0 && (
            <p className="rounded-2xl bg-card p-4 text-sm text-muted-foreground text-pretty">
              {!hasProteinFood
                ? (isEn ? 'Add a palm-sized protein source to help this meal sustain you.' : 'Agrega una fuente de proteína del tamaño de tu palma para que este plato te sostenga.')
                : (isEn ? `A portion of protein like this plate, ${plan.mealsPerDay} times a day, works better than crowding it into one meal.` : `Una porción de proteína como la de este plato, ${plan.mealsPerDay} veces al día, rinde más que juntarla en una sola comida.`)}
            </p>
          )}

          <div className="flex flex-wrap gap-2">
            {plate.length > 0 && (
              <button
                type="button"
                onClick={() => { setIsSamplePlate(false); setPlate([]); }}
                className="shrink-0 min-h-12 px-5 rounded-full bg-card text-sm font-semibold text-foreground hover:text-destructive transition-colors cursor-pointer whitespace-nowrap"
              >
                {isEn ? 'Clear' : 'Vaciar'}
              </button>
            )}
            {onLogToToday && (
              <button
                type="button"
                disabled={plate.length === 0 || isLogging}
                onClick={async () => {
                  if (plate.length === 0 || !onLogToToday) return;
                  setIsLogging(true);
                  setSaveSuccessMsg(null);
                  try {
                    const label = `${slotName || (isEn ? 'Plate' : 'Plato')}: ${plate.map((i) => getFoodName(i.food, lang)).slice(0, 3).join(', ')}`;
                    const ok = await onLogToToday({
                      label,
                      protein: plateTotals.protein,
                      fat: plateTotals.fat,
                      carbs: plateTotals.carbohydrates,
                      calories: plateTotals.calories,
                    });
                    if (ok) {
                      setSaveSuccessMsg(isEn ? 'Logged to today’s totals.' : 'Registrado en tu día de hoy.');
                      setTimeout(() => setSaveSuccessMsg(null), 4000);
                    }
                  } finally {
                    setIsLogging(false);
                  }
                }}
                className="flex-1 min-w-[140px] min-h-12 bg-primary hover:bg-primary/90 text-primary-foreground font-semibold px-5 rounded-full transition-colors flex items-center justify-center gap-2 disabled:opacity-50 cursor-pointer whitespace-nowrap"
              >
                <Icon name="add_task" size={18} weight="bold" />
                {isLogging ? (isEn ? 'Logging…' : 'Registrando…') : (isEn ? 'Log to today' : 'Registrar en hoy')}
              </button>
            )}
            {onSaveAsRecipe && (
              <button
                type="button"
                disabled={plate.length === 0 || isSaving}
                onClick={handleSaveToRecipes}
                className="flex-1 min-w-[155px] min-h-12 bg-vino text-card font-semibold px-5 rounded-full hover:opacity-90 transition-opacity flex items-center justify-center gap-2 disabled:opacity-50 cursor-pointer whitespace-nowrap"
              >
                <Icon name="bookmark_add" size={18} weight="bold" />
                {isSaving ? (isEn ? 'Saving…' : 'Guardando…') : (isEn ? 'Save as recipe' : 'Guardar como receta')}
              </button>
            )}
          </div>
          {saveSuccessMsg && (
            <p role="status" className="-mt-2 text-sm text-center font-medium text-leaf">{saveSuccessMsg}</p>
          )}
        </div>

        <div className="flex flex-col gap-3 min-w-0">
          <h3 className="text-sm font-semibold text-foreground">{isEn ? 'On your plate' : 'En tu plato'}</h3>
          {plate.length === 0 ? (
            <div className="rounded-2xl bg-card py-10 px-4 text-center flex flex-col items-center gap-2">
              <Icon name="bowl_food" size={36} weight="regular" className="text-muted-foreground/50" />
              <p className="text-base text-foreground">{isEn ? 'Your plate is empty' : 'Tu plato está vacío'}</p>
              <p className="text-sm text-muted-foreground max-w-xs text-pretty">
                {hideNumbers
                  ? (isEn ? 'Pick foods from the catalog to build your plate.' : 'Elige alimentos del catálogo para armar tu plato.')
                  : (isEn ? 'Pick foods from the catalog to see calories and protein.' : 'Elige alimentos del catálogo para ver sus calorías y su proteína.')}
              </p>
            </div>
          ) : (
            <ul className="flex flex-col gap-2">
              {plate.map((item) => {
                const factor = item.grams / 100;
                const itemCals = Math.round(item.food.calories * factor);
                const itemProt = fmt(item.food.protein * factor);
                const foodName = getFoodName(item.food, lang);
                const stepBtn = 'size-10 shrink-0 rounded-full bg-card shadow-xs hover:bg-accent text-foreground inline-flex items-center justify-center transition-colors';
                return (
                  <li key={item.food.id} className="rounded-2xl bg-card p-2.5 sm:p-3 flex flex-wrap sm:flex-nowrap items-center gap-x-3 gap-y-2">
                    <div className="size-12 sm:size-14 shrink-0 rounded-full overflow-hidden bg-secondary">
                      {item.food.imageUrl && (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={item.food.imageUrl} alt="" loading="lazy" width={56} height={56} className="w-full h-full object-cover" />
                      )}
                    </div>
                    <div className="flex-1 min-w-0 basis-40">
                      <span className="text-[15px] font-medium text-foreground block text-balance leading-snug">{foodName}</span>
                      <span className="text-sm text-muted-foreground tabular-nums">
                        {hideNumbers
                          ? `${item.grams} g`
                          : <>{itemCals} kcal · <span className="text-vino font-semibold">{itemProt} g {isEn ? 'protein' : 'de proteína'}</span></>}
                      </span>
                    </div>
                    <div className="flex items-center gap-1 rounded-full border border-border p-0.5 ml-auto">
                      <button type="button" onClick={() => handleUpdateGrams(item.food.id, item.grams - 25)} aria-label={isEn ? `Remove 25 g of ${foodName}` : `Quitar 25 g de ${foodName}`} className={stepBtn}>
                        <Icon name="remove" size={16} weight="bold" />
                      </button>
                      <label className="flex items-baseline gap-0.5 justify-center">
                        <span className="sr-only">{isEn ? `Grams of ${foodName}` : `Gramos de ${foodName}`}</span>
                        <input
                          type="number"
                          min="0"
                          max="1000"
                          step="5"
                          value={item.grams}
                          onChange={(e) => handleUpdateGrams(item.food.id, parseInt(e.target.value) || 0)}
                          className="w-11 text-right text-base font-semibold tabular-nums bg-transparent text-foreground focus:outline-none focus:ring-2 focus:ring-primary rounded [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
                        />
                        <span className="text-base font-semibold text-foreground pr-1">g</span>
                      </label>
                      <button type="button" onClick={() => handleUpdateGrams(item.food.id, item.grams + 25)} aria-label={isEn ? `Add 25 g of ${foodName}` : `Añadir 25 g de ${foodName}`} className={stepBtn}>
                        <Icon name="add" size={16} weight="bold" />
                      </button>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleRemoveFood(item.food.id)}
                      aria-label={isEn ? `Delete ${foodName}` : `Eliminar ${foodName}`}
                      className="size-10 shrink-0 rounded-full text-muted-foreground hover:text-destructive hover:bg-secondary inline-flex items-center justify-center transition-colors"
                    >
                      <Icon name="close" size={16} weight="bold" />
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </div>

      {/* Catalog (collapsible on mobile to keep Today compact; always open on lg+) */}
      <div className="flex flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 id="plate-catalog" className="text-lg font-semibold text-foreground">{isEn ? 'Food catalog' : 'Catálogo de alimentos'}</h3>
            <p className="text-sm text-muted-foreground">
              {isEn
                ? (hideNumbers ? 'Tap + to add to your plate' : 'Values per 100 g · tap + to add to your plate')
                : (hideNumbers ? 'Toca + para añadir a tu plato' : 'Valores por 100 g · toca + para añadir a tu plato')}
            </p>
          </div>
          <button
            type="button"
            aria-expanded={catalogOpen}
            onClick={() => setCatalogOpen((v) => !v)}
            className="lg:hidden min-h-11 px-4 rounded-full bg-secondary text-sm font-semibold text-foreground inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Icon name={catalogOpen ? 'expand_less' : 'add'} size={18} />
            {catalogOpen ? (isEn ? 'Hide catalog' : 'Ocultar catálogo') : (isEn ? 'Add foods' : 'Añadir alimentos')}
          </button>
        </div>

        <div className={`${catalogOpen ? 'flex' : 'hidden'} lg:flex flex-col gap-4`}>
        <div className="relative">
          <span className="absolute left-5 top-1/2 -translate-y-1/2 text-muted-foreground pointer-events-none">
            <Icon name="search" size={18} weight="bold" />
          </span>
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => { setSearchQuery(e.target.value); setPage(0); }}
            aria-label={isEn ? 'Search food' : 'Buscar alimento'}
            placeholder={isEn ? 'Search food (e.g. chicken)' : 'Buscar alimento (ej. pollo)'}
            className="w-full pl-12 pr-12 min-h-14 bg-secondary rounded-full text-base text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary [&::-webkit-search-cancel-button]:hidden"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => { setSearchQuery(''); setPage(0); }}
              aria-label={isEn ? 'Clear search' : 'Borrar búsqueda'}
              className="absolute right-2 top-1/2 -translate-y-1/2 size-10 inline-flex items-center justify-center rounded-full text-muted-foreground hover:text-foreground"
            >
              <Icon name="close" size={16} weight="bold" />
            </button>
          )}
        </div>

        <div className="flex gap-2 overflow-x-auto scrollbar-hide -mx-1 px-1 sm:flex-wrap sm:overflow-visible" role="group" aria-label={isEn ? 'Categories' : 'Categorías'}>
          {categories.map((cat) => {
            const isSelected = selectedCategory === cat;
            const label = cat === 'all' ? (isEn ? 'All' : 'Todos') : CATEGORY_LABELS[cat][lang];
            return (
              <button
                key={cat}
                type="button"
                onClick={() => { setSelectedCategory(cat); setPage(0); }}
                aria-pressed={isSelected}
                className={`shrink-0 px-4 min-h-11 rounded-full text-sm whitespace-nowrap transition-colors ${
                  isSelected
                    ? 'bg-foreground text-background font-semibold'
                    : 'bg-secondary text-foreground hover:bg-accent'
                }`}
              >
                {label}
              </button>
            );
          })}
        </div>

        {filteredFoods.length === 0 ? (
          <p className="py-12 text-center text-muted-foreground text-base">
            {isEn ? 'No foods found matching that term.' : 'No hay alimentos con ese término.'}
          </p>
        ) : (
          <ul className="grid grid-cols-1 min-[480px]:grid-cols-2 lg:grid-cols-4 gap-3">
            {pageFoods.map((food) => {
              const inPlate = plate.find((p) => p.food.id === food.id);
              const foodName = getFoodName(food, lang);
              const foodHighlight = getFoodHighlight(food, lang);
              return (
                <li key={food.id} className="rounded-3xl bg-secondary p-2 pb-4 flex flex-col gap-3">
                  <div className="w-full aspect-[2/1] rounded-2xl overflow-hidden bg-card">
                    {food.imageUrl && (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={food.imageUrl} alt="" loading="lazy" className="w-full h-full object-cover" />
                    )}
                  </div>
                  <div className="px-2 flex-1 flex flex-col gap-2">
                    <h4 className="font-semibold text-foreground text-base leading-snug text-balance">{foodName}</h4>
                    {foodHighlight && <p className="text-sm text-muted-foreground text-pretty">{foodHighlight}</p>}
                    <div className="mt-auto flex items-center justify-between gap-2 pt-1">
                      <p className="text-sm text-muted-foreground tabular-nums">
                        {!hideNumbers && (
                          <>
                            <span className="text-vino font-semibold">{fmt(food.protein)} g {isEn ? 'protein' : 'proteína'}</span>
                            {' · '}{food.calories} kcal
                          </>
                        )}
                      </p>
                      <button
                        type="button"
                        onClick={() => handleAddFood(food)}
                        aria-label={inPlate ? (isEn ? `Add ${food.defaultServingGrams} g more of ${foodName}` : `Añadir ${food.defaultServingGrams} g más de ${foodName}`) : (isEn ? `Add ${foodName} to plate` : `Agregar ${foodName} al plato`)}
                        className={`shrink-0 min-h-10 rounded-full text-sm font-semibold transition-colors inline-flex items-center justify-center gap-1 ${
                          inPlate ? 'px-3 bg-rosa-soft text-vino' : 'size-10 bg-card text-foreground hover:bg-accent shadow-xs'
                        }`}
                      >
                        <Icon name={inPlate ? 'check' : 'add'} size={16} weight="bold" />
                        {inPlate && <span className="tabular-nums">{inPlate.grams} g</span>}
                      </button>
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
        {pageCount > 1 && (
          <nav aria-label={isEn ? 'Catalog pages' : 'Páginas del catálogo'} className="flex items-center justify-center gap-4">
            <button
              type="button"
              onClick={() => setPage(currentPage - 1)}
              disabled={currentPage === 0}
              aria-label={isEn ? 'Previous page' : 'Página anterior'}
              className="size-11 rounded-full bg-secondary hover:bg-accent text-foreground inline-flex items-center justify-center transition-colors disabled:opacity-40"
            >
              <Icon name="chevron_left" size={18} weight="bold" />
            </button>
            <span className="text-sm text-muted-foreground tabular-nums" aria-live="polite">
              {isEn ? `Page ${currentPage + 1} of ${pageCount}` : `Página ${currentPage + 1} de ${pageCount}`}
            </span>
            <button
              type="button"
              onClick={() => setPage(currentPage + 1)}
              disabled={currentPage >= pageCount - 1}
              aria-label={isEn ? 'Next page' : 'Página siguiente'}
              className="size-11 rounded-full bg-secondary hover:bg-accent text-foreground inline-flex items-center justify-center transition-colors disabled:opacity-40"
            >
              <Icon name="chevron_right" size={18} weight="bold" />
            </button>
          </nav>
        )}
        </div>
      </div>
    </section>
  );
};
