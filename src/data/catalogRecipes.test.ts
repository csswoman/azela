import { describe, it, expect } from 'vitest';
import { CATALOG_RECIPES } from './seedRecipes';
import catalogData from './catalogRecipes.json';

describe('catalog recipes', () => {
  it('has no detox wording in titles, tags or descriptions', () => {
    const text = CATALOG_RECIPES.flatMap((r) => [r.title, r.description, ...r.tags]).join(' ').toLowerCase();
    expect(text).not.toMatch(/detox|desintox/);
  });
  it('keeps the ids that favorites were saved with', () => {
    const ids = CATALOG_RECIPES.map((r) => r.id);
    expect(ids.some((i) => /^catalog-zumo-detox-de-pepino-y-limon-\d+$/.test(i))).toBe(true);
    expect(new Set(ids).size).toBe(ids.length);
  });
  it('tags juices so the planner does not treat them as meals', () => {
    const juice = CATALOG_RECIPES.find((r) => r.title === 'Zumo Tropical');
    expect(juice?.tags).toContain('Jugos');
  });

  it('validates the optional editorial fields', () => {
    const slug = /^[a-z0-9]+(-[a-z0-9]+)*$/;
    for (const r of catalogData as any[]) {
      if (r.id !== undefined) expect(r.id, r.title).toMatch(/^catalog-[a-z0-9-]+$/);
      for (const k of ['country', 'region']) if (r[k] !== undefined) expect(r[k], r.title).toMatch(slug);
      // A partial English translation must never reach the UI.
      expect(r.ingredientsEn === undefined, r.title).toBe(r.instructionsEn === undefined);
      if (r.ingredientsEn) {
        expect(r.ingredientsEn.length, r.title).toBe(r.ingredients.length);
        expect(r.instructionsEn.length, r.title).toBe(r.instructions.length);
      }
    }
  });

  it('ensures all catalog recipes have english translations for ingredients and instructions', () => {
    for (const r of catalogData as any[]) {
      expect(r.ingredientsEn, `${r.title} missing ingredientsEn`).toBeDefined();
      expect(r.instructionsEn, `${r.title} missing instructionsEn`).toBeDefined();
      expect(r.ingredientsEn.length, `${r.title} ingredients length mismatch`).toBe(r.ingredients.length);
      expect(r.instructionsEn.length, `${r.title} instructions length mismatch`).toBe(r.instructions.length);
    }
  });
});
