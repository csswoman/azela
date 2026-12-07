import { describe, it, expect } from 'vitest';
import { decideOnLoad, mergeFoodPreferences, parseEnvelope, type Envelope } from './foodMerge';
import type { FoodPreferences } from '@/lib/nutrition/foodPreferences';
import { parseFoodPreferences } from '@/lib/nutrition/foodPreferences';

const P = (likes: string[] = [], avoid: string[] = [], sun: FoodPreferences['sun'] = null, activity: FoodPreferences['activity'] = null): FoodPreferences => ({ likes, avoid, sun, activity });

describe('mergeFoodPreferences', () => {
  it('combines different foods added on each side', () => {
    const r = mergeFoodPreferences(P(['pollo']), P(['pollo', 'res']), P(['pollo', 'arroz']));
    expect(r.ok && r.value.likes.sort()).toEqual(['arroz', 'pollo', 'res']);
  });
  it('keeps a removal made on one side', () => {
    const r = mergeFoodPreferences(P(['pollo', 'res']), P(['res']), P(['pollo', 'res']));
    expect(r.ok && r.value.likes).toEqual(['res']);
  });
  it('conflicts when one food ends in different states', () => {
    const r = mergeFoodPreferences(P(['pollo']), P(['res']), P([], ['pollo']));
    expect(r).toEqual({ ok: false, conflicts: [{ field: 'food:pollo', local: 'none', remote: 'avoid' }] });
  });
  it('takes the only side that changed a simple value, and conflicts when both differ', () => {
    const one = mergeFoodPreferences(P(), P([], [], 'daily'), P());
    expect(one.ok && one.value.sun).toBe('daily');
    const both = mergeFoodPreferences(P(), P([], [], 'daily'), P([], [], 'rarely'));
    expect(both.ok).toBe(false);
  });
  it('accepts both sides making the same change', () => {
    expect(mergeFoodPreferences(P(), P([], [], 'daily'), P([], [], 'daily')).ok).toBe(true);
  });
  it('merges with no base as if the base were empty', () => {
    const r = mergeFoodPreferences(null, P(['res']), P(['pollo']));
    expect(r.ok && r.value.likes.sort()).toEqual(['pollo', 'res']);
  });
  it('merges allergies independently and strips them from likes', () => {
    const r = mergeFoodPreferences(
      { ...P(['huevo']), allergies: [] },
      { ...P(['huevo']), allergies: ['lacteos'] },
      { ...P(['huevo']), allergies: ['huevo'] },
    );
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.value.allergies?.slice().sort()).toEqual(['huevo', 'lacteos']);
      expect(r.value.likes).toEqual([]);
    }
  });
});

describe('decideOnLoad', () => {
  const env = (o: Partial<Envelope<FoodPreferences>>): Envelope<FoodPreferences> => ({ owner: 'a', value: P(['pollo', 'res']), base: P(['pollo']), baseAt: 't1', dirty: true, editedAt: 't2', ...o });
  it('accepts the remote copy when nothing is dirty', () => {
    expect(decideOnLoad(env({ dirty: false }), { value: P(), updatedAt: 't9' })).toEqual({ action: 'accept-remote' });
  });
  it('pushes the local copy when nobody else changed the remote', () => {
    expect(decideOnLoad(env({}), { value: P(['pollo']), updatedAt: 't1' })).toEqual({ action: 'push-local' });
  });
  it('pushes the local copy when the account has no remote row', () => {
    expect(decideOnLoad(env({}), null)).toEqual({ action: 'push-local' });
  });
  it('merges when the remote changed without clashing', () => {
    const d = decideOnLoad(env({}), { value: P(['pollo', 'arroz']), updatedAt: 't5' });
    expect(d.action).toBe('push-merged');
  });
  it('reports a conflict instead of choosing', () => {
    const d = decideOnLoad(env({ value: P(['res']) }), { value: P([], ['pollo']), updatedAt: 't5' });
    expect(d.action).toBe('conflict');
  });
});

describe('parseEnvelope', () => {
  it('turns a plain legacy value into a clean envelope', () => {
    const e = parseEnvelope({ likes: ['pollo'] }, 'a', parseFoodPreferences);
    expect(e).toMatchObject({ owner: 'a', dirty: false, base: null });
    expect(e?.value.likes).toEqual(['pollo']);
  });
  it("never returns another account's envelope", () => {
    const raw = { owner: 'a', value: P(['pollo']), base: null, baseAt: null, dirty: true, editedAt: 't' };
    expect(parseEnvelope(raw, 'b', parseFoodPreferences)).toBeNull();
    expect(parseEnvelope(raw, 'a', parseFoodPreferences)?.dirty).toBe(true);
  });
});
