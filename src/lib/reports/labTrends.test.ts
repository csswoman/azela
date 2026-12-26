import { describe, expect, it } from 'vitest';
import { buildLabTrends } from './labTrends';

const lab = (marker: string, date: string, value: number, low: number | null = null, high: number | null = null) => ({ marker, date, value, ref_low: low, ref_high: high });

describe('buildLabTrends', () => {
  it('keeps only markers with results on two or more dates', () => {
    const trends = buildLabTrends([
      lab('testosterone', '2026-06-01', 60), lab('testosterone', '2026-01-01', 80),
      lab('tsh', '2026-01-01', 2), lab('tsh', '2026-01-01', 2.1),
    ], 'es');
    expect(trends).toHaveLength(1);
    expect(trends[0].points).toEqual([{ date: '2026-01-01', value: 80 }, { date: '2026-06-01', value: 60 }]);
    expect(trends[0].total).toBe(2);
  });

  it("uses the lab's range from the latest result, or the typical one", () => {
    const [own] = buildLabTrends([lab('testosterone', '2026-01-01', 80), lab('testosterone', '2026-06-01', 60, 10, 50)], 'es');
    expect(own).toMatchObject({ low: 10, high: 50, fromLab: true });
    const [typical] = buildLabTrends([lab('hba1c', '2026-01-01', 5.8), lab('hba1c', '2026-06-01', 5.4)], 'es');
    expect(typical).toMatchObject({ high: 5.6, fromLab: false });
  });

  it('keeps the six most recent dates and reports how many there are', () => {
    const [t] = buildLabTrends(Array.from({ length: 8 }, (_, i) => lab('tsh', `2026-0${i + 1}-01`, i + 1)), 'es');
    expect(t.points.map((p) => p.value)).toEqual([3, 4, 5, 6, 7, 8]);
    expect(t.total).toBe(8);
  });

  it('adds the indexes calculated from same-day results', () => {
    const trends = buildLabTrends(['2026-01-01', '2026-06-01'].flatMap((d) => [lab('fasting_glucose', d, 90), lab('fasting_insulin', d, 9)]), 'es');
    expect(trends.find((t) => t.label === 'HOMA-IR')?.points.map((p) => p.value)).toEqual([2, 2]);
  });
});
