import { describe, it, expect } from 'vitest';
import { parseOpenFoodFactsProduct, productToMealAnalysis } from './barcodeFood';

describe('barcodeFood', () => {
  it('parses valid open food facts response', () => {
    const raw = {
      status: 1,
      code: '3017620422003',
      product: {
        product_name: 'Nutella',
        brands: 'Ferrero',
        serving_size: '15g',
        nutriments: {
          'energy-kcal_100g': 539,
          carbohydrates_100g: 57.5,
          sugars_100g: 56.3,
          fiber_100g: 0,
          proteins_100g: 6.3,
          fat_100g: 30.9,
        },
      },
    };

    const parsed = parseOpenFoodFactsProduct(raw);
    expect(parsed).not.toBeNull();
    expect(parsed?.name).toBe('Nutella');
    expect(parsed?.brand).toBe('Ferrero');
    expect(parsed?.nutriments.sugars100g).toBe(56.3);
    expect(parsed?.nutriments.fiber100g).toBe(0);

    const meal = productToMealAnalysis(parsed!, 'es', { pmos: true, hideNumbers: false });
    expect(meal.foods[0].name).toBe("Nutella (Ferrero)");
    expect(meal.glycemicScore).toBeLessThanOrEqual(5);
    expect(meal.calories?.max).toBe(81);
    expect(meal.macros?.carbs.max).toBe(9);
  });

  it('does not assume values without a standardized label basis', () => {
    const product = parseOpenFoodFactsProduct({
      status: 1,
      product: { product_name: 'Example', serving_size: '1 cookie', nutriments: { carbohydrates: 30, fiber: 2, proteins: 5, fat: 1 } },
    })!;
    const meal = productToMealAnalysis(product, 'en');
    expect(meal.macros).toBeNull();
    expect(meal.glycemicScore).toBeNull();
    expect(meal.foods[0].portion).toContain('100 g or 100 ml');
  });

  it('respects hideNumbers mode', () => {
    const raw = {
      status: 1,
      code: '123456',
      product: {
        product_name: 'Avena Integral',
        nutriments: {
          'energy-kcal_100g': 370,
          carbohydrates_100g: 60,
          fiber_100g: 10,
          proteins_100g: 13,
        },
      },
    };
    const parsed = parseOpenFoodFactsProduct(raw)!;
    const meal = productToMealAnalysis(parsed, 'es', { pmos: true, hideNumbers: true });
    expect(meal.calories).toBeNull();
    expect(meal.glycemicScore).toBeNull();
    expect(meal.macros).toBeNull();
    expect(meal.protein).toBeNull();
    expect(meal.foods[0].kcal).toBeUndefined();
  });
});
