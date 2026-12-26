import { derivedSeries, effectiveRange, FAI_HIGH, freeAndrogenIndex, homaIr, LAB_MARKERS, markerLabel, type LabMarker } from '@/lib/pmos/metrics';

export interface LabTrend {
  label: string;
  unit: string;
  /** Range of the latest result: the laboratory's own when it was logged, otherwise the typical one. */
  low: number | null;
  high: number | null;
  fromLab: boolean;
  /** Oldest first, one per date. */
  points: { date: string; value: number }[];
  /** Dates with a result, including the ones left out of `points`. */
  total: number;
}

interface LabRow { date: string; marker: string; value: number; ref_low?: number | null; ref_high?: number | null }

/** Results drawn per marker, so every date and value stays readable on paper. */
export const TREND_POINTS = 6;

/** Evolution of every marker with results on two or more dates, calculated indexes included. */
export function buildLabTrends(labs: readonly LabRow[], lang: 'es' | 'en'): LabTrend[] {
  const rows = [...labs].map((l) => ({ ...l, date: l.date.slice(0, 10), marker: l.marker as LabMarker })).sort((a, b) => a.date.localeCompare(b.date));
  const trend = (byDate: Map<string, number>, rest: Omit<LabTrend, 'points' | 'total'>): LabTrend[] => {
    if (byDate.size < 2) return [];
    const points = [...byDate].map(([date, value]) => ({ date, value })).sort((a, b) => a.date.localeCompare(b.date));
    return [{ ...rest, points: points.slice(-TREND_POINTS), total: points.length }];
  };

  const trends = LAB_MARKERS.flatMap((info) => {
    const own = rows.filter((r) => r.marker === info.key);
    // A HOMA-IR typed from the lab report wins over the one calculated for the same day.
    const derived = info.key === 'homa_ir' ? derivedSeries(rows, 'fasting_glucose', 'fasting_insulin', homaIr) : [];
    const byDate = new Map([...derived, ...own].map((r) => [r.date, r.value]));
    const lastDate = [...byDate.keys()].sort().at(-1);
    const latest = own.filter((r) => r.date === lastDate).at(-1);
    const range = effectiveRange(info, latest ? { low: latest.ref_low ?? null, high: latest.ref_high ?? null } : null);
    return trend(byDate, { label: markerLabel(info, lang), unit: info.unit, low: range.low, high: range.high, fromLab: range.source === 'lab' });
  });
  const fai = new Map(derivedSeries(rows, 'testosterone', 'shbg', freeAndrogenIndex).map((r) => [r.date, r.value]));
  return [...trends, ...trend(fai, { label: lang === 'es' ? 'Índice de andrógenos libres (calc.)' : 'Free androgen index (calc.)', unit: '%', low: null, high: FAI_HIGH, fromLab: false })];
}
