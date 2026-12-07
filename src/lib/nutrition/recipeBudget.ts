import type { Recipe, RecipeBudget } from '@/types/recipes';

export const RECIPE_BUDGETS: RecipeBudget[] = ['low', 'medium', 'high'];

export const BUDGET_LABELS: Record<RecipeBudget, { es: string; en: string }> = {
  low: { es: 'Económica', en: 'Budget' },
  medium: { es: 'Moderada', en: 'Moderate' },
  high: { es: 'Mayor costo', en: 'Higher cost' },
};

export function parseRecipeBudget(v: unknown): RecipeBudget | undefined {
  return v === 'low' || v === 'medium' || v === 'high' ? v : undefined;
}

const strip = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();

const HIGH_COST_ITEMS = [
  'salmon',
  'camaron',
  'langostino',
  'marisco',
  'pulpo',
  'calamar',
  'langosta',
  'cordero',
  'solomillo',
  'lomo fino',
  'filete',
  'pistacho',
  'macadamia',
  'pinon',
  'burrata',
  'brie',
  'trufa',
  'azafran',
];

const MEDIUM_COST_ITEMS = [
  'almendra',
  'nuez',
  'nueces',
  'quinoa',
  'quinua',
  'chia',
  'aguacate',
  'palta',
  'arandano',
  'frambuesa',
  'esparrago',
  'feta',
  'ricota',
  'ricotta',
  'parmesano',
  'tofu',
  'tempeh',
  'yogur griego',
  'greek yogurt',
  'trucha',
  'bacalao',
  'cacao',
  'linaza',
  'semillas de calabaza',
];

/**
 * Returns the explicit recipe budget if stored, or estimates a tier from ingredients
 * so existing catalog recipes work in the budget filter immediately.
 */
export function resolveRecipeBudget(
  recipe: Pick<Recipe, 'budget' | 'ingredients' | 'ingredientsEn'>,
): RecipeBudget {
  if (recipe.budget) return recipe.budget;
  const text = strip([...(recipe.ingredients ?? []), ...(recipe.ingredientsEn ?? [])].join(' '));

  let score = 0;
  for (const item of HIGH_COST_ITEMS) {
    if (text.includes(item)) score += 2;
  }
  for (const item of MEDIUM_COST_ITEMS) {
    if (text.includes(item)) score += 1;
  }
  if ((recipe.ingredients?.length ?? 0) >= 10) score += 1;

  if (score >= 3) return 'high';
  if (score >= 1) return 'medium';
  return 'low';
}
