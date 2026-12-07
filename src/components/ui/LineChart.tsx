import React from 'react';

export interface LinePoint {
  /** 'YYYY-MM-DD' */
  date: string;
  value: number;
}

export interface LineAnnotation {
  id: string;
  /** 'YYYY-MM-DD' */
  date: string;
  label: string;
  detail?: string;
  kind?: 'medication' | 'dose';
}

interface LineChartProps {
  points: LinePoint[];
  unit?: string;
  /** Shaded reference band. Either bound may be omitted. */
  refLow?: number | null;
  refHigh?: number | null;
  /** Dashed target line, e.g. a goal weight. */
  goal?: number | null;
  goalLabel?: string;
  height?: number;
  /** Drawing width in px (the viewBox). Pass the container width so text keeps its size. */
  width?: number;
  /** Classes for the <svg>; defaults to a centered, max-w-md chart. */
  className?: string;
  /** Draws dashed lines on refLow/refHigh bounds for easier clinical reading. */
  showRefLines?: boolean;
  /** Highlighted point index (e.g. tapped/selected point). */
  selectedIndex?: number | null;
  /** Called when a user taps or activates a data point. */
  onSelectPoint?: (index: number) => void;
  /** Optional vertical event annotations (e.g. medication start, dose change). */
  annotations?: LineAnnotation[];
  /** Date formatting locale for axis labels ('DD/MM' for es, 'MM/DD' for en). */
  lang?: 'es' | 'en';
}

const DEFAULT_W = 320;
const PAD = { l: 40, r: 12, t: 10, b: 24 };

function toTime(date: string): number {
  const [y, m, d] = date.split('-').map(Number);
  return new Date(y, m - 1, d).getTime();
}

function clamp(v: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, v));
}

function truncateLabel(text: string, max = 24): string {
  return text.length > max ? `${text.slice(0, max - 1)}…` : text;
}

