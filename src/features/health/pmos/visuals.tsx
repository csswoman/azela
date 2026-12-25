'use client';
import React from 'react';
import { arcPath, arcPoint, gaugeDomain, gaugeFraction } from '@/lib/pmos/gauge';

/** Drawn pieces shared by the PMOS tabs: tinted tones, line chart, gauge, day grid and check-up shapes. */

export type Tone = 'rosa' | 'durazno' | 'lila' | 'verde' | 'agua';
export const TONES: Record<Tone, { soft: string; ink: string; solid: string; stroke: string; color: string; inkColor: string; softColor: string }> = {
  rosa: { soft: 'bg-rosa-soft', ink: 'text-vino', solid: 'bg-rosa', stroke: 'stroke-rosa', color: 'var(--rosa)', inkColor: 'var(--vino)', softColor: 'var(--rosa-soft)' },
  durazno: { soft: 'bg-durazno-soft', ink: 'text-durazno-ink', solid: 'bg-durazno', stroke: 'stroke-durazno', color: 'var(--durazno)', inkColor: 'var(--durazno-ink)', softColor: 'var(--durazno-soft)' },
  lila: { soft: 'bg-lila-soft', ink: 'text-lila-ink', solid: 'bg-lila', stroke: 'stroke-lila', color: 'var(--lila)', inkColor: 'var(--lila-ink)', softColor: 'var(--lila-soft)' },
  verde: { soft: 'bg-verde-soft', ink: 'text-verde-ink', solid: 'bg-verde', stroke: 'stroke-verde', color: 'var(--verde)', inkColor: 'var(--verde-ink)', softColor: 'var(--verde-soft)' },
  agua: { soft: 'bg-agua-soft', ink: 'text-agua-ink', solid: 'bg-agua', stroke: 'stroke-agua', color: 'var(--agua)', inkColor: 'var(--agua-ink)', softColor: 'var(--agua-soft)' },
};

/* ---------------- Line chart ---------------- */

export interface ChartPoint {
  /** Horizontal position, 0 to 1. */
  x: number;
  y: number;
  /** Full reading for screen readers. */
  label: string;
  /** Value over the point. */
  text?: string;
  /** Keep the value in view; otherwise it shows on hover, focus or when selected. */
  show?: boolean;
  /** Hollow point: still in progress. */
  open?: boolean;
  /** Its own color instead of the line's. */
  tone?: Tone;
}
export interface ChartSeries { id: string; tone: Tone; points: ChartPoint[]; filled?: boolean; dashed?: boolean;
  /** The last point is still in progress: its stretch is dotted and left out of the fill. */
  openEnd?: boolean }

interface PointChartProps {
  label: string;
  min: number;
  max: number;
  height?: number;
  series: ChartSeries[];
  /** Shaded band between two values, with its name inside. */
  band?: { from: number; to: number; text: string };
  threshold?: { at: number; text: string };
  marks?: { id: string; x: number; text: string; tone: Tone }[];
  ticks?: number[];
  xLabels?: { x: number; text: string }[];
  selected?: number | number[] | null;
  onSelect?: (index: number) => void;
  className?: string;
}

/** Places dates from left to right, with a little room at both ends. A single date goes in the middle. */
export function dateScale(dates: string[]): (iso: string) => number {
  const at = (iso: string) => Date.parse(`${iso.slice(0, 10)}T00:00:00Z`);
  const times = dates.map(at);
  const from = Math.min(...times), span = Math.max(...times) - from;
  return (iso) => (span > 0 ? 0.05 + ((at(iso) - from) / span) * 0.9 : 0.5);
}
/** Vertical limits around the values and any reference line, never below zero. */
export function valueScale(values: (number | null | undefined)[]): { min: number; max: number } {
  const known = values.filter((v): v is number => v != null);
  if (!known.length) return { min: 0, max: 1 };
  const low = Math.min(...known), high = Math.max(...known);
  const room = (high - low || high || 1) * 0.15;
  return { min: Math.max(0, low - room), max: high + room };
}

