import type { Language } from '@/i18n/translations';
import type { MealAnalysis, Range } from './mealAnalysis';
import { glycemicScore, ingredientSwaps } from './glycemicImpact';

export interface ScannedProductNutriments {
  calories100g: number | null;
  carbs100g: number | null;
  sugars100g: number | null;
  fiber100g: number | null;
  protein100g: number | null;
  fat100g: number | null;
}

export interface ScannedProduct {
  code: string;
  name: string;
  brand: string;
  imageUrl: string | null;
  servingSize: string | null;
  ingredientsText: string | null;
  nutriments: ScannedProductNutriments;
}

/** Parses raw product payload from Open Food Facts API v2. */
export function parseOpenFoodFactsProduct(data: any): ScannedProduct | null {
  const p = data?.product;
  if (!p || data?.status !== 1) return null;

  const n = p.nutriments || {};
  const numOrNull = (v: any): number | null => {
    const val = typeof v === 'number' ? v : parseFloat(v);
    return Number.isFinite(val) && val >= 0 ? Math.round(val * 10) / 10 : null;
  };

  return {
    code: String(p.code || data.code || '').trim(),
    name: (p.product_name || p.product_name_es || p.product_name_en || 'Producto sin nombre').trim(),
    brand: (p.brands || '').trim(),
    imageUrl: p.image_url || p.image_front_url || null,
    servingSize: p.serving_size || null,
    ingredientsText: p.ingredients_text || p.ingredients_text_es || p.ingredients_text_en || null,
    nutriments: {
      calories100g: numOrNull(n['energy-kcal_100g']),
      carbs100g: numOrNull(n['carbohydrates_100g']),
      sugars100g: numOrNull(n['sugars_100g']),
      fiber100g: numOrNull(n['fiber_100g']),
      protein100g: numOrNull(n['proteins_100g']),
      fat100g: numOrNull(n['fat_100g']),
    },
  };
}

function toRange(val: number | null): Range | null {
  if (val === null) return null;
  return { min: Math.round(val), max: Math.round(val) };
}

/**
 * Transforms a scanned product into a standard MealAnalysis structure
 * so it renders in the existing CycleSync nutrition cards seamlessly.
 */
export function productToMealAnalysis(
  product: ScannedProduct,
  lang: Language = 'es',
  opts: { pmos: boolean; hideNumbers: boolean } = { pmos: true, hideNumbers: false }
): MealAnalysis {
  const isEs = lang === 'es';
  const { carbs100g, fiber100g, sugars100g, protein100g, fat100g, calories100g } = product.nutriments;

  const serving = (product.servingSize ?? '').match(/(?:^|\s|\()([\d]+(?:[.,]\d+)?)\s*(g|ml)\b/i);
  const amount = serving ? Number(serving[1].replace(',', '.')) : 0;
  const factor = amount > 0 ? amount / 100 : 1;
  const portion = amount > 0 ? product.servingSize! : (isEs ? 'Base de la etiqueta (100 g o 100 ml)' : 'Label basis (100 g or 100 ml)');
  const calories = toRange(calories100g === null ? null : calories100g * factor);
  const macros = carbs100g === null || protein100g === null || fat100g === null ? null : {
    carbs: toRange(carbs100g * factor)!,
    protein: toRange(protein100g * factor)!,
    fat: toRange(fat100g * factor)!,
  };
  const value = glycemicScore(carbs100g, fiber100g, protein100g, fat100g);
  const name = product.brand ? `${product.name} (${product.brand})` : product.name;
  const suggestions = ingredientSwaps([product.name, product.ingredientsText ?? ''], isEs);
  if (carbs100g != null && fiber100g != null && carbs100g > 10 && carbs100g / Math.max(1, fiber100g) > 5) {
    suggestions.push({
      title: isEs ? 'Añade una fuente de fibra' : 'Add a source of fiber',
      detail: isEs ? 'Acompáñalo con verduras o legumbres si te apetece.' : 'Pair it with vegetables or legumes if you like.',
    });
  }

  return {
    summary: name,
    ingredients: product.ingredientsText ? [product.ingredientsText] : [],
    foods: [{ name, portion, ...(opts.hideNumbers || !calories ? {} : { kcal: calories }) }],
    calories: opts.hideNumbers ? null : calories,
    macros: opts.hideNumbers ? null : macros,
    fiber: fiber100g === null ? null : toRange(fiber100g * factor),
    sugars: sugars100g === null ? null : toRange(sugars100g * factor),
    macroBalance: macros,
    micronutrients: [],
    score: null,
    glycemicScore: value,
    protein: null,
    suggestions,
  };
}
