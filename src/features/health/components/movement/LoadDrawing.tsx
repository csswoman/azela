import React from 'react';
import type { LoadType } from '@/lib/exercise/oneRepMax';

const BARS = { kg: [20, 15, 10, 5], lb: [45, 35, 25, 15] } as const;
const PLATES = { kg: [20, 15, 10, 5, 2.5, 1.25], lb: [45, 35, 25, 10, 5, 2.5] } as const;
const PLATE_LOOK = [
  { h: 104, w: 17, fill: 'fill-rosa' },
  { h: 96, w: 15, fill: 'fill-lila' },
  { h: 86, w: 13, fill: 'fill-agua' },
  { h: 68, w: 11, fill: 'fill-verde' },
  { h: 52, w: 9, fill: 'fill-durazno' },
  { h: 40, w: 8, fill: 'fill-muted-foreground' },
];

/** The heaviest bar that fits the load, and the plates that go on each side. */
export function platesFor(load: number, unit: 'kg' | 'lb'): { bar: number; plates: number[] } {
  const bar = BARS[unit].find((b) => b <= load + 0.01) ?? 0;
  const plates: number[] = [];
  let left = bar ? (load - bar) / 2 : 0;
  for (const p of PLATES[unit]) while (left >= p - 0.01 && plates.length < 8) { plates.push(p); left -= p; }
  return { bar, plates };
}

/** What to load, drawn: a bar with its plates, a dumbbell, or a machine stack with its pin. */
export const LoadDrawing: React.FC<{ equipment: LoadType; kg: number; unit?: 'kg' | 'lb'; className?: string }> = ({ equipment, kg: load, unit = 'kg', className = 'w-full' }) => {
  const inKg = unit === 'kg' ? load : load / 2.2;
  let body: React.ReactNode;
  if (equipment === 'barbell') {
    let x = 0;
    const discs = platesFor(load, unit).plates.map((p) => {
      const look = PLATE_LOOK[(PLATES[unit] as readonly number[]).indexOf(p)];
      const at = x;
      x += look.w + 3;
      return { ...look, at };
    });
    body = (
      <>
        <rect x="14" y="57" width="372" height="6" rx="3" className="fill-muted-foreground" />
        <rect x="106" y="52" width="6" height="16" rx="3" className="fill-muted-foreground" />
        <rect x="288" y="52" width="6" height="16" rx="3" className="fill-muted-foreground" />
        {discs.map((d, i) => (
          <React.Fragment key={i}>
            <rect x={297 + d.at} y={60 - d.h / 2} width={d.w} height={d.h} rx="5" className={d.fill} />
            <rect x={103 - d.at - d.w} y={60 - d.h / 2} width={d.w} height={d.h} rx="5" className={d.fill} />
          </React.Fragment>
        ))}
      </>
    );
  } else if (equipment === 'dumbbell') {
    const k = Math.min(1, inKg / 20);
    const h = 44 + k * 58;
    const inner = 28 + k * 10;
    const outer = 16 + k * 8;
    body = (
      <>
        <rect x="150" y="54" width="100" height="12" rx="6" className="fill-muted-foreground" />
        <rect x={150 - inner} y={60 - h / 2} width={inner} height={h} rx="9" className="fill-rosa" />
        <rect x="250" y={60 - h / 2} width={inner} height={h} rx="9" className="fill-rosa" />
        <rect x={148 - inner - outer} y={60 - h * 0.36} width={outer} height={h * 0.72} rx="7" className="fill-lila" />
        <rect x={252 + inner} y={60 - h * 0.36} width={outer} height={h * 0.72} rx="7" className="fill-lila" />
      </>
    );
  } else {
    const n = Math.max(1, Math.min(10, Math.round(inKg / 10)));
    body = (
      <>
        {Array.from({ length: 10 }, (_, i) => <rect key={i} x="130" y={6 + i * 11} width="140" height="8.5" rx="3" className={i < n ? 'fill-rosa' : 'fill-border'} />)}
        <circle cx="284" cy={10 + (n - 1) * 11} r="6" className="fill-foreground" />
      </>
    );
  }
  return <svg viewBox="0 0 400 122" aria-hidden className={className}>{body}</svg>;
};
