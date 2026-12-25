/** Geometry of the half-circle gauge that places a result against its reference range. */

export interface GaugeDomain { min: number; max: number }

/**
 * Values at both ends of the gauge. The range takes the middle of the arc, with room on each
 * side. Null without a range: there is nothing to compare the value with.
 */
export function gaugeDomain(low: number | null | undefined, high: number | null | undefined): GaugeDomain | null {
  if (low != null && high != null) {
    const margin = (high - low) * 0.6;
    return { min: Math.max(0, low - margin), max: high + (margin || Math.max(1, high * 0.5)) };
  }
  if (high != null) return { min: 0, max: high * 1.7 || 1 };
  if (low != null) return { min: 0, max: low * 2 || 1 };
  return null;
}

/** Position along the arc, 0 (left end) to 1 (right end). Values outside stay at the ends. */
export function gaugeFraction(value: number, domain: GaugeDomain): number {
  const span = domain.max - domain.min;
  return span > 0 ? Math.min(1, Math.max(0, (value - domain.min) / span)) : 0;
}

/** Point of the upper half circle at a fraction of the way from left to right. */
export function arcPoint(fraction: number, r: number, cx: number, cy: number): { x: number; y: number } {
  const angle = Math.PI * (1 - Math.min(1, Math.max(0, fraction)));
  const round = (n: number) => Math.round(n * 100) / 100;
  return { x: round(cx + r * Math.cos(angle)), y: round(cy - r * Math.sin(angle)) };
}

/** SVG path of the arc between two fractions. */
export function arcPath(from: number, to: number, r: number, cx: number, cy: number): string {
  const a = arcPoint(from, r, cx, cy);
  const b = arcPoint(to, r, cx, cy);
  return `M${a.x} ${a.y}A${r} ${r} 0 0 1 ${b.x} ${b.y}`;
}
