import { describe, it, expect } from 'vitest';
import { parseContextSelection } from './contextSelection';

describe('parseContextSelection', () => {
  it('treats a missing field and an empty array as no context', () => {
    expect(parseContextSelection(undefined)).toEqual({ ok: true, value: [] });
    expect(parseContextSelection([])).toEqual({ ok: true, value: [] });
  });
  it('accepts valid combinations and removes duplicates', () => {
    expect(parseContextSelection(['labs', 'cycle', 'labs'])).toEqual({ ok: true, value: ['cycle', 'labs'] });
  });
  it('rejects wrong types and unknown names', () => {
    for (const bad of [null, 'cycle', 5, {}, [1], ['cycle', null], ['users'], ['cycle_signs'], ['user_id']]) {
      expect(parseContextSelection(bad)).toEqual({ ok: false });
    }
  });
});
