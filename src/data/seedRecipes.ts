import catalogData from './catalogRecipes.json';
import { RECIPE_TRANSLATIONS } from './catalogRecipeTranslations';
import type { Recipe } from '@/types/recipes';

function slugify(text: string): string {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)+/g, '');
}

/** Catalog entries renamed after publishing keep `idSeed` (their old title) so saved favorites still match. */

export const CATALOG_RECIPES: Recipe[] = (catalogData as any[]).map((r, idx) => {
  const categoryTag = r.category
    ? r.category.charAt(0).toUpperCase() + r.category.slice(1)
    : 'Almuerzo';

  const tags = Array.from(
    new Set([
      categoryTag,
      ...(r.tags || []).map((t: string) =>
        t.replace(/-/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase())
      ),
    ])
  );

  const trans = RECIPE_TRANSLATIONS[r.title];
  const titleEs = trans?.titleEs || r.title;
  const descriptionEs = trans?.descriptionEs || r.description || '';
  const titleEn = trans?.titleEn ?? r.titleEn;
  const descriptionEn = trans?.descriptionEn ?? r.descriptionEn;

  return {
    // New recipes set an explicit `id` (stable, independent of title and position); older ones keep the legacy formula.
    id: r.id ?? `catalog-${slugify(r.idSeed ?? r.title)}-${idx}`,
    ownerId: null,
    source: 'custom',
    language: 'es',
    title: titleEs,
    titleEn,
    description: descriptionEs,
    descriptionEn,
    imageUrl: r.imageUrl || null,
    readyInMinutes: r.prepTime ?? 25,
    servings: r.servings ?? 1,
    ingredients: r.ingredients || [],
    steps: r.instructions || [],
    ingredientsEn: r.ingredientsEn,
    stepsEn: r.instructionsEn,
    country: r.country,
    region: r.region,
    nutrition: {
      calories: r.calories,
      protein: r.protein,
      carbohydrates: r.carbs,
      fat: r.fat,
      ...(r.fiber != null ? { fiber: r.fiber } : {}),
      ...(r.sugars != null ? { sugars: r.sugars } : {}),
    },
    tags,
    createdAt: new Date('2026-01-01T00:00:00Z').toISOString(),
  };
});
/** Original (pre-translation) catalog titles: planner entries saved before the rename still carry them, so photo lookups need them too. */
export const CATALOG_ORIGINAL_TITLES: { title: string; imageUrl: string | null }[] = (catalogData as any[]).map((r) => ({ title: r.title, imageUrl: r.imageUrl || null }));
