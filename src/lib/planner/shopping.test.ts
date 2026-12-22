import { describe, expect, it } from 'vitest';
import {
  applyMovementEntriesLocally,
  estimateAppliedEntries,
  buildShareableShoppingText,
  buildUndoEntries,
  consolidateShoppingList,
  detectQuantityConflicts,
  prepareCookUsage,
  type InventoryMovementEntry,
  type ManualShoppingItem,
} from './shopping';

const TODAY = '2026-12-21';

describe('inventory unit conversion', () => {
  it('estimates a capped offline deduction for undo before synchronization', () => {
    const pantry = [{ name: 'tomate', numericQty: 1, unit: 'u' }];
    const requested = [{ name: 'tomate', itemKey: 'tomate', deltaQty: -2, unit: 'u', location: null }];
    const applied = estimateAppliedEntries(pantry, requested);
    expect(applied[0].deltaQty).toBe(-1);
    const after = applyMovementEntriesLocally(pantry, requested);
    expect(applyMovementEntriesLocally(after, buildUndoEntries(applied))[0].numericQty).toBe(1);
  });
  it('adds grams to kilograms without changing the stored unit', () => {
    const result = applyMovementEntriesLocally([{ name: 'arroz', numericQty: 1, unit: 'kg' }], [
      { name: 'arroz', itemKey: 'arroz', deltaQty: 500, unit: 'g', location: null },
    ]);
    expect(result[0]).toMatchObject({ numericQty: 1.5, unit: 'kg' });
  });
  it('does not combine incompatible units', () => {
    const result = applyMovementEntriesLocally([{ name: 'arroz', numericQty: 1, unit: 'kg' }], [
      { name: 'arroz', itemKey: 'arroz', deltaQty: 2, unit: 'l', location: null },
    ]);
    expect(result[0]).toMatchObject({ numericQty: 1, unit: 'kg' });
  });
  it('undoes the quantity recorded in the applied receipt', () => {
    const applied: InventoryMovementEntry[] = [{ name: 'tomate', itemKey: 'tomate', deltaQty: -1, unit: 'u', location: null, previousQty: 1, newQty: 0 }];
    const result = applyMovementEntriesLocally([{ name: 'tomate', numericQty: 0, unit: 'u' }], buildUndoEntries(applied));
    expect(result[0].numericQty).toBe(1);
  });
});

describe('consolidateShoppingList (Bloque 04)', () => {
  it('consolidates two recipes needing 3 tomatoes each, 4 in pantry, minimum 3 -> buy 2', () => {
    const list = consolidateShoppingList({
      meals: [
        { title: 'Ensalada', ingredients: ['3 tomates'], servings: 1 },
        { title: 'Salsa', ingredients: ['3 tomates'], servings: 1 },
      ],
      pantry: [
        { name: 'Tomate', numericQty: 4, unit: 'u', minQty: 3, stockStatus: 'in_stock' },
      ],
      manualItems: [],
      today: TODAY,
    });

    expect(list).toHaveLength(1);
    expect(list[0].key).toBe('tomate');
    expect(list[0].quantities?.unit).toBe(2);
    expect(list[0].sources).toContain('plan');
  });

  it('uses max(menuDeficit, restockToMin) instead of summing both', () => {
    const list = consolidateShoppingList({
      meals: [{ title: 'Tostada', ingredients: ['2 huevos'], servings: 1 }],
      pantry: [{ name: 'Huevo', numericQty: 1, unit: 'u', minQty: 6, stockStatus: 'low' }],
      manualItems: [],
      today: TODAY,
    });

    // Menu deficit = 1, restock to min = 5 -> max(1, 5) = 5
    expect(list).toHaveLength(1);
    expect(list[0].quantities?.unit).toBe(5);
    expect(list[0].sources).toContain('plan');
    expect(list[0].sources).toContain('minimum');
  });

  it('does not double-add missing items from a recipe already planned this week', () => {
    const manualItems: ManualShoppingItem[] = [
      {
        id: 'r1',
        weekStart: '2026-12-21',
        itemKey: 'tomate',
        label: 'Tomate',
        source: 'recipe',
        quantity: 3,
        unit: 'u',
        department: 'produce',
        checked: false,
        isPrivate: false,
        extraPurchase: false,
        recipeRef: 'Ensalada fresca',
      },
    ];
    const list = consolidateShoppingList({
      meals: [{ title: 'Ensalada fresca', ingredients: ['3 tomates'], servings: 1 }],
      pantry: [],
      manualItems,
      today: TODAY,
    });

    expect(list).toHaveLength(1);
    expect(list[0].quantities?.unit).toBe(3);
  });

  it('supports manual items without any meal plan and sums explicit extra purchases', () => {
    const manualItems: ManualShoppingItem[] = [
      {
        id: 'm1',
        weekStart: '2026-12-21',
        itemKey: 'tomate',
        label: 'Tomate',
        source: 'manual',
        quantity: 2,
        unit: 'u',
        department: 'produce',
        checked: false,
        isPrivate: false,
        extraPurchase: true,
      },
    ];
    const list = consolidateShoppingList({
      meals: [{ title: 'Cena', ingredients: ['3 tomates'], servings: 1 }],
      pantry: [{ name: 'Tomate', numericQty: 1, unit: 'u', stockStatus: 'in_stock' }],
      manualItems,
      today: TODAY,
    });

    // Plan deficit = 2 + explicit extra manual = 2 -> 4
    expect(list[0].quantities?.unit).toBe(4);
    expect(list[0].sources).toContain('manual');

    // Without plan: still shows manual line
    const manualOnly = consolidateShoppingList({
      meals: [],
      pantry: [],
      manualItems,
      today: TODAY,
    });
    expect(manualOnly).toHaveLength(1);
    expect(manualOnly[0].label).toBe('Tomate');
    expect(manualOnly[0].quantities?.unit).toBe(2);
  });

  it('flags incompatible units for review instead of silently skipping', () => {
    const list = consolidateShoppingList({
      meals: [{ title: 'Crema', ingredients: ['500 g de tomate'], servings: 1 }],
      pantry: [{ name: 'Tomate', numericQty: 2, unit: 'u', stockStatus: 'in_stock' }],
      manualItems: [],
      today: TODAY,
    });

    expect(list).toHaveLength(1);
    expect(list[0].needsReview).toBe(true);
    expect(list[0].reviewReason).toBe('incompatible_unit');
  });
});

