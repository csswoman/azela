import type { MealPoint } from './mealAnalysis';

export function glycemicScore(carbs?: number | null, fiber?: number | null, protein?: number | null, fat?: number | null): number | null {
  if (carbs == null || fiber == null || protein == null || fat == null) return null;
  if (![carbs, fiber, protein, fat].every((value) => Number.isFinite(value) && value >= 0)) return null;
  const ratio = carbs / Math.max(1, fiber);
  const carbShare = carbs / Math.max(1, carbs + protein + fat);
  const load = Math.min(1, carbs / 50);
  return Math.max(1, Math.round(10 - load * (Math.min(7, ratio / 2) + 2 * carbShare)));
}

const swaps = [
  { match: /\b(arroz blanco|white rice)\b/, es: ['Prueba quinoa', 'Cambia parte del arroz blanco por quinoa o combínalo con lentejas.'], en: ['Try quinoa', 'Replace some white rice with quinoa or pair it with lentils.'] },
  { match: /\b(harina (?:de trigo )?refinada|harina blanca|white flour|refined (?:wheat )?flour|pan blanco|white bread)\b/, es: ['Prueba una opción integral', 'Prueba una versión integral para incorporar más fibra.'], en: ['Try a whole-grain option', 'Try a whole-grain version to add more fiber.'] },
  { match: /\b(azucar|jarabe de glucosa|sugar|glucose syrup)\b/, es: ['Compara alternativas', 'Si buscas algo menos dulce, compara con una versión sin azúcares añadidos.'], en: ['Compare alternatives', 'If you want something less sweet, compare with a version without added sugar.'] },
];

export function ingredientSwaps(ingredients: string[], isEs: boolean): MealPoint[] {
  const text = ingredients.join(' ').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  return swaps.filter(({ match }) => match.test(text)).map((swap) => {
    const [title, detail] = isEs ? swap.es : swap.en;
    return { title, detail };
  });
}
