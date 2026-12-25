'use client';

import { useMemo, useState } from 'react';
import { FOOD_DATABASE, getFoodName, type FoodItem } from '@/data/nutritionFoods';
import { calculatePlateTotals, fitPlateProtein, type NutritionTargets, type PlateIngredient } from '@/lib/nutrition/targets';

const SAMPLE: [string, number][] = [['pechuga-pollo', 120], ['arroz-blanco', 100], ['brocoli-cocido', 100]];

const samplePlate = (avoidNames: string[]): PlateIngredient[] => {
  const avoided = avoidNames.map((n) => n.toLowerCase());
  return SAMPLE.flatMap(([id, grams]) => {
    const food = FOOD_DATABASE.find((f) => f.id === id);
    if (!food) return [];
    const names = [getFoodName(food, 'es').toLowerCase(), getFoodName(food, 'en').toLowerCase()];
    return avoided.some((a) => names.some((n) => n.includes(a))) ? [] : [{ food, grams }];
  });
};

/** The plate being built. It starts as an example, which never counts toward the day. */
export function usePlate(avoidNames: string[], targets: NutritionTargets) {
  // null while the person has not touched the example.
  const [own, setOwn] = useState<PlateIngredient[] | null>(null);
  const avoidKey = avoidNames.join('|');
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const sample = useMemo(() => samplePlate(avoidNames), [avoidKey]);
  const items = own ?? sample;
  const totals = useMemo(() => calculatePlateTotals(items, targets), [items, targets]);
  const change = (fn: (prev: PlateIngredient[]) => PlateIngredient[]) => setOwn((prev) => fn(prev ?? sample));

  return {
    items,
    totals,
    isSample: own === null,
    add: (food: FoodItem) => change((prev) => (prev.some((i) => i.food.id === food.id)
      ? prev.map((i) => (i.food.id === food.id ? { ...i, grams: Math.min(1000, i.grams + food.defaultServingGrams) } : i))
      : [...prev, { food, grams: food.defaultServingGrams }])),
    setGrams: (id: string, grams: number) => change((prev) => {
      const safe = Math.max(0, Math.min(1000, grams));
      return safe === 0 ? prev.filter((i) => i.food.id !== id) : prev.map((i) => (i.food.id === id ? { ...i, grams: safe } : i));
    }),
    remove: (id: string) => change((prev) => prev.filter((i) => i.food.id !== id)),
    clear: () => setOwn([]),
    fit: (grams: number) => change((prev) => fitPlateProtein(prev, grams)),
    /** Back to the example, after logging. */
    reset: () => setOwn(null),
  };
}

export type Plate = ReturnType<typeof usePlate>;