/** Small dependency-free SVG line chart over time. */
export const LineChart: React.FC<LineChartProps> = ({
  points, unit, refLow, refHigh, goal, goalLabel, height = 140, width = DEFAULT_W,
  className = 'w-full max-w-md mx-auto', showRefLines = false, selectedIndex = null, onSelectPoint,
  annotations = [], lang = 'es',
}) => {
  if (points.length === 0) return null;
  const H = height;
  const W = Math.max(200, width);
  const pointTimes = points.map((p) => toTime(p.date));
  const annTimes = annotations.map((a) => toTime(a.date));
  const allTimes = [...pointTimes, ...annTimes];
  const t0 = Math.min(...allTimes);
  const t1 = Math.max(...allTimes);
  const values = points.map((p) => p.value);
  const candidates = [...values];
  if (refLow != null) candidates.push(refLow);
  if (refHigh != null) candidates.push(refHigh);
  if (goal != null) candidates.push(goal);
  let vMin = Math.min(...candidates);
  let vMax = Math.max(...candidates);
  if (vMin === vMax) { vMin -= 1; vMax += 1; }
  const pad = (vMax - vMin) * 0.1;
  vMin -= pad;
  vMax += pad;

  const x = (t: number) => (t1 === t0 ? (W + PAD.l - PAD.r) / 2 : PAD.l + ((t - t0) / (t1 - t0)) * (W - PAD.l - PAD.r));

  // Lay out annotation labels across up to 2 top lanes so nearby events don't overlap.
  const laneBounds: Array<Array<[number, number]>> = [[], []];
  const placedAnnotations = annotations.map((ann) => {
    const ax = x(toTime(ann.date));
    const display = truncateLabel(ann.label);
    const estW = Math.min(180, display.length * 6.4 + 8);
    let anchor: 'start' | 'middle' | 'end' = 'middle';
    let tx = ax;
    if (ax - estW / 2 < PAD.l) {
      anchor = 'start';
      tx = Math.max(PAD.l, ax);
    } else if (ax + estW / 2 > W - PAD.r) {
      anchor = 'end';
      tx = Math.min(W - PAD.r, ax);
    }
    const left = anchor === 'start' ? tx : anchor === 'end' ? tx - estW : tx - estW / 2;
    const right = left + estW;
    let lane: 0 | 1 | null = null;
    for (const candidateLane of [0, 1] as const) {
      const collides = laneBounds[candidateLane].some(([l, r]) => !(right + 6 < l || left - 6 > r));
      if (!collides) {
        lane = candidateLane;
        laneBounds[candidateLane].push([left, right]);
        break;
      }
    }
    return { ann, ax, tx, anchor, display, lane };
  });

  const usedLanes = placedAnnotations.some((a) => a.lane === 1) ? 2 : placedAnnotations.some((a) => a.lane === 0) ? 1 : 0;
  const topPad = usedLanes === 2 ? 40 : usedLanes === 1 ? 24 : PAD.t;

  const y = (v: number) => topPad + (1 - (v - vMin) / (vMax - vMin)) * (H - topPad - PAD.b);
  const path = points.map((p, i) => `${i === 0 ? 'M' : 'L'}${x(toTime(p.date)).toFixed(1)},${y(p.value).toFixed(1)}`).join(' ');

  const bandTop = clamp(refHigh != null ? y(refHigh) : topPad, topPad, H - PAD.b);
  const bandBottom = clamp(refLow != null ? y(refLow) : H - PAD.b, topPad, H - PAD.b);
  const fmtVal = (v: number) => (Math.abs(v) >= 100 ? v.toFixed(0) : v.toFixed(1));
  const shortDate = (d: string) => {
    const [, m, day] = d.slice(0, 10).split('-');
    return lang === 'en' ? `${m}/${day}` : `${day}/${m}`;
  };
  const singleTime = t0 === t1;
  const singlePoint = points.length === 1;

  // Build non-overlapping X-axis date ticks for all unique lab dates.
  const uniqueDates = Array.from(new Set(points.map((p) => p.date))).sort((a, b) => a.localeCompare(b));
  const labelPlaced: Array<[number, number]> = [];
  const tickDates = uniqueDates.map((d, idx) => {
    const px = x(toTime(d));
    const anchor: 'start' | 'middle' | 'end' = singleTime
      ? 'middle'
      : px < PAD.l + 22 ? 'start' : px > W - PAD.r - 22 ? 'end' : 'middle';
    const w = 36;
    const left = anchor === 'start' ? px : anchor === 'end' ? px - w : px - w / 2;
    const right = left + w;
    return { d, px, anchor, left, right, isEdge: idx === 0 || idx === uniqueDates.length - 1 };
  });
  // Reserve edges first so first & last lab dates always show when space allows.
  const visibleDateSet = new Set<string>();
  for (const item of [...tickDates].sort((a, b) => (a.isEdge === b.isEdge ? 0 : a.isEdge ? -1 : 1))) {
    const collides = labelPlaced.some(([l, r]) => !(item.right + 10 < l || item.left - 10 > r));
    if (!collides) {
      labelPlaced.push([item.left, item.right]);
      visibleDateSet.add(item.d);
    }
  }

  return (
    <svg viewBox={`0 0 ${W} ${H}`} className={className} role="img" aria-label={`Trend${unit ? ` in ${unit}` : ''}`}>
      {(refLow != null || refHigh != null) && (
        <rect x={PAD.l} y={bandTop} width={W - PAD.l - PAD.r} height={Math.max(0, bandBottom - bandTop)} className="fill-leaf/10" />
      )}
      {showRefLines && refHigh != null && (
        <line x1={PAD.l} y1={y(refHigh)} x2={W - PAD.r} y2={y(refHigh)} className="stroke-leaf/50" strokeWidth="1" strokeDasharray="3 3" />
      )}
      {showRefLines && refLow != null && (
        <line x1={PAD.l} y1={y(refLow)} x2={W - PAD.r} y2={y(refLow)} className="stroke-leaf/50" strokeWidth="1" strokeDasharray="3 3" />
      )}
      {placedAnnotations.map(({ ann, ax, tx, anchor, display, lane }) => {
        const isDose = ann.kind === 'dose';
        const lineCls = isDose ? 'stroke-durazno' : 'stroke-lila';
        const textCls = isDose ? 'fill-durazno-ink' : 'fill-lila-ink';
        const dotCls = isDose ? 'fill-durazno' : 'fill-lila';
        const titleText = ann.detail ? `${ann.label} (${ann.detail})` : ann.label;
        const textY = lane === 0 ? 12 : 28;
        const lineTop = lane != null ? textY + 4 : topPad;
        return (
          <g key={ann.id}>
            <title>{titleText}</title>
            <line
              x1={ax}
              y1={lineTop}
              x2={ax}
              y2={H - PAD.b}
              className={lineCls}
              strokeWidth="1.5"
              strokeDasharray="3 3"
            />
            <polygon
              points={`${ax},${H - PAD.b - 4} ${ax + 4},${H - PAD.b} ${ax},${H - PAD.b + 4} ${ax - 4},${H - PAD.b}`}
              className={dotCls}
            />
            {lane != null && (
              <text
                x={tx}
                y={textY}
                textAnchor={anchor}
                className={textCls}
                fontSize="12"
                fontWeight="600"
              >
                {display}
              </text>
            )}
          </g>
        );
      })}
      <line x1={PAD.l} y1={H - PAD.b} x2={W - PAD.r} y2={H - PAD.b} className="stroke-border" />
      {(!singlePoint || refLow != null || refHigh != null) && (
        <>
          <text x={PAD.l - 5} y={y(vMax - pad) + 4} textAnchor="end" className="fill-muted-foreground" fontSize="12">{fmtVal(vMax - pad)}</text>
          <text x={PAD.l - 5} y={y(vMin + pad) + 4} textAnchor="end" className="fill-muted-foreground" fontSize="12">{fmtVal(vMin + pad)}</text>
        </>
      )}
      {tickDates.map(({ d, px, anchor }) => (
        <g key={d}>
          {!singleTime && <line x1={px} y1={H - PAD.b} x2={px} y2={H - PAD.b + 4} className="stroke-border" />}
          {visibleDateSet.has(d) && (
            <text x={px} y={H - 5} textAnchor={anchor} className="fill-muted-foreground" fontSize="12">{shortDate(d)}</text>
          )}
        </g>
      ))}
      {goal != null && (
        <g>
          <line x1={PAD.l} y1={y(goal)} x2={W - PAD.r} y2={y(goal)} className="stroke-leaf" strokeWidth="1.5" strokeDasharray="4 4" />
          <text x={W - PAD.r} y={y(goal) - 5} textAnchor="end" className="fill-leaf" fontSize="12" fontWeight="600">
            {`${goalLabel ?? 'Goal'} ${fmtVal(goal)}`}
          </text>
        </g>
      )}
      {points.length > 1 && (
        <path d={path} fill="none" className="stroke-primary" strokeWidth="2" strokeLinejoin="round" />
      )}
      {singlePoint && (
        <text
          x={x(toTime(points[0].date))}
          y={Math.max(topPad + 12, y(points[0].value) - 12)}
          textAnchor="middle"
          className="fill-foreground"
          fontSize="14"
          fontWeight="600"
        >
          {fmtVal(points[0].value)}
        </text>
      )}
      {points.map((p, idx) => {
        const cx = x(toTime(p.date));
        const cy = y(p.value);
        const isSelected = selectedIndex === idx;
        const label = `${p.date}: ${fmtVal(p.value)}${unit ? ` ${unit}` : ''}`;
        if (onSelectPoint) {
          return (
            <g key={`${p.date}-${p.value}-${idx}`}>
              <circle
                cx={cx}
                cy={cy}
                r={14}
                fill="transparent"
                role="button"
                tabIndex={0}
                aria-label={label}
                aria-pressed={isSelected}
                onClick={() => onSelectPoint(idx)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    onSelectPoint(idx);
                  }
                }}
                className="cursor-pointer focus:outline-none focus-visible:stroke-primary focus-visible:stroke-2"
              />
              {isSelected && <circle cx={cx} cy={cy} r={8} className="fill-primary/20 pointer-events-none" />}
              <circle cx={cx} cy={cy} r={isSelected ? 5.5 : singlePoint ? 5 : 3.5} className="fill-primary pointer-events-none">
                <title>{label}</title>
              </circle>
            </g>
          );
        }
        return (
          <circle key={`${p.date}-${p.value}-${idx}`} cx={cx} cy={cy} r={singlePoint ? 5 : 3} className="fill-primary">
            <title>{label}</title>
          </circle>
        );
      })}
    </svg>
  );
};
