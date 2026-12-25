'use client';

import React, { useEffect, useRef, useState } from 'react';

export interface Curve {
  /** Position of each point across the chart, 0 to 1. */
  x: number[];
  y: number[];
  /** CSS color. */
  color: string;
  /** CSS color under the line. */
  fill?: string;
  dashed?: boolean;
  /** Marks every point instead of only the last one. */
  dots?: boolean;
  /** Text above some points. */
  labels?: { index: number; text: string }[];
}

interface CurveChartProps {
  /** What the chart shows, for screen readers. */
  label: string;
  curves: Curve[];
  min: number;
  max: number;
  /** Values written on the left. Leave empty to show the shape without numbers. */
  ticks?: { value: number; text: string }[];
  /** Words under the chart; `at` goes from 0 to 1. */
  marks: { at: number; text: string }[];
  /** Horizontal dotted references, e.g. a goal. */
  lines?: { value: number; text: string }[];
  /** Lines of text for the reading at a point of the first curve. */
  read: (index: number) => string[];
  className?: string;
}

const TOP = 26;
const BOTTOM = 28;
const RIGHT = 14;

/** Line chart that reads the closest point with the pointer, a finger or the arrow keys. */
export const CurveChart: React.FC<CurveChartProps> = ({ label, curves, min, max, ticks = [], marks, lines = [], read, className = 'h-52' }) => {
  const ref = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ w: 0, h: 0 });
  const [at, setAt] = useState<number | null>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const measure = () => setSize({ w: el.clientWidth, h: el.clientHeight });
    measure();
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const { w, h } = size;
  const left = ticks.length ? 14 + Math.max(...ticks.map((t) => t.text.length)) * 7.5 : 8;
  const X = (v: number) => left + (w - left - RIGHT) * v;
  const Y = (v: number) => TOP + (h - TOP - BOTTOM) * (1 - (v - min) / (max - min || 1));
  const xs = curves[0]?.x ?? [];
  const last = xs.length - 1;
  const index = at == null ? null : Math.min(at, last);

  const readPointer = (e: React.PointerEvent<HTMLDivElement>) => {
    const px = e.clientX - e.currentTarget.getBoundingClientRect().left;
    let best = 0;
    xs.forEach((v, i) => { if (Math.abs(X(v) - px) < Math.abs(X(xs[best]) - px)) best = i; });
    setAt(best);
  };
  const onKeyDown = (e: React.KeyboardEvent) => {
    const step = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1 }[e.key];
    if (e.key === 'Escape') setAt(null);
    if (!step) return;
    e.preventDefault();
    setAt(index == null ? last : Math.max(0, Math.min(last, index + step)));
  };

  if (last < 0) return null;
  const tip = index == null ? null : read(index);

  return (
    <div
      ref={ref}
      role="slider"
      tabIndex={0}
      aria-label={label}
      aria-valuemin={1}
      aria-valuemax={last + 1}
      aria-valuenow={(index ?? last) + 1}
      aria-valuetext={read(index ?? last).join(', ')}
      onPointerDown={readPointer}
      onPointerMove={(e) => { if (e.pointerType === 'mouse' || e.buttons) readPointer(e); }}
      onPointerLeave={() => setAt(null)}
      onBlur={() => setAt(null)}
      onKeyDown={onKeyDown}
      className={`relative w-full touch-pan-y rounded-2xl focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-primary ${className}`}
    >
      {w > 0 && (
        <svg aria-hidden="true" className="absolute inset-0 size-full overflow-visible text-[13px]">
          {ticks.map((t) => (
            <text key={t.value} x={0} y={Y(t.value) + 4} className="fill-muted-foreground tabular-nums">{t.text}</text>
          ))}
          {marks.map((m) => (
            <text key={`${m.at}-${m.text}`} x={X(m.at)} y={h - 4} textAnchor={m.at < 0.04 ? 'start' : m.at > 0.96 ? 'end' : 'middle'} className="fill-muted-foreground">{m.text}</text>
          ))}
          {curves.map((c, k) => {
            const points = c.y.map((v, i) => [X(c.x[i]), Y(v)] as const);
            if (!points.length) return null;
            const end = points[points.length - 1];
            const d = `M${points.map((p) => `${p[0].toFixed(1)} ${p[1].toFixed(1)}`).join('L')}`;
            return (
              <g key={k}>
                {c.fill && points.length > 1 && <path d={`${d}L${end[0]} ${h - BOTTOM}L${points[0][0]} ${h - BOTTOM}Z`} fill={c.fill} />}
                <path d={d} fill="none" stroke={c.color} strokeWidth={c.dashed ? 2 : 3} strokeLinejoin="round" strokeLinecap="round" strokeDasharray={c.dashed ? '2 6' : undefined} />
                {(c.dots ? points : [end]).map((p, i) => (
                  <circle key={i} cx={p[0]} cy={p[1]} r={c.dots ? 7 : c.dashed ? 4 : 6} fill={c.color} stroke="var(--card)" strokeWidth={c.dots ? 3 : 2} />
                ))}
              </g>
            );
          })}
          {lines.map((l) => (
            <g key={l.text}>
              <path d={`M${left} ${Y(l.value)}H${w - RIGHT}`} stroke="var(--verde)" strokeWidth="2" strokeDasharray="1 7" strokeLinecap="round" />
              <text x={left + 4} y={Y(l.value) - 8} className="fill-verde-ink font-semibold">{l.text}</text>
            </g>
          ))}
          {curves.flatMap((c, k) => (c.labels ?? []).map((l) => {
            const x = X(c.x[l.index]);
            const anchor = x > w - 48 ? 'end' : x < left + 24 ? 'start' : 'middle';
            return <text key={`${k}-${l.index}`} x={anchor === 'end' ? Math.min(x + 8, w) : anchor === 'start' ? x - 6 : x} y={Y(c.y[l.index]) - 14} textAnchor={anchor} className="fill-foreground font-semibold tabular-nums">{l.text}</text>;
          }))}
          {index != null && <path d={`M${X(xs[index])} ${TOP}V${h - BOTTOM}`} stroke="var(--muted-foreground)" strokeWidth="1" />}
        </svg>
      )}
      {tip && index != null && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-1.5 z-10 rounded-xl bg-foreground px-2.5 py-1.5 text-[13px] leading-snug text-background whitespace-nowrap tabular-nums"
          style={{ left: X(xs[index]), transform: `translateX(-${Math.round(xs[index] * 100)}%)` }}
        >
          {tip.map((line, i) => <div key={i} className={i === 0 ? 'font-semibold' : undefined}>{line}</div>)}
        </div>
      )}
    </div>
  );
};

/** Three or four round steps that cover a value from zero. */
export function niceTicks(value: number): number[] {
  const top = Math.max(value, 1);
  const power = 10 ** Math.floor(Math.log10(top / 4));
  const step = ([1, 2, 2.5, 5, 10].find((k) => k * power >= top / 4) ?? 10) * power;
  return Array.from({ length: Math.ceil(top / step) + 1 }, (_, i) => i * step);
}