/** Line chart whose points are buttons. With `onSelect`, choosing one reads it below the chart. */
export const PointChart: React.FC<PointChartProps> = ({ label, min, max, height = 170, series, band, threshold, marks = [], ticks = [], xLabels = [], selected, onSelect, className = '' }) => {
  const y = (v: number) => (1 - (v - min) / (max - min || 1)) * 100;
  return (
    <div role="group" aria-label={label} className={`relative ${ticks.length ? 'ml-8' : 'mx-2'} ${marks.length ? 'mt-10' : 'mt-7'} ${className}`}>
      <div className="relative" style={{ height }}>
        {band && (
          <div className="absolute -left-1.5 right-0 rounded-xl bg-verde-soft-alt" style={{ top: `${y(Math.min(band.to, max))}%`, bottom: `${100 - y(Math.max(band.from, min))}%` }} />
        )}
        {threshold && (
          <div className="absolute inset-x-0 border-t-2 border-dashed border-durazno" style={{ top: `${y(threshold.at)}%` }}>
            <span className="absolute right-0 bottom-1 text-[13px] text-durazno-ink whitespace-nowrap">{threshold.text}</span>
          </div>
        )}
        {marks.map((m) => (
          <div key={m.id} className="absolute -top-1.5 bottom-0 border-l-2 border-dotted" style={{ left: `${m.x * 100}%`, borderColor: TONES[m.tone].color }}>
            {m.text && <span className={`absolute -top-5 text-[13px] font-semibold whitespace-nowrap max-w-[11rem] truncate ${TONES[m.tone].ink}`}
              style={{ left: 0, transform: `translateX(${-Math.round(m.x * 100)}%)` }}>{m.text}</span>}
          </div>
        ))}
        {ticks.map((t) => <span key={t} aria-hidden="true" className="absolute -left-8 -translate-y-1/2 text-[13px] text-muted-foreground tabular-nums" style={{ top: `${y(t)}%` }}>{t}</span>)}
        <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true" className="absolute inset-0 size-full overflow-visible" fill="none">
          {series.map((s) => {
            if (s.points.length < 2) return null;
            const solid = s.openEnd ? s.points.slice(0, -1) : s.points;
            const draw = (points: ChartPoint[]) => points.map((p) => `${p.x * 100} ${y(p.y)}`).join('L');
            const line = draw(solid);
            return (
              <g key={s.id}>
                {s.filled && solid.length > 1 && <path d={`M${solid[0].x * 100} 100L${line}L${solid.at(-1)!.x * 100} 100Z`} fill={TONES[s.tone].softColor} opacity={0.7} />}
                {s.openEnd && <path d={`M${draw(s.points.slice(-2))}`} vectorEffect="non-scaling-stroke" stroke={TONES[s.tone].color} strokeWidth={2.5} strokeLinecap="round" strokeDasharray="1 7" opacity={0.7} />}
                <path d={`M${line}`} vectorEffect="non-scaling-stroke" stroke={TONES[s.tone].color} strokeWidth={2.5} strokeLinejoin="round" strokeDasharray={s.dashed ? '7 5' : undefined} />
              </g>
            );
          })}
        </svg>
        {band && <span className="pointer-events-none absolute left-1.5 -translate-y-full pb-0.5 text-[13px] text-verde-ink whitespace-nowrap" style={{ top: `${y(Math.max(band.from, min))}%` }}>{band.text}</span>}
        {series.map((s) => s.points.map((p, i) => {
          const neighbours = [s.points[i - 1], s.points[i + 1]].flatMap((n) => (n ? [Math.abs(n.x - p.x)] : []));
          const on = !!onSelect && (Array.isArray(selected) ? selected.includes(i) : selected === i);
          const style: React.CSSProperties = {
            left: `${p.x * 100}%`, top: `${y(p.y)}%`,
            // Points close together share the room, so each one stays reachable.
            width: neighbours.length ? `clamp(14px, ${Math.min(...neighbours) * 100}%, 44px)` : 44,
          };
          const cls = 'group/pt absolute h-11 -translate-x-1/2 -translate-y-1/2 grid place-items-center z-[1] rounded-full focus-visible:outline-none';
          const body = (
            <>
              <span className={`absolute bottom-[34px] left-1/2 -translate-x-1/2 text-sm font-semibold whitespace-nowrap tabular-nums text-foreground transition-opacity ${p.show || on ? '' : 'opacity-0 group-hover/pt:opacity-100 group-focus-visible/pt:opacity-100'}`}>{p.text}</span>
              <span className={`rounded-full border-[3px] border-card box-content ${p.open ? 'size-3.5' : 'size-3'} group-focus-visible/pt:outline group-focus-visible/pt:outline-2 group-focus-visible/pt:outline-primary ${on ? 'outline outline-2 outline-offset-1 outline-foreground' : ''}`}
                style={p.open ? { background: 'var(--card)', boxShadow: `inset 0 0 0 4px ${TONES[p.tone ?? s.tone].color}` } : { background: TONES[p.tone ?? s.tone].color }} />
            </>
          );
          return onSelect
            ? <button key={`${s.id}-${i}`} type="button" aria-label={p.label} aria-pressed={on} onClick={() => onSelect(i)} className={`${cls} cursor-pointer`} style={style}>{body}</button>
            : <span key={`${s.id}-${i}`} role="img" tabIndex={0} aria-label={p.label} className={cls} style={style}>{body}</span>;
        }))}
      </div>
      {xLabels.length > 0 && (
        <div aria-hidden="true" className="relative h-5 mt-2 text-[13px] text-muted-foreground">
          {xLabels.map((l) => <span key={l.x} className="absolute whitespace-nowrap -translate-x-1/2" style={{ left: `${l.x * 100}%` }}>{l.text}</span>)}
        </div>
      )}
    </div>
  );
};

