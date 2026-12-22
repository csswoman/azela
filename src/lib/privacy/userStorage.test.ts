import { describe, it, expect } from 'vitest';
import { clearPersonalKeys, countDirtyEnvelopes, pruneOtherAccountKeys, removeLegacyGlobalKeys, userKey, readUserJson, writeUserJson, type KeyStore } from './userStorage';
import { PIN_STORAGE_KEY } from './pin';
import { parseDisplayPrefs, loadDisplayPrefs, saveDisplayPrefs } from '../displayPrefs';

function memoryStore(init: Record<string, string> = {}): KeyStore & { keys(): string[] } {
  const m = new Map(Object.entries(init));
  return {
    get length() { return m.size; },
    key: (i) => Array.from(m.keys())[i] ?? null,
    getItem: (k) => m.get(k) ?? null,
    setItem: (k, v) => void m.set(k, v),
    removeItem: (k) => void m.delete(k),
    keys: () => Array.from(m.keys()),
  };
}

describe('userKey', () => {
  it('never shares a key between accounts or with the guest', () => {
    const keys = new Set([userKey('a', 'x'), userKey('b', 'x'), userKey(null, 'x')]);
    expect(keys.size).toBe(3);
  });
});

describe('account isolation', () => {
  it('B does not read what A saved', () => {
    const s = memoryStore();
    writeUserJson('a', 'food', { likes: ['pollo'] }, s);
    expect(readUserJson('b', 'food', s)).toBeNull();
    expect(readUserJson('a', 'food', s)).toEqual({ likes: ['pollo'] });
  });

  it('old global keys are deleted, not handed to the signed-in account', () => {
    const s = memoryStore({ cycle_sync_food_preferences: '{"likes":["x"]}', pmos_configured_symptoms: '["acne"]', cycle_sync_display_prefs: '{"hideNumbers":true}' });
    removeLegacyGlobalKeys(s);
    expect(s.keys()).toEqual([]);
    expect(readUserJson('b', 'food_preferences', s)).toBeNull();
  });
});

describe('clearPersonalKeys', () => {
  it('removes personal data and keeps theme, language, PIN and guest data', () => {
    const s = memoryStore({
      theme: 'dark', language: 'es', [PIN_STORAGE_KEY]: '{}',
      [userKey(null, 'display_prefs')]: '{}',
      [userKey('a', 'food_preferences')]: '{}', 'cyclesync.bodyGoals.a': '{}', 'articles:read:a': '["1"]',
      cycle_sync_food_preferences: '{}', cycle_sync_user_weight_kg: '60', cs_onboarding_answers: '{}',
    });
    clearPersonalKeys(s);
    expect(s.keys().sort()).toEqual(['language', PIN_STORAGE_KEY, userKey(null, 'display_prefs'), 'theme'].sort());
  });

  it('blocked storage does nothing and does not throw', () => {
    const blocked = { length: 0, key: () => { throw new Error('blocked'); }, getItem: () => { throw new Error('blocked'); }, setItem: () => { throw new Error('blocked'); }, removeItem: () => { throw new Error('blocked'); } };
    expect(() => clearPersonalKeys(blocked)).not.toThrow();
    expect(() => removeLegacyGlobalKeys(blocked)).not.toThrow();
    expect(readUserJson('a', 'x', blocked)).toBeNull();
    expect(() => writeUserJson('a', 'x', 1, blocked)).not.toThrow();
  });
});

describe('display prefs per account', () => {
  it('A saving hideNumbers does not change B', () => {
    const store = memoryStore();
    Object.assign(globalThis, { window: { dispatchEvent: () => true }, localStorage: store });
    try {
      saveDisplayPrefs('a', parseDisplayPrefs({ hideNumbers: true }));
      expect(loadDisplayPrefs('a').hideNumbers).toBe(true);
      expect(loadDisplayPrefs('b').hideNumbers).toBe(false);
    } finally {
      delete (globalThis as { window?: unknown }).window;
      delete (globalThis as { localStorage?: unknown }).localStorage;
    }
  });
});

describe('pruneOtherAccountKeys', () => {
  it('keeps the current account, guest and device keys; removes other accounts\' keys, goals, prefs and reminders', () => {
    const s = memoryStore({
      theme: 'dark', [PIN_STORAGE_KEY]: '{}',
      [userKey(null, 'x')]: '1',
      [userKey('b', 'x')]: '1', 'cyclesync.bodyGoals.b': '{}', 'azela:movement-prefs:v1:b': '{}', 'azela:visit-continuity:b': '{}',
      [userKey('a', 'x')]: '1', 'cyclesync.bodyGoals.a': '{}', 'azela:movement-prefs:v1:a': '{}', 'azela:visit-continuity:a': '{}', 'med-notified:m1:2026-01-01:10:00': '1',
    });
    pruneOtherAccountKeys('b', s);
    expect(s.keys().sort()).toEqual(['theme', PIN_STORAGE_KEY, userKey(null, 'x'), userKey('b', 'x'), 'cyclesync.bodyGoals.b', 'azela:movement-prefs:v1:b', 'azela:visit-continuity:b'].sort());
  });

  it('with no account (guest) every account key goes', () => {
    const s = memoryStore({ [userKey('a', 'x')]: '1', [userKey(null, 'x')]: '1' });
    pruneOtherAccountKeys(null, s);
    expect(s.keys()).toEqual([userKey(null, 'x')]);
  });
});

describe('weight, height, meals and onboarding keys', () => {
  it('old global keys are removed at load and on sign-out, never read', () => {
    const old = { cycle_sync_user_weight_kg: '60', cycle_sync_user_height_cm: '170', cycle_sync_meals_per_day: '3', cycle_sync_first_meal_time: '07:00', cs_onboarding_answers: '{}', cs_profile_nudge_dismissed: '{}', cycle_sync_scoff_skipped: '2026-01-01' };
    const a = memoryStore(old);
    removeLegacyGlobalKeys(a);
    expect(a.keys()).toEqual([]);
    const b = memoryStore(old);
    clearPersonalKeys(b);
    expect(b.keys()).toEqual([]);
  });
});
describe('countDirtyEnvelopes', () => {
  it('counts only the account\'s own unconfirmed envelopes', () => {
    const s = memoryStore({
      [userKey('a', 'food_preferences')]: JSON.stringify({ owner: 'a', value: {}, dirty: true }),
      [userKey('a', 'display_prefs')]: JSON.stringify({ owner: 'a', value: {}, dirty: false }),
      [userKey('a', 'plain')]: '{"likes":[]}',
      [userKey('b', 'food_preferences')]: JSON.stringify({ owner: 'b', value: {}, dirty: true }),
    });
    expect(countDirtyEnvelopes('a', s)).toBe(1);
  });
});
