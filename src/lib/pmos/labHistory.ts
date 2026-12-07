import { validDate, type TreatmentAnchor } from './treatmentComparison';

export type LabTimeRange = '3m' | '6m' | '12m' | 'all';

export const LAB_TIME_RANGES: readonly LabTimeRange[] = ['3m', '6m', '12m', 'all'];

export interface LabSeriesPoint {
  date: string;
  value: number;
}

export interface LabChartEvent {
  id: string;
  date: string;
  kind: 'medication' | 'dose';
  /** Concise annotation shown on the chart, e.g. "Inicio de metformina 15/03". */
  label: string;
  /** Optional medication/dose detail shown in chips and tooltips. */
  detail?: string;
}

const MONTHS_BY_RANGE: Record<Exclude<LabTimeRange, 'all'>, number> = {
  '3m': 3,
  '6m': 6,
  '12m': 12,
};

function subtractMonths(iso: string, months: number): string {
  const [y, m, d] = iso.slice(0, 10).split('-').map(Number);
  const dt = new Date(y, m - 1 - months, d);
  const p = (n: number) => String(n).padStart(2, '0');
  return `${dt.getFullYear()}-${p(dt.getMonth() + 1)}-${p(dt.getDate())}`;
}

/** Formats 'YYYY-MM-DD' as 'DD/MM' (es) or 'MM/DD' (en). */
export function formatShortLabDate(iso: string, lang: 'es' | 'en' = 'es'): string {
  const [, m, d] = iso.slice(0, 10).split('-');
  if (!m || !d) return iso;
  return lang === 'es' ? `${d}/${m}` : `${m}/${d}`;
}

/** Builds chronological medication-start and dose-change annotations inside `range`. */
export function buildLabChartEvents(
  anchors: TreatmentAnchor[],
  range: LabTimeRange,
  today: string,
  lang: 'es' | 'en',
): LabChartEvent[] {
  const from = range === 'all' ? null : subtractMonths(today, MONTHS_BY_RANGE[range]);
  return anchors
    .filter((a): a is TreatmentAnchor & { kind: 'medication' | 'dose' } =>
      (a.kind === 'medication' || a.kind === 'dose')
      && validDate(a.date)
      && a.date <= today
      && (from == null || a.date >= from),
    )
    .slice()
    .sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id))
    .map((a) => {
      const short = formatShortLabDate(a.date, lang);
      if (a.kind === 'medication') {
        return {
          id: a.id,
          date: a.date,
          kind: 'medication' as const,
          label: lang === 'es' ? `Inicio de ${a.label} ${short}` : `Started ${a.label} ${short}`,
        };
      }
      return {
        id: a.id,
        date: a.date,
        kind: 'dose' as const,
        label: lang === 'es' ? `Cambio de dosis ${short}` : `Dose change ${short}`,
        detail: a.label,
      };
    });
}

/**
 * Splits events into those plotted directly on the chart X-axis vs older events
 * that preceded the earliest lab by >6 months in `'all'` mode (kept in the summary chips
 * so historical medication starts don't compress recent lab points).
 */
export function partitionLabChartEvents(
  events: LabChartEvent[],
  points: LabSeriesPoint[],
  range: LabTimeRange,
): { onChart: LabChartEvent[]; prior: LabChartEvent[] } {
  if (points.length === 0 || range !== 'all') {
    return { onChart: events, prior: [] };
  }
  const earliest = points.reduce((min, p) => (p.date < min ? p.date : min), points[0].date);
  const cutoff = subtractMonths(earliest, 6);
  const onChart: LabChartEvent[] = [];
  const prior: LabChartEvent[] = [];
  for (const ev of events) {
    if (ev.date >= cutoff) onChart.push(ev);
    else prior.push(ev);
  }
  return { onChart, prior };
}

/** Filters chronological lab points by time window relative to `today` ('YYYY-MM-DD'). */
export function filterLabPointsByRange(
  points: LabSeriesPoint[],
  range: LabTimeRange,
  today: string,
): LabSeriesPoint[] {
  const sorted = [...points].sort((a, b) => a.date.localeCompare(b.date));
  if (range === 'all') return sorted;
  const from = subtractMonths(today, MONTHS_BY_RANGE[range]);
  return sorted.filter((p) => p.date.slice(0, 10) >= from);
}

export interface LabSeriesSummary {
  count: number;
  first: LabSeriesPoint | null;
  latest: LabSeriesPoint | null;
  delta: number | null;
  min: number | null;
  max: number | null;
}

/** Computes count, min/max, and first-to-latest change over a chronological series. */
export function summarizeLabSeries(points: LabSeriesPoint[]): LabSeriesSummary {
  if (points.length === 0) {
    return { count: 0, first: null, latest: null, delta: null, min: null, max: null };
  }
  const sorted = [...points].sort((a, b) => a.date.localeCompare(b.date));
  const first = sorted[0];
  const latest = sorted[sorted.length - 1];
  const values = sorted.map((p) => p.value);
  return {
    count: sorted.length,
    first,
    latest,
    delta: sorted.length >= 2 ? Number((latest.value - first.value).toFixed(2)) : null,
    min: Math.min(...values),
    max: Math.max(...values),
  };
}
