import { describe, expect, it } from 'vitest';
import { buildMedicationNotificationCopy } from './notificationPrefs';
import { rowsToCsv } from './csvExport';
import { clearExportHistory, loadExportHistory, recordExportEntry } from './exportHistory';
import { computeDateBounds, isDateInBounds } from './selectiveDelete';
import { describeCurrentDevice, resolveVisualSyncState } from '../sync/syncState';
import type { KeyStore } from './userStorage';

function createMemoryStore(): KeyStore {
  const map = new Map<string, string>();
  return {
    get length() { return map.size; },
    key: (i) => Array.from(map.keys())[i] ?? null,
    getItem: (k) => map.get(k) ?? null,
    setItem: (k, v) => { map.set(k, v); },
    removeItem: (k) => { map.delete(k); },
  };
}

describe('notificationPrefs', () => {
  it('hides medication name when discreet is enabled', () => {
    const copy = buildMedicationNotificationCopy({ discreet: true, es: true, medicationName: 'Metformina' });
    expect(copy.body).not.toContain('Metformina');
    expect(copy.title).toBe('Recordatorio de cuidado');
  });

  it('shows medication name when discreet is disabled', () => {
    const copy = buildMedicationNotificationCopy({ discreet: false, es: true, medicationName: 'Metformina' });
    expect(copy.body).toContain('Metformina');
  });
});

describe('rowsToCsv', () => {
  it('serializes objects with BOM, escaping, and formula protection', () => {
    const csv = rowsToCsv([
      { date: '2026-12-01', note: 'hello, "world"', formula: '=SUM(A1)' },
      { date: '2026-12-02', note: 'ok', extra: 42 },
    ]);
    expect(csv.startsWith('\uFEFFdate,note,formula,extra\r\n')).toBe(true);
    expect(csv).toContain('"hello, ""world"""');
    expect(csv).toContain("'=SUM(A1)");
    expect(csv).toContain('2026-12-02,ok,,42');
  });

  it('returns empty string for empty input', () => {
    expect(rowsToCsv([])).toBe('');
  });
});

describe('exportHistory', () => {
  it('records, loads, caps, and clears history entries per user', () => {
    const store = createMemoryStore();
    expect(loadExportHistory('u1', store)).toEqual([]);
    recordExportEntry('u1', { format: 'pdf', source: 'report', rangeDays: 30, itemCount: 5 }, store);
    recordExportEntry('u1', { format: 'json', source: 'privacy', itemCount: 12 }, store);
    const list = loadExportHistory('u1', store);
    expect(list).toHaveLength(2);
    expect(list[0].format).toBe('json');
    expect(list[1].format).toBe('pdf');
    expect(loadExportHistory('u2', store)).toEqual([]);
    clearExportHistory('u1', store);
    expect(loadExportHistory('u1', store)).toEqual([]);
  });
});

describe('selectiveDelete', () => {
  it('computes preset date bounds accurately', () => {
    const today = new Date(2026, 11, 21);
    expect(computeDateBounds('all', '', '', today)).toEqual({ from: null, to: null });
    expect(computeDateBounds('30', '', '', today)).toEqual({ from: '2026-11-22', to: '2026-12-21' });
    expect(computeDateBounds('custom', '2026-10-01', '2026-10-15', today)).toEqual({
      from: '2026-10-01',
      to: '2026-10-15',
    });
  });

  it('filters dates inside bounds', () => {
    expect(isDateInBounds('2026-12-10T08:00:00Z', { from: '2026-12-01', to: '2026-12-21' })).toBe(true);
    expect(isDateInBounds('2026-11-30', { from: '2026-12-01', to: '2026-12-21' })).toBe(false);
  });
});

describe('syncState', () => {
  it('maps auth and pending/conflict states to the 3 visual states', () => {
    expect(resolveVisualSyncState({ signedIn: false, pendingCount: 0 })).toBe('device');
    expect(resolveVisualSyncState({ signedIn: true, pendingCount: 0 })).toBe('synced');
    expect(resolveVisualSyncState({ signedIn: true, pendingCount: 2 })).toBe('pending');
    expect(resolveVisualSyncState({ signedIn: true, pendingCount: 0, hasConflict: true })).toBe('pending');
  });

  it('describes browser and OS cleanly', () => {
    expect(describeCurrentDevice('Mozilla/5.0 (Windows NT 10.0) Chrome/130.0.0.0')).toBe('Chrome · Windows');
    expect(describeCurrentDevice('Mozilla/5.0 (iPhone) Safari/604.1')).toBe('Safari · iOS');
  });
});
