import { describe, it, expect } from 'vitest';
import { applyBatch } from './recipeBatch';
const base = { title: 'A', category: 'almuerzo', ingredients: ['x', 'y'], instructions: ['s'] };
const fresh = { ...base, id: 'catalog-b', title: 'B' };
describe('applyBatch', () => {
  it('appends new recipes last and applies patches', () => {
    const { errors, merged } = applyBatch([base], ['catalog-a-0'], { recipes: [fresh], patches: [{ title: 'A', country: 'peru', ingredientsEn: ['x', 'y'], instructionsEn: ['s'] }] }, ['peru']);
    expect(errors).toEqual([]);
    expect(merged.map((r) => r.title)).toEqual(['A', 'B']);
    expect(merged[0].country).toBe('peru');
  });
  it('rejects duplicates, bad slugs, unknown countries and partial English', () => {
    const { errors } = applyBatch([base], ['catalog-a-0'], {
      recipes: [{ ...fresh, title: 'a', id: 'catalog-a-0', country: 'Perú', ingredientsEn: ['x'] }],
      patches: [{ title: 'A', country: 'narnia' }, { title: 'Nope' }],
    }, ['peru']);
    expect(errors.join('\n')).toMatch(/duplicado/);
    expect(errors.join('\n')).toMatch(/id repetido/);
    expect(errors.join('\n')).toMatch(/slug/);
    expect(errors.join('\n')).toMatch(/juntos/);
    expect(errors.join('\n')).toMatch(/narnia/);
    expect(errors.join('\n')).toMatch(/no existe/);
  });
});
