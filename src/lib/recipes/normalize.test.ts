import { describe, it, expect } from 'vitest';
import { titleKey, isSimilarTitle, recipeTitle, recipeDescription, recipeIngredients, recipeSteps } from './normalize';

describe('recipe title dedupe', () => {
  it('ignores case, accents, stop words and word order', () => {
    expect(titleKey('Arroz con Frijoles')).toBe(titleKey('frijoles con arroz'));
    expect(titleKey('Ensalada de Garbanzos')).toBe(titleKey('ensalada garbanzo'));
  });

  it('treats near-identical titles as duplicates', () => {
    expect(isSimilarTitle('Arroz con frijoles', 'Arroz con frijoles negros')).toBe(false);
    expect(isSimilarTitle('Bowl de quinoa, aguacate y huevo', 'Bowl de quinoa con aguacate y huevo')).toBe(true);
  });

  it('keeps different recipes apart', () => {
    expect(isSimilarTitle('Arroz con frijoles', 'Arroz con pollo')).toBe(false);
  });

  it('selects localized title and description according to language', () => {
    const r = {
      title: 'Tacos al Pastor',
      titleEn: 'Healthy Pastor Tacos',
      description: 'Deliciosos tacos',
      descriptionEn: 'Delicious tacos',
    };
    expect(recipeTitle(r, 'en')).toBe('Healthy Pastor Tacos');
    expect(recipeTitle(r, 'es')).toBe('Tacos al Pastor');
    expect(recipeDescription(r, 'en')).toBe('Delicious tacos');
    expect(recipeDescription(r, 'es')).toBe('Deliciosos tacos');
  });

  it('selects localized ingredients and steps when available in english', () => {
    const r = {
      ingredients: ['2 huevos', '1 pizca de sal'],
      ingredientsEn: ['2 eggs', '1 pinch of salt'],
      steps: ['Batir huevos', 'Cocinar'],
      stepsEn: ['Whisk eggs', 'Cook'],
    };
    expect(recipeIngredients(r, 'en')).toEqual(['2 eggs', '1 pinch of salt']);
    expect(recipeIngredients(r, 'es')).toEqual(['2 huevos', '1 pizca de sal']);
    expect(recipeSteps(r, 'en')).toEqual(['Whisk eggs', 'Cook']);
    expect(recipeSteps(r, 'es')).toEqual(['Batir huevos', 'Cocinar']);
  });

  it('falls back to spanish when english ingredients are missing', () => {
    const r = {
      ingredients: ['2 huevos'],
      steps: ['Batir'],
    };
    expect(recipeIngredients(r, 'en')).toEqual(['2 huevos']);
    expect(recipeSteps(r, 'en')).toEqual(['Batir']);
  });
});
