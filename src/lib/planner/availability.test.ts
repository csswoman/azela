import { describe, expect, it } from 'vitest';
import { canonicalIngredientKey, evaluateRecipeAvailability } from './availability';
import { buildGroceryListScaled } from './grocery';

describe('canonicalIngredientKey & false-positive prevention', () => {
  it('matches singular/plural and verified regional equivalences', () => {
    expect(canonicalIngredientKey('tomate')).toBe(canonicalIngredientKey('tomates'));
    expect(canonicalIngredientKey('palta')).toBe(canonicalIngredientKey('aguacate'));
    expect(canonicalIngredientKey('1 palta madura')).toBe(canonicalIngredientKey('2 aguacates'));
  });

  it('rejects partial substring false positives', () => {
    expect(canonicalIngredientKey('leche')).not.toBe(canonicalIngredientKey('leche de coco'));
    expect(canonicalIngredientKey('sal')).not.toBe(canonicalIngredientKey('salmón'));
    expect(canonicalIngredientKey('pollo')).not.toBe(canonicalIngredientKey('caldo de pollo'));
  });
});

describe('evaluateRecipeAvailability', () => {
  const today = '2026-12-21';

  it('classifies 300g available vs 500g needed as insufficient with 200g deficit', () => {
    const res = evaluateRecipeAvailability(
      ['500 g de pollo'],
      [{ name: 'pollo', numericQty: 300, unit: 'g', stockStatus: 'in_stock' }],
      { today },
    );
    expect(res.insufficient).toHaveLength(1);
    expect(res.insufficient[0]).toMatchObject({
      key: 'pollo',
      status: 'insufficient',
      neededQty: 500,
      haveQty: 300,
      deficitQty: 200,
      unit: 'g',
    });
    expect(res.canCookNow).toBe(false);
    expect(res.missingOne).toBe(true);
  });

  it('normalizes kg -> g and l -> ml when comparing', () => {
    const res = evaluateRecipeAvailability(
      ['500 g de arroz', '250 ml de leche'],
      [
        { name: 'arroz', numericQty: 1, unit: 'kg', stockStatus: 'in_stock' },
        { name: 'leche', numericQty: 0.5, unit: 'l', stockStatus: 'in_stock' },
      ],
      { today },
    );
    expect(res.canCookNow).toBe(true);
    expect(res.available).toHaveLength(2);
  });

  it('keeps unknown quantities as to_confirm instead of claiming canCookNow', () => {
    const res = evaluateRecipeAvailability(
      ['200 g de tomate', '1 aguacate'],
      [
        { name: 'tomates', numericQty: null, unit: null, quantity: 'un poco', stockStatus: 'in_stock' },
        { name: 'palta', numericQty: 2, unit: 'u', stockStatus: 'in_stock' },
      ],
      { today },
    );
    expect(res.canCookNow).toBe(false);
    expect(res.hasAllNeedsReview).toBe(true);
    expect(res.toConfirm).toHaveLength(1);
    expect(res.toConfirm[0].key).toBe('tomate');
  });

  it('excludes expired items from available and expiringMatches, keeps today..+3 in expiringMatches', () => {
    const res = evaluateRecipeAvailability(
      ['1 tomate', '1 lechuga'],
      [
        { name: 'tomate', expiresAt: '2026-12-20', numericQty: 2, unit: 'u', stockStatus: 'in_stock' },
        { name: 'lechuga', expiresAt: '2026-12-23', numericQty: 1, unit: 'u', stockStatus: 'in_stock' },
      ],
      { today },
    );
    expect(res.expiredMatches).toHaveLength(1);
    expect(res.expiredMatches[0].key).toBe('tomate');
    expect(res.expiringMatches).toHaveLength(1);
    expect(res.expiringMatches[0].key).toBe('lechuga');
    expect(res.canCookNow).toBe(false);
    expect(res.missingOne).toBe(true);
  });

  it('never marks a recipe with 1 of 6 matches or 0 evaluable ingredients as complete', () => {
    const oneOfSix = evaluateRecipeAvailability(
      ['tomate', 'lechuga', 'pepino', 'cebolla', 'aceituna', 'queso feta'],
      [{ name: 'tomates', stockStatus: 'in_stock' }],
      { today },
    );
    expect(oneOfSix.available).toHaveLength(1);
    expect(oneOfSix.missing).toHaveLength(5);
    expect(oneOfSix.canCookNow).toBe(false);
    expect(oneOfSix.missingOne).toBe(false);

    const onlyBasics = evaluateRecipeAvailability(['agua', 'sal al gusto', 'pimienta'], [], { today });
    expect(onlyBasics.hasEvaluableIngredients).toBe(false);
    expect(onlyBasics.canCookNow).toBe(false);
    expect(onlyBasics.assumedBasics.length).toBeGreaterThan(0);
  });

  it('agrees with buildGroceryListScaled for the same recipe, servings, and pantry', () => {
    const ingredients = ['250 g de pollo', '1 tomate', '1 taza de caldo de pollo', '200 ml de leche de coco'];
    const pantry = [
      { name: 'pollo', numericQty: 300, unit: 'g', stockStatus: 'in_stock' as const },
      { name: 'tomates', numericQty: 4, unit: 'u', stockStatus: 'in_stock' as const },
      { name: 'leche', numericQty: 1, unit: 'l', stockStatus: 'in_stock' as const },
    ];

    const av = evaluateRecipeAvailability(ingredients, pantry, {
      today,
      baseServings: 1,
      desiredServings: 2,
    });
    const grocery = buildGroceryListScaled([{ ingredients, servings: 2 }], pantry, today);

    const avPendingKeys = [...av.missing, ...av.insufficient].map((i) => i.key).sort();
    const groceryKeys = grocery.map((g) => g.key).sort();

    // 2 * 250g = 500g pollo needed - 300g on hand = 200g short; caldo de pollo & leche de coco are NOT covered by pollo/leche
    expect(avPendingKeys).toEqual(groceryKeys);
    expect(avPendingKeys).toEqual(['caldo de pollo', 'leche de coco', 'pollo']);
    expect(grocery.find((g) => g.key === 'pollo')?.quantities).toEqual({ g: 200 });
    expect(av.insufficient.find((i) => i.key === 'pollo')?.deficitQty).toBe(200);
  });
});
