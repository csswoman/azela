import { describe, it, expect } from 'vitest';
import {
  DEFAULT_CARE_PREFS,
  buildCarePrefsReset,
  getModulePrefs,
  isDefaultCarePrefs,
  isModulePausedOnDate,
  isModuleScheduledOnDate,
  moveModule,
  parseCarePrefs,
  parseModuleOrder,
  patchModulePrefs,
  resolveSuggestionMode,
  serializeModuleOrder,
} from './carePrefs';
import { mergeFlat } from '@/lib/sync/configSync';
import { buildCareModuleNotificationCopy } from '@/lib/privacy/notificationPrefs';

describe('carePrefs', () => {
  it('returns default layout when raw value is missing or malformed', () => {
    const prefs = parseCarePrefs(null);
    expect(prefs).toEqual(DEFAULT_CARE_PREFS);
    expect(isDefaultCarePrefs(prefs)).toBe(true);
    expect(parseModuleOrder('skin,invalid,nutrition,skin')).toEqual([
      'skin',
      'nutrition',
      'movement',
      'habits',
    ]);
  });

  it('reorders modules without dropping or duplicating any', () => {
    const start = parseModuleOrder(DEFAULT_CARE_PREFS.moduleOrder);
    const moved = moveModule(start, 'skin', 'up');
    expect(moved).toEqual(['nutrition', 'skin', 'movement', 'habits']);
    expect(moveModule(moved, 'nutrition', 'up')).toEqual(moved);
    expect(moveModule(moved, 'habits', 'down')).toEqual(moved);
  });

  it('hiding movement and habits keeps only nutrition and skin active and preserves reset safety', () => {
    const customized = parseCarePrefs({
      ...DEFAULT_CARE_PREFS,
      ...patchModulePrefs('movement', { enabled: false }),
      ...patchModulePrefs('habits', { enabled: false }),
      moduleOrder: serializeModuleOrder(['skin', 'nutrition', 'movement', 'habits']),
    });

    expect(isDefaultCarePrefs(customized)).toBe(false);
    expect(isModuleScheduledOnDate(customized, 'nutrition', '2026-12-21')).toBe(true);
    expect(isModuleScheduledOnDate(customized, 'skin', '2026-12-21')).toBe(true);
    expect(isModuleScheduledOnDate(customized, 'movement', '2026-12-21')).toBe(false);
    expect(isModuleScheduledOnDate(customized, 'habits', '2026-12-21')).toBe(false);

    // Reactivating restores scheduling immediately without losing order.
    const reactivated = parseCarePrefs({
      ...customized,
      ...patchModulePrefs('movement', { enabled: true }),
    });
    expect(isModuleScheduledOnDate(reactivated, 'movement', '2026-12-21')).toBe(true);
    expect(parseModuleOrder(reactivated.moduleOrder)).toEqual(['skin', 'nutrition', 'movement', 'habits']);

    // Restoring default layout resets layout cleanly.
    const reset = buildCarePrefsReset('America/Bogota');
    expect(isDefaultCarePrefs(reset)).toBe(true);
    expect(reset.timezone).toBe('America/Bogota');
  });

  it('respects voluntary pauses and active weekdays', () => {
    const prefs = parseCarePrefs({
      ...DEFAULT_CARE_PREFS,
      ...patchModulePrefs('movement', { days: [1, 3, 5], pausedUntil: '2026-12-22' }),
    });

    // 2026-12-21 is Monday (1)
    expect(isModulePausedOnDate(prefs, 'movement', '2026-12-21')).toBe(true);
    expect(isModuleScheduledOnDate(prefs, 'movement', '2026-12-21')).toBe(false);
    // 2026-12-23 is Wednesday (3), after pause
    expect(isModulePausedOnDate(prefs, 'movement', '2026-12-23')).toBe(false);
    expect(isModuleScheduledOnDate(prefs, 'movement', '2026-12-23')).toBe(true);
    // 2026-12-24 is Thursday (4), not scheduled
    expect(isModuleScheduledOnDate(prefs, 'movement', '2026-12-24')).toBe(false);
    expect(getModulePrefs(prefs, 'movement').days).toEqual([1, 3, 5]);
  });

  it('merges simultaneous edits from two devices cleanly with mergeFlat', () => {
    const base = { ...DEFAULT_CARE_PREFS };
    // Device A hides movement & habits and reorders skin first
    const deviceA = parseCarePrefs({
      ...base,
      movementEnabled: false,
      habitsEnabled: false,
      moduleOrder: serializeModuleOrder(['skin', 'nutrition', 'movement', 'habits']),
    });
    // Device B changes skin reminder time and disables cycle suggestions
    const deviceB = parseCarePrefs({
      ...base,
      skinReminderTime: '22:00',
      cycleSuggestions: false,
      suggestionFallback: 'schedule',
    });

    const merged = mergeFlat(base, deviceA, deviceB);
    expect(merged.ok).toBe(true);
    if (merged.ok) {
      expect(merged.value.movementEnabled).toBe(false);
      expect(merged.value.habitsEnabled).toBe(false);
      expect(parseModuleOrder(merged.value.moduleOrder)).toEqual(['skin', 'nutrition', 'movement', 'habits']);
      expect(merged.value.skinReminderTime).toBe('22:00');
      expect(merged.value.cycleSuggestions).toBe(false);
      expect(merged.value.suggestionFallback).toBe('schedule');
    }
  });

  it('detects conflict when two devices choose different module orders', () => {
    const base = { ...DEFAULT_CARE_PREFS };
    const deviceA = { ...base, moduleOrder: 'skin,nutrition,movement,habits' };
    const deviceB = { ...base, moduleOrder: 'habits,skin,nutrition,movement' };

    const merged = mergeFlat(base, deviceA, deviceB);
    expect(merged.ok).toBe(false);
    if (merged.ok === false) {
      expect(merged.conflicts.some((c) => c.field === 'moduleOrder')).toBe(true);
    }
  });

  it('resolves suggestion mode safely based on preference and phase reliability', () => {
    const base = { ...DEFAULT_CARE_PREFS, cycleSuggestions: true, suggestionFallback: 'energy' as const };
    expect(resolveSuggestionMode({ carePrefs: base, phaseReliable: true, predictionsDisabled: false, paused: false, hormonalSuppressed: false })).toBe('phase');
    expect(resolveSuggestionMode({ carePrefs: base, phaseReliable: false, predictionsDisabled: false, paused: false, hormonalSuppressed: false })).toBe('energy');
    expect(resolveSuggestionMode({ carePrefs: base, phaseReliable: true, predictionsDisabled: true, paused: false, hormonalSuppressed: false })).toBe('energy');
    expect(resolveSuggestionMode({ carePrefs: base, phaseReliable: true, predictionsDisabled: false, paused: true, hormonalSuppressed: false })).toBe('energy');
    expect(resolveSuggestionMode({ carePrefs: base, phaseReliable: true, predictionsDisabled: false, paused: false, hormonalSuppressed: true })).toBe('energy');
    expect(resolveSuggestionMode({ carePrefs: { ...base, cycleSuggestions: false, suggestionFallback: 'manual' }, phaseReliable: true, predictionsDisabled: false, paused: false, hormonalSuppressed: false })).toBe('manual');
  });

  it('respects discreet notifications for care reminders', () => {
    expect(buildCareModuleNotificationCopy({ discreet: true, es: true, moduleLabel: 'Piel' })).toEqual({
      title: 'Recordatorio de cuidado',
      body: 'Tienes un espacio reservado en Azela.',
    });
    expect(buildCareModuleNotificationCopy({ discreet: false, es: true, moduleLabel: 'Piel' })).toEqual({
      title: 'Recordatorio en Azela',
      body: 'Momento para tu rutina de Piel.',
    });
  });
});