/* ---------------- Gauge ---------------- */

interface GaugeProps { value: number | null; low: number | null; high: number | null; off?: boolean }

const GaugeArcs: React.FC<GaugeProps & { r: number; cx: number; cy: number; width: number }> = ({ value, low, high, off, r, cx, cy, width }) => {
  const domain = gaugeDomain(low, high);
  const at = (v: number) => gaugeFraction(v, domain!);
  const dot = domain && value != null ? arcPoint(at(value), r, cx, cy) : null;
  return (
    <>
      <path d={arcPath(0, 1, r, cx, cy)} className="stroke-border-separator" strokeWidth={width} strokeLinecap="round" />
      {domain && (
        <path d={arcPath(low == null ? 0 : at(low), high == null ? 1 : at(high), r, cx, cy)} className="stroke-verde" strokeWidth={width}
          strokeLinecap={low == null || high == null ? 'round' : 'butt'} opacity={value == null ? 0.55 : 1} />
      )}
      {dot && <circle cx={dot.x} cy={dot.y} r={width * 0.78} className={`stroke-card ${off ? 'fill-durazno' : 'fill-foreground'}`} strokeWidth={width * 0.24} />}
    </>
  );
};

/** Small half-circle for a list row. */
export const MiniGauge: React.FC<GaugeProps> = (props) => (
  <svg viewBox="0 0 48 34" aria-hidden="true" fill="none" className="w-11 h-[34px] shrink-0"><GaugeArcs {...props} r={18} cx={24} cy={26} width={6} /></svg>
);

