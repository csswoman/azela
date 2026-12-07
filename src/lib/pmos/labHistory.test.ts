import { describe, expect, it } from 'vitest';
import {
  buildLabChartEvents, filterLabPointsByRange, partitionLabChartEvents, summarizeLabSeries,
} from './labHistory';
import type { TreatmentAnchor } from './treatmentComparison';

const pts = [
  { date: '2025-09-01', value: 112 },
  { date: '2026-03-10', value: 104 },
  { date: '2026-08-15', value: 98 },
  { date: '2026-08-20', value: 96 },
  { date: '2026-11-01', value: 92 },
];

const anchors: TreatmentAnchor[] = [
  { id: 'care:1', sourceId: 'care:1', kind: 'care', label: 'Niacinamida', date: '2026-09-01' },
  { id: 'dose:1', sourceId: 'med:1', kind: 'dose', label: 'Metformina · 1000 mg', date: '2026-04-02' },
  { id: 'med:1', sourceId: 'med:1', kind: 'medication', label: 'metformina', date: '2026-03-15' },
  { id: 'med:old', sourceId: 'med:2', kind: 'medication', label: 'Inositol', date: '2024-01-10' },
  { id: 'med:future', sourceId: 'med:3', kind: 'medication', label: 'Futuro', date: '2026-12-20' },
];

describe('labHistory', () => {
  it('filters points by 3m, 6m, 12m and all windows', () => {
    expect(filterLabPointsByRange(pts, '3m', '2026-11-16').map((p) => p.date)).toEqual(['2026-08-20', '2026-11-01']);
    expect(filterLabPointsByRange(pts, '6m', '2026-11-16').map((p) => p.date)).toEqual(['2026-08-15', '2026-08-20', '2026-11-01']);
    expect(filterLabPointsByRange(pts, '12m', '2026-11-16').map((p) => p.date)).toEqual(['2026-03-10', '2026-08-15', '2026-08-20', '2026-11-01']);
    expect(filterLabPointsByRange(pts, 'all', '2026-11-16')).toHaveLength(5);
  });

  it('summarizes empty, single-point and multi-point series', () => {
    expect(summarizeLabSeries([])).toEqual({ count: 0, first: null, latest: null, delta: null, min: null, max: null });
    expect(summarizeLabSeries([{ date: '2026-11-01', value: 92 }])).toEqual({
      count: 1,
      first: { date: '2026-11-01', value: 92 },
      latest: { date: '2026-11-01', value: 92 },
      delta: null,
      min: 92,
      max: 92,
    });
    expect(summarizeLabSeries(pts)).toEqual({
      count: 5,
      first: { date: '2025-09-01', value: 112 },
      latest: { date: '2026-11-01', value: 92 },
      delta: -20,
      min: 92,
      max: 112,
    });
  });

  it('builds medication start and dose change annotations within the range', () => {
    const eventsEs = buildLabChartEvents(anchors, '12m', '2026-11-16', 'es');
    expect(eventsEs).toEqual([
      { id: 'med:1', date: '2026-03-15', kind: 'medication', label: 'Inicio de metformina 15/03' },
      { id: 'dose:1', date: '2026-04-02', kind: 'dose', label: 'Cambio de dosis 02/04', detail: 'Metformina · 1000 mg' },
    ]);

    expect(buildLabChartEvents(anchors, '6m', '2026-11-16', 'es')).toEqual([]);

    const eventsEn = buildLabChartEvents(anchors, 'all', '2026-11-16', 'en');
    expect(eventsEn.map((e) => e.label)).toEqual([
      'Started Inositol 01/10',
      'Started metformina 03/15',
      'Dose change 04/02',
    ]);
  });

  it('partitions very old pre-lab events in all-time mode without squishing the axis', () => {
    const allEvents = buildLabChartEvents(anchors, 'all', '2026-11-16', 'es');
    const partitioned = partitionLabChartEvents(allEvents, pts, 'all');
    expect(partitioned.prior.map((e) => e.id)).toEqual(['med:old']);
    expect(partitioned.onChart.map((e) => e.id)).toEqual(['med:1', 'dose:1']);
  });
});
