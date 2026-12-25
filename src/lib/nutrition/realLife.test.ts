import { describe, expect, it } from 'vitest';
import {
  computeWeeklyBudgetSummary,
  findIngredientSubstitutions,
  groupBatchCooking,
  isExpiringSoon,
  isLowEnergyRecipe,
  planShiftRemainingDays,
  scaleIngredientText,
  scorePantryMatch,
} from './realLife';
import type { LibraryRecipe } from '@/types/recipes';

const baseRecipe = (overrides: Partial<LibraryRecipe> = {}): LibraryRecipe => ({
  id: 'r1',
  ownerId: null,
  source: 'custom',
  language: 'es',
  title: 'Bowl rápido',
  description: '',
  imageUrl: null,
  readyInMinutes: 10,
  servings: 1,
  ingredients: ['2 huevos', '1 tomate', '50 g de queso'],
  steps: ['Mezclar'],
  tags: [],
  myTags: [],
  isFavorite: false,
  createdAt: '2026-12-01T00:00:00Z',
  ...overrides,
});

describe('realLife nutrition helpers', () => {
  it('detects expiring soon pantry items and excludes past dates', () => {
    expect(isExpiringSoon('2026-12-20', '2026-12-21', 3)).toBe(false);
    expect(isExpiringSoon('2026-12-21', '2026-12-21', 3)).toBe(true);
    expect(isExpiringSoon('2026-12-22', '2026-12-21', 3)).toBe(true);
    expect(isExpiringSoon('2026-12-24', '2026-12-21', 3)).toBe(true);
    expect(isExpiringSoon('2026-12-26', '2026-12-21', 3)).toBe(false);
    expect(isExpiringSoon(null, '2026-12-21', 3)).toBe(false);
  });

  it('scores pantry matches and prioritizes expiring items', () => {
    const res = scorePantryMatch(
      ['2 huevos', '1 tomate', '1 aguacate'],
      [
        { name: 'huevos', expiresAt: '2026-12-22' },
        { name: 'tomate', expiresAt: null },
      ],
      '2026-12-21',
    );
    expect(res.matched).toHaveLength(2);
    expect(res.missing).toHaveLength(1);
    expect(res.expiringMatches).toHaveLength(1);
    expect(res.score).toBeGreaterThan(res.ratio);
  });

  it('identifies low-energy meals while respecting avoid/allergies', () => {
    expect(isLowEnergyRecipe(baseRecipe(), { avoid: [], allergies: [] })).toBe(true);
    expect(isLowEnergyRecipe(baseRecipe({ readyInMinutes: 30 }), {})).toBe(false);
    expect(isLowEnergyRecipe(baseRecipe({ ingredients: ['2 huevos', 'mani'] }), { allergies: ['mani'] })).toBe(false);
  });

  it('filters ingredient substitutions against preferences and allergies', () => {
    const allSwaps = findIngredientSubstitutions('1 taza de arroz blanco', {});
    expect(allSwaps.some((s) => s.labelEs.includes('Quinoa'))).toBe(true);

    const filtered = findIngredientSubstitutions('1 taza de arroz blanco', { avoid: ['quinoa'] });
    expect(filtered.some((s) => s.labelEs.includes('Quinoa'))).toBe(false);

    const milkSwaps = findIngredientSubstitutions('1 taza de leche', { allergies: ['almendra', 'soya'] });
    expect(milkSwaps.every((s) => !s.labelEs.toLowerCase().includes('soya'))).toBe(true);
  });

  it('scales ingredient text for multiple servings', () => {
    expect(scaleIngredientText('2 huevos', 2)).toBe('4 huevos');
    expect(scaleIngredientText('1/2 taza de avena', 2)).toBe('1 taza de avena');
    expect(scaleIngredientText('½ taza de leche', 3)).toBe('1.5 taza de leche');
    expect(scaleIngredientText('sal al gusto', 2)).toBe('sal al gusto');
  });

  it('computes weekly budget summary', () => {
    const summary = computeWeeklyBudgetSummary(
      [
        { key: 'huevo', label: 'Huevo', count: 2 },
        { key: 'tomate', label: 'Tomate', count: 1 },
        { key: 'pollo', label: 'Pollo', count: 1 },
      ],
      { huevo: 4.5, pollo: 8.5 },
      12,
    );
    expect(summary.total).toBe(13);
    expect(summary.pricedCount).toBe(2);
    expect(summary.missingPriceCount).toBe(1);
    expect(summary.remaining).toBe(-1);
    expect(summary.overBudget).toBe(true);
  });

  it('never shifts a meal onto one that stays', () => {
    const { moves, dropped } = planShiftRemainingDays(
      [
        { id: 'sat', date: '2026-12-26', slot: 'lunch', done: false },
        { id: 'sun', date: '2026-12-27', slot: 'lunch', done: false },
      ],
      '2026-12-22', 1, '2026-12-21', '2026-12-27',
    );
    expect(moves).toEqual([]);
    expect(dropped.map((m) => m.id)).toEqual(['sun', 'sat']);
  });

  it('plans shifting remaining pending meals within week bounds', () => {
    const { moves, dropped } = planShiftRemainingDays(
      [
        { id: '1', date: '2026-12-21', slot: 'lunch', done: true },
        { id: '2', date: '2026-12-22', slot: 'lunch', done: false },
        { id: '3', date: '2026-12-27', slot: 'dinner', done: false },
      ],
      '2026-12-22',
      1,
      '2026-12-21',
      '2026-12-27',
    );
    expect(moves).toHaveLength(1);
    expect(moves[0].toDate).toBe('2026-12-23');
    expect(dropped).toHaveLength(1);
    expect(dropped[0].id).toBe('3');
  });

  it('groups batch cooking meals', () => {
    const groups = groupBatchCooking([
      { date: '2026-12-21', servings: 2, batchGroup: 'Pollo al horno' },
      { date: '2026-12-23', servings: 2, batchGroup: 'pollo al horno' },
      { date: '2026-12-22', servings: 1, batchGroup: null },
    ]);
    expect(groups).toHaveLength(1);
    expect(groups[0].totalServings).toBe(4);
    expect(groups[0].dates).toEqual(['2026-12-21', '2026-12-23']);
  });
});