/** Large half-circle with the limits written on it and the value in the middle. */
export const Gauge: React.FC<GaugeProps & { format: (v: number) => string; children: React.ReactNode }> = ({ format, children, ...props }) => {
  const domain = gaugeDomain(props.low, props.high);
  const limit = (v: number | null, key: string) => {
    if (v == null || !domain) return null;
    const p = arcPoint(gaugeFraction(v, domain), 128, 150, 146);
    return <text key={key} x={p.x} y={p.y - 4} textAnchor="middle" className="fill-muted-foreground text-sm">{format(v)}</text>;
  };
  return (
    <div className="relative w-full max-w-[310px] mx-auto">
      <svg viewBox="0 0 300 168" aria-hidden="true" fill="none" className="block w-full overflow-visible">
        <GaugeArcs {...props} r={104} cx={150} cy={146} width={22} />
        {limit(props.low, 'low')}{limit(props.high, 'high')}
      </svg>
      <div className="absolute inset-x-0 bottom-0.5 flex flex-col items-center text-sm text-muted-foreground">{children}</div>
    </div>
  );
};

/* ---------------- Days ---------------- */

/** Dark mode turns vino into a light pink, so the strongest step is the brightest one there. */
const SEVERITY_FILL = ['var(--border-separator)', 'light-dark(#F7A8C2, color-mix(in srgb, #F28CAE 45%, #201A25))', 'var(--rosa)', 'light-dark(#A3164F, #FCE4EC)'];
export const SeverityDot: React.FC<{ level: number; className?: string }> = ({ level, className = '' }) => (
  <i aria-hidden="true" className={`block aspect-square rounded-full ${className}`} style={{ background: SEVERITY_FILL[level] }} />
);

/** One dot per day, coloured by intensity. */
export const DayDots: React.FC<{ scores: (number | null)[]; label: string }> = ({ scores, label }) => (
  <div role="img" aria-label={label} className="grid grid-cols-6 gap-1 mt-2 max-w-[120px] sm:max-w-[150px]">
    {scores.map((s, i) => <SeverityDot key={i} level={Math.max(0, Math.min(3, s ?? 0))} />)}
  </div>
);

/* ---------------- Check-up shapes ---------------- */

/** Test tube: full when the check-up is up to date. */
export const TestTube: React.FC<{ tone: Tone; full: boolean; className?: string }> = ({ tone, full, className = 'w-[58px] h-[104px]' }) => {
  const c = TONES[tone];
  return (
    <svg viewBox="0 0 58 104" aria-hidden="true" fill="none" className={className}>
      <path d="M17 14h24v66a12 12 0 0 1-24 0z" className="fill-card" />
      <path d={`M17 ${full ? 34 : 72}h24v${full ? 46 : 8}a12 12 0 0 1-24 0z`} fill={c.color} opacity={full ? 1 : 0.45} />
      <rect x="13" y="7" width="32" height="9" rx="4.5" fill={c.color} />
      <path d="M34 26h7M34 36h7M34 46h7M34 56h7" stroke={c.inkColor} strokeWidth="1.5" opacity=".5" />
    </svg>
  );
};

/** Blood pressure dial with its bulb. */
export const PressureDial: React.FC<{ tone: Tone; full: boolean; className?: string }> = ({ tone, full, className = 'w-[58px] h-[104px]' }) => {
  const c = TONES[tone];
  return (
    <svg viewBox="0 0 58 104" aria-hidden="true" fill="none" className={className}>
      <path d="M8 60a21 21 0 1 1 42 0" className="stroke-card" strokeWidth="9" strokeLinecap="round" />
      {full && <path d="M8 60a21 21 0 0 1 21-21" stroke={c.color} strokeWidth="9" strokeLinecap="round" />}
      <path d={`M29 60L${full ? '22 45' : '15 56'}`} stroke={c.inkColor} strokeWidth="3" strokeLinecap="round" />
      <circle cx="29" cy="60" r="4.5" fill={c.inkColor} />
      <path d="M29 72c0 8-12 6-12 14 0 7 8 8 12 8" stroke={c.color} strokeWidth="3" strokeLinecap="round" />
      <ellipse cx="35" cy="94" rx="8" ry="6" fill={c.color} />
    </svg>
  );
};
