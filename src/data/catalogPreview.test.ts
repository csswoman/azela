import { describe, expect, it } from 'vitest';
import preview from './catalogPreview.generated.json';
import { CATALOG_RECIPES, CATALOG_ORIGINAL_TITLES } from './seedRecipes';

describe('dashboard catalog projection', () => {
  it('keeps current sample cards without shipping recipe preparation', () => {
    for (const tag of ['Desayuno', 'Almuerzo', 'Cena', 'Snack']) {
      const original = CATALOG_RECIPES.find((recipe) => recipe.imageUrl && recipe.tags.includes(tag));
      expect(preview.samples.find((recipe) => recipe.tags.includes(tag))).toEqual({
        id: original.id, title: original.title, titleEn: original.titleEn, imageUrl: original.imageUrl, tags: original.tags,
      });
    }
    expect(JSON.stringify(preview)).not.toMatch(/"ingredients"|"steps"|"instructions"/);
  });

  it('preserves photo matching for translated and legacy saved meal titles', () => {
    for (const recipe of [...CATALOG_RECIPES, ...CATALOG_ORIGINAL_TITLES]) {
      if (recipe.imageUrl) expect(preview.photos).toContainEqual({ title: recipe.title, imageUrl: recipe.imageUrl });
    }
    for (const recipe of CATALOG_RECIPES) {
      if (recipe.imageUrl && recipe.titleEn) expect(preview.photos).toContainEqual({ title: recipe.titleEn, imageUrl: recipe.imageUrl });
    }
  });
});
