import { describe, expect, it } from 'vitest';
import {
  buildImportInventoryPayload,
  buildReceiptFingerprint,
  clampCropBox,
  findDuplicateReceiptMovement,
  parseKitchenImportResponse,
  reconcileImportCandidates,
} from './kitchenImport';
import type { InventoryMovementRecord } from './shopping';

describe('kitchenImport', () => {
  it('parses fenced JSON receipts and preserves unknown quantities as null without inventing values', () => {
    const raw = `\`\`\`json
    {
      "items": [
        { "name": "Tomates", "quantity": 4, "unit": "unidades" },
        { "name": "Lechuga", "quantity": null, "unit": null, "uncertain": true, "note": "parcialmente tapada" },
        { "name": "Champú", "quantity": 1, "unit": "u" }
      ]
    }
    \`\`\``;
    const res = parseKitchenImportResponse(raw, 'receipt');
    expect(res.incomplete).toBe(false);
    expect(res.candidates).toHaveLength(3);
    expect(res.candidates[0]).toMatchObject({
      name: 'Tomates',
      quantity: 4,
      unit: 'u',
      uncertain: false,
      isNonFood: false,
    });
    expect(res.candidates[1]).toMatchObject({
      name: 'Lechuga',
      quantity: null,
      unit: null,
      uncertain: true,
    });
    expect(res.candidates[2]).toMatchObject({
      name: 'Champú',
      isNonFood: true,
    });
  });

  it('handles incomplete or invalid JSON safely without throwing', () => {
    expect(parseKitchenImportResponse('', 'receipt').incomplete).toBe(true);
    expect(parseKitchenImportResponse('not json {', 'kitchen').incomplete).toBe(true);
    expect(parseKitchenImportResponse('{"foo": 1}', 'kitchen').incomplete).toBe(true);
  });

  it('reconciles receipt candidates with pantry, checked shopping list, and leaves uncertain/hygiene unchecked', () => {
    const { candidates } = parseKitchenImportResponse(
      JSON.stringify({
        items: [
          { name: 'Tomates', quantity: 2, unit: 'u' },
          { name: 'Huevos', quantity: null, uncertain: true },
          { name: 'Jabón', quantity: 1, unit: 'u' },
        ],
      }),
      'receipt',
    );
    const rows = reconcileImportCandidates(candidates, {
      mode: 'receipt',
      pantryItems: [{ id: 'p1', name: 'Tomate', numericQty: 3, unit: 'u', location: 'fridge' }],
      checkedShoppingKeys: new Set(['tomate']),
    });
    expect(rows[0].selected).toBe(true);
    expect(rows[0].matchedPantry?.name).toBe('Tomate');
    expect(rows[0].matchedCheckedShopping).toBe(true);
    expect(rows[0].action).toBe('add_purchase');

    expect(rows[1].selected).toBe(false);
    expect(rows[1].needsQtyReview).toBe(true);

    expect(rows[2].selected).toBe(false);
    expect(rows[2].action).toBe('private_restock');
  });

  it('kitchen photo mode never deletes or zeroes items absent from the photo', () => {
    const { candidates } = parseKitchenImportResponse(
      JSON.stringify({ items: [{ name: 'Tomates', quantity: 4, unit: 'u' }] }),
      'kitchen',
    );
    const rows = reconcileImportCandidates(candidates, {
      mode: 'kitchen',
      pantryItems: [
        { id: 'p1', name: 'Tomate', numericQty: 2, unit: 'u', location: 'fridge' },
        { id: 'p2', name: 'Arroz', numericQty: 500, unit: 'g', location: 'pantry' },
      ],
      checkedShoppingKeys: new Set(),
    });
    const payload = buildImportInventoryPayload(rows, 'kitchen');
    expect(payload.entries).toHaveLength(1);
    expect(payload.entries[0]).toMatchObject({ name: 'Tomate', deltaQty: 2, unit: 'u' });
    expect(payload.entries.find((e) => e.name === 'Arroz')).toBeUndefined();
  });

  it('separates selected hygiene items into privateRestockItems on receipt confirmation', () => {
    const { candidates } = parseKitchenImportResponse(
      JSON.stringify({
        items: [
          { name: 'Arroz', quantity: 1, unit: 'kg' },
          { name: 'Pasta dental', quantity: 1, unit: 'u' },
        ],
      }),
      'receipt',
    );
    const rows = reconcileImportCandidates(candidates, {
      mode: 'receipt',
      pantryItems: [],
      checkedShoppingKeys: new Set(),
    }).map((r) => (r.isNonFood ? { ...r, selected: true } : r));

    const payload = buildImportInventoryPayload(rows, 'receipt');
    expect(payload.entries).toHaveLength(1);
    expect(payload.entries[0]).toMatchObject({ name: 'Arroz', deltaQty: 1, unit: 'kg' });
    expect(payload.privateRestockItems).toEqual([{ label: 'Pasta dental', quantity: 1, unit: 'u' }]);
  });

  it('detects duplicate receipts by deterministic fingerprint regardless of item order', () => {
    const fp1 = buildReceiptFingerprint([
      { name: 'Tomates', quantity: 4, unit: 'u' },
      { name: 'Leche', quantity: 1, unit: 'l' },
    ]);
    const fp2 = buildReceiptFingerprint([
      { name: 'Leche', quantity: 1, unit: 'l' },
      { name: 'Tomate', quantity: 4, unit: 'u' },
    ]);
    expect(fp1).toBe(fp2);

    const movements: InventoryMovementRecord[] = [
      {
        id: 'm1',
        operationId: `purchase-${fp1}-abc`,
        kind: 'purchase_confirm',
        weekStart: '2026-12-21',
        title: `Recibo (${fp1})`,
        entries: [],
        createdAt: '2026-12-21T10:00:00.000Z',
      },
    ];
    expect(findDuplicateReceiptMovement(fp2, movements)?.id).toBe('m1');
  });

  it('clamps crop box values safely', () => {
    expect(clampCropBox({ top: 60, bottom: 60, left: -5, right: 20 })).toEqual({
      top: 40,
      bottom: 45,
      left: 0,
      right: 20,
    });
  });
});
