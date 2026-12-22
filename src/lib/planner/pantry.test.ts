import { describe, expect, it } from 'vitest';
import {
  availablePantryNames,
  formatPantryQuantity,
  inferPantryCategory,
  isExpiredDate,
  isExpiringInWindow,
  isPantryItemAvailable,
  parseBulkPantryInput,
  parseQuantityText,
  splitPantryDuplicates,
} from './pantry';

describe('parseQuantityText', () => {
  it('converts unambiguous numeric values and units', () => {
    expect(parseQuantityText('4')).toEqual({ numericQty: 4, unit: 'u' });
    expect(parseQuantityText('4 unidades')).toEqual({ numericQty: 4, unit: 'u' });
    expect(parseQuantityText('500 g')).toEqual({ numericQty: 500, unit: 'g' });
    expect(parseQuantityText('1,5 kg')).toEqual({ numericQty: 1.5, unit: 'kg' });
    expect(parseQuantityText('250ml')).toEqual({ numericQty: 250, unit: 'ml' });
    expect(parseQuantityText('2 latas')).toEqual({ numericQty: 2, unit: 'lata' });
  });

  it('keeps vague or empty text as unknown (null, never 0)', () => {
    expect(parseQuantityText('')).toEqual({ numericQty: null, unit: null });
    expect(parseQuantityText(null)).toEqual({ numericQty: null, unit: null });
    expect(parseQuantityText('un poco')).toEqual({ numericQty: null, unit: null });
    expect(parseQuantityText('al gusto')).toEqual({ numericQty: null, unit: null });
    expect(parseQuantityText('medio frasco')).toEqual({ numericQty: null, unit: null });
  });
});

describe('formatPantryQuantity', () => {
  it('formats numeric quantities and preserves free-text fallback', () => {
    expect(formatPantryQuantity({ numericQty: 4, unit: 'u' }, true)).toBe('4 u');
    expect(formatPantryQuantity({ numericQty: 1, unit: 'u' }, true)).toBe('1 unidad');
    expect(formatPantryQuantity({ numericQty: 500, unit: 'g' }, true)).toBe('500 g');
    expect(formatPantryQuantity({ numericQty: null, quantity: 'media bolsa' }, true)).toBe('media bolsa');
    expect(formatPantryQuantity({ numericQty: null, quantity: null }, true)).toBeNull();
  });
});

describe('expiry and availability rules', () => {
  const today = '2026-12-21';

  it('separates strictly expired dates from the expiring-soon window', () => {
    expect(isExpiredDate('2026-12-20', today)).toBe(true);
    expect(isExpiredDate('2026-12-21', today)).toBe(false);
    expect(isExpiredDate('2026-12-24', today)).toBe(false);

    expect(isExpiringInWindow('2026-12-20', today)).toBe(false);
    expect(isExpiringInWindow('2026-12-21', today)).toBe(true);
    expect(isExpiringInWindow('2026-12-24', today)).toBe(true);
    expect(isExpiringInWindow('2026-12-25', today)).toBe(false);
  });

  it('excludes out-of-stock and expired items from cooking and AI lists', () => {
    const items = [
      { name: 'Tomates', stockStatus: 'in_stock' as const, expiresAt: '2026-12-23' },
      { name: 'Lechuga', stockStatus: 'out' as const, expiresAt: null },
      { name: 'Yogur', stockStatus: 'low' as const, expiresAt: '2026-12-19' },
      { name: 'Arroz', stockStatus: 'in_stock' as const, expiresAt: null },
    ];
    expect(isPantryItemAvailable(items[0], today)).toBe(true);
    expect(isPantryItemAvailable(items[1], today)).toBe(false);
    expect(isPantryItemAvailable(items[2], today)).toBe(false);
    expect(availablePantryNames(items, today)).toEqual(['Tomates', 'Arroz']);
  });
});

describe('bulk add and duplicate detection', () => {
  it('splits comma-separated input and deduplicates case/accent-insensitively', () => {
    expect(parseBulkPantryInput('Lechuga, tomates, lechuga, huevos\nArroz, arroz ')).toEqual([
      'Lechuga',
      'tomates',
      'huevos',
      'Arroz',
    ]);
  });

  it('separates fresh items from existing duplicates', () => {
    const result = splitPantryDuplicates(
      ['Lechuga', 'Tomates', 'Palta'],
      [{ name: 'lechuga' }, { name: 'Huevos' }],
    );
    expect(result).toEqual({ fresh: ['Tomates', 'Palta'], duplicates: ['Lechuga'] });
  });

  it('infers categories for known and custom items', () => {
    expect(inferPantryCategory('Tomate')).toBe('produce');
    expect(inferPantryCategory('Pechuga de pollo')).toBe('protein');
    expect(inferPantryCategory('Mi mezcla especial X')).toBe('other');
  });
});