describe('restock, cook, undo & conflict resolution (Bloque 04)', () => {
  it('completes the full closing flow: 4 -> buy 2 -> 6 -> cook 3 -> 3 -> undo cook -> 6', () => {
    const initial = [{ id: '1', name: 'Tomate', numericQty: 4, unit: 'u', location: 'fridge' as const, stockStatus: 'in_stock' as const }];

    const purchase: InventoryMovementEntry[] = [
      { name: 'Tomate', itemKey: 'tomate', deltaQty: 2, unit: 'u', location: 'fridge' },
    ];
    const afterBuy = applyMovementEntriesLocally(initial, purchase);
    expect(afterBuy[0].numericQty).toBe(6);

    const cookRows = prepareCookUsage(['3 tomates'], afterBuy, 1, TODAY);
    expect(cookRows[0].deductQty).toBe(3);

    const cookEntries: InventoryMovementEntry[] = [
      { name: 'Tomate', itemKey: 'tomate', deltaQty: -3, unit: 'u', location: 'fridge' },
    ];
    const afterCook = applyMovementEntriesLocally(afterBuy, cookEntries);
    expect(afterCook[0].numericQty).toBe(3);

    const afterUndo = applyMovementEntriesLocally(afterCook, buildUndoEntries(cookEntries));
    expect(afterUndo[0].numericQty).toBe(6);
  });

  it('never auto-deducts unknown pantry quantities or goes negative', () => {
    const unknownPantry = [{ id: '1', name: 'Espinaca', numericQty: null, unit: null, stockStatus: 'in_stock' as const }];
    const rows = prepareCookUsage(['200 g de espinaca'], unknownPantry, 1, TODAY);
    expect(rows[0].manualConfirm).toBe(true);
    expect(rows[0].deductQty).toBe(0);

    const small = [{ id: '2', name: 'Huevo', numericQty: 1, unit: 'u', stockStatus: 'low' as const }];
    const afterBigDeduct = applyMovementEntriesLocally(small, [
      { name: 'Huevo', itemKey: 'huevo', deltaQty: -5, unit: 'u', location: null },
    ]);
    expect(afterBigDeduct[0].numericQty).toBe(0);
    expect(afterBigDeduct[0].stockStatus).toBe('out');
  });

  it('excludes private items from share preview', () => {
    const items = consolidateShoppingList({
      meals: [],
      pantry: [],
      manualItems: [
        {
          id: '1',
          weekStart: TODAY,
          itemKey: 'manzana',
          label: 'Manzana',
          source: 'manual',
          quantity: 4,
          unit: 'u',
          department: 'produce',
          checked: false,
          isPrivate: false,
          extraPurchase: true,
        },
        {
          id: '2',
          weekStart: TODAY,
          itemKey: 'toallas',
          label: 'Toallas sanitarias',
          source: 'manual',
          quantity: 1,
          unit: 'u',
          department: 'other',
          checked: false,
          isPrivate: true,
          extraPurchase: true,
        },
      ],
      today: TODAY,
    });

    const text = buildShareableShoppingText(
      items,
      new Set(['manzana', 'toallas']),
      { produce: 'Verduras y frutas', other: 'Otros' },
      true,
    );
    expect(text).toContain('Manzana');
    expect(text).not.toContain('Toallas sanitarias');
  });

  it('detects quantity conflicts between local and remote devices', () => {
    const conflicts = detectQuantityConflicts(
      [{ name: 'Tomate', numericQty: 5, unit: 'u' }],
      [{ name: 'Tomate', numericQty: 3, unit: 'u' }],
    );
    expect(conflicts).toHaveLength(1);
    expect(conflicts[0].localQty).toBe(5);
    expect(conflicts[0].remoteQty).toBe(3);
  });
});
