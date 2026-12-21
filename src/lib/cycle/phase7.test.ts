import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  deleteMenstrualProductEntry,
  readMenstrualProductEntries,
  saveMenstrualProductEntry,
  summarizeMenstrualProducts,
} from './menstrualProducts';
import {
  readPerimenopauseEntries,
  savePerimenopauseEntry,
  summarizePerimenopause,
} from './perimenopause';
import { evaluateGardenRecognitions } from '@/lib/garden/recognitions';
import { readPhase7Extensions, savePhase7Extensions } from '@/lib/phase7/extensions';

function createMemoryStorage() {
  const store = new Map<string, string>();
  return {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => { store.set(k, String(v)); },
    removeItem: (k: string) => { store.delete(k); },
    clear: () => { store.clear(); },
    key: (i: number) => [...store.keys()][i] ?? null,
    get length() { return store.size; },
  };
}

describe('Phase 7 · Menstrual products', () => {
  beforeEach(() => {
    const ls = createMemoryStorage();
    vi.stubGlobal('localStorage', ls);
    vi.stubGlobal('window', { localStorage: ls });
  });

  it('never converts product counts into milliliters automatically', () => {
    const entries = [
      {
        id: 'mp1',
        date: '2026-12-01',
        product: 'pad' as const,
        changes: 4,
        saturation: 'full' as const,
        leaks: true,
        comfort: 'neutral' as const,
        measuredVolumeMl: null,
        createdAt: '2026-12-01T10:00:00.000Z',
      },
      {
        id: 'mp2',
        date: '2026-12-01',
        product: 'tampon' as const,
        changes: 2,
        saturation: 'medium' as const,
        leaks: false,
        comfort: 'comfortable' as const,
        measuredVolumeMl: null,
        createdAt: '2026-12-01T18:00:00.000Z',
      },
    ];
    const summary = summarizeMenstrualProducts(entries);
    expect(summary.totalEntries).toBe(2);
    expect(summary.totalChanges).toBe(6);
    expect(summary.leaksCount).toBe(1);
    expect(summary.measuredVolumeEntries).toBe(0);
    expect(summary.totalMeasuredMl).toBeNull();
  });

  it('sums only explicitly measured volume in mL', () => {
    const summary = summarizeMenstrualProducts([
      {
        id: 'mp1',
        date: '2026-12-02',
        product: 'cup',
        changes: 2,
        saturation: 'medium',
        leaks: false,
        comfort: 'comfortable',
        measuredVolumeMl: 15.5,
        createdAt: '2026-12-02T12:00:00.000Z',
      },
      {
        id: 'mp2',
        date: '2026-12-02',
        product: 'disc',
        changes: 1,
        saturation: 'light',
        leaks: false,
        comfort: 'comfortable',
        measuredVolumeMl: null,
        createdAt: '2026-12-02T20:00:00.000Z',
      },
    ]);
    expect(summary.measuredVolumeEntries).toBe(1);
    expect(summary.totalMeasuredMl).toBe(15.5);
  });

  it('isolates entries per account and keeps data when extension is toggled off', () => {
    savePhase7Extensions('u1', { menstrualProducts: true });
    saveMenstrualProductEntry('u1', {
      id: 'mp-u1',
      date: '2026-12-03',
      product: 'period_underwear',
      changes: 1,
      saturation: 'light',
      leaks: false,
      comfort: 'comfortable',
      measuredVolumeMl: null,
      createdAt: '2026-12-03T09:00:00.000Z',
    });

    expect(readMenstrualProductEntries('u1')).toHaveLength(1);
    expect(readMenstrualProductEntries('u2')).toHaveLength(0);

    // Turning the extension off must preserve saved history.
    savePhase7Extensions('u1', { menstrualProducts: false });
    expect(readPhase7Extensions('u1').menstrualProducts).toBe(false);
    expect(readMenstrualProductEntries('u1')).toHaveLength(1);

    deleteMenstrualProductEntry('u1', 'mp-u1');
    expect(readMenstrualProductEntries('u1')).toHaveLength(0);
  });
});

describe('Phase 7 · Perimenopause', () => {
  beforeEach(() => {
    const ls = createMemoryStorage();
    vi.stubGlobal('localStorage', ls);
    vi.stubGlobal('window', { localStorage: ls });
  });

  it('distinguishes 0 hot flashes from omitted entries and summarizes variability', () => {
    const summary = summarizePerimenopause({
      entries: [
        {
          id: 'p1',
          date: '2026-12-01',
          hotFlashes: 0,
          nightSweats: false,
          sleepQuality: 4,
          emotionalWellbeing: 3,
          createdAt: '2026-12-01T08:00:00.000Z',
        },
        {
          id: 'p2',
          date: '2026-12-02',
          hotFlashes: 3,
          nightSweats: true,
          sleepQuality: 2,
          emotionalWellbeing: null,
          createdAt: '2026-12-02T08:00:00.000Z',
        },
        {
          id: 'p3',
          date: '2026-12-03',
          hotFlashes: null,
          nightSweats: null,
          sleepQuality: null,
          emotionalWellbeing: null,
          createdAt: '2026-12-03T08:00:00.000Z',
        },
      ],
      cycleLengthsDays: [24, 38, 52],
    });

    expect(summary.variability).toEqual({
      cyclesCount: 3,
      minDays: 24,
      maxDays: 52,
      spreadDays: 28,
    });
    expect(summary.hotFlashes).toEqual({
      daysEvaluated: 2,
      daysWithEpisodes: 1,
      totalEpisodes: 3,
    });
    expect(summary.nightSweats).toEqual({ daysEvaluated: 2, daysPresent: 1 });
    expect(summary.sleepQuality).toEqual({ n: 2, avg: 3 });
    expect(summary.emotionalWellbeing).toEqual({ n: 1, avg: 3 });
    expect(summary.requiresProfessionalReview).toBe(true);
  });

  it('preserves history when deactivated and isolates accounts', () => {
    savePerimenopauseEntry('u1', {
      id: 'pm-1',
      date: '2026-12-04',
      hotFlashes: 2,
      nightSweats: true,
      sleepQuality: 3,
      emotionalWellbeing: 3,
      createdAt: '2026-12-04T09:00:00.000Z',
    });
    savePhase7Extensions('u1', { perimenopause: false });
    expect(readPerimenopauseEntries('u1')).toHaveLength(1);
    expect(readPerimenopauseEntries('u2')).toHaveLength(0);
  });
});

describe('Phase 7 · Mi jardín recognitions', () => {
  it('recognizes learning, visit prep, self-care, rest and difficult days without penalties', () => {
    const items = evaluateGardenRecognitions({
      learnings: 1,
      visitPreps: 0,
      selfCareDays: 2,
      restDays: 3,
      difficultDayLogs: 1,
    });
    expect(items.map((i) => i.id)).toEqual([
      'learning',
      'visit_prep',
      'self_care',
      'rest',
      'difficult_day',
    ]);
    expect(items.find((i) => i.id === 'learning')?.earned).toBe(true);
    expect(items.find((i) => i.id === 'visit_prep')?.earned).toBe(false);
    expect(items.find((i) => i.id === 'difficult_day')?.earned).toBe(true);
  });
});
