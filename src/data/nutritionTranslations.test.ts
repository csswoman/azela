import { describe, it, expect } from 'vitest';
import { CATALOG_RECIPES } from './seedRecipes';
import { FOOD_DATABASE, getFoodName, getFoodHighlight, getFoodServingUnit } from './nutritionFoods';
import { recipeTitle, recipeDescription } from '@/lib/recipes/normalize';

describe('nutrition and recipe bilingual translations', () => {
  it('provides Spanish and English names for every food in FOOD_DATABASE', () => {
    for (const food of FOOD_DATABASE) {
      expect(food.name).toBeTruthy();
      expect(food.nameEn).toBeTruthy();
      expect(getFoodName(food, 'es')).toBe(food.name);
      expect(getFoodName(food, 'en')).toBe(food.nameEn);

      if (food.highlight) {
        expect(food.highlightEn).toBeTruthy();
        expect(getFoodHighlight(food, 'es')).toBe(food.highlight);
        expect(getFoodHighlight(food, 'en')).toBe(food.highlightEn);
      }
      if (food.servingUnitName) {
        expect(food.servingUnitNameEn).toBeTruthy();
        expect(getFoodServingUnit(food, 'es')).toBe(food.servingUnitName);
        expect(getFoodServingUnit(food, 'en')).toBe(food.servingUnitNameEn);
      }
    }
  });

  it('provides Spanish and English titles and descriptions for catalog recipes', () => {
    for (const r of CATALOG_RECIPES) {
      expect(r.title).toBeTruthy();
      expect(r.titleEn).toBeTruthy();
      expect(recipeTitle(r, 'es')).toBe(r.title);
      expect(recipeTitle(r, 'en')).toBe(r.titleEn);

      if (r.description) {
        expect(r.descriptionEn).toBeTruthy();
        expect(recipeDescription(r, 'es')).toBe(r.description);
        expect(recipeDescription(r, 'en')).toBe(r.descriptionEn);
      }
    }
  });
});
