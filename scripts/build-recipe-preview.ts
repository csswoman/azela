/** Regenerate after catalog edits; no recipe prose is authored here. */
import { writeFileSync } from 'node:fs';
import { CATALOG_RECIPES, CATALOG_ORIGINAL_TITLES } from '../src/data/seedRecipes';

const samples = ['Desayuno', 'Almuerzo', 'Cena', 'Snack'].map((tag) =>
  CATALOG_RECIPES.find((recipe) => recipe.imageUrl && recipe.tags.includes(tag))
).filter((recipe) => !!recipe).map(({ id, title, titleEn, imageUrl, tags }) => ({ id, title, titleEn, imageUrl, tags }));
// English titles too: the planner fills meals with titleEn when the app is in English.
const english = CATALOG_RECIPES.flatMap((r) => (r.titleEn ? [{ title: r.titleEn, imageUrl: r.imageUrl }] : []));
const photos = [...CATALOG_RECIPES, ...CATALOG_ORIGINAL_TITLES, ...english]
  .filter((recipe) => recipe.imageUrl)
  .map(({ title, imageUrl }) => ({ title, imageUrl }));
writeFileSync(new URL('../src/data/catalogPreview.generated.json', import.meta.url), JSON.stringify({ samples, photos }) + '\n');
