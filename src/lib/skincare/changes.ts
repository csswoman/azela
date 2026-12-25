/** "Changes" view of skincare: product starts and photos on one timeline, and the before/after pair. */
import { daysBetweenISO } from '@/lib/cycle/cycleEngine';
import type { PhotoArea, PhotoView } from '@/lib/photos/progress';
import type { RemainingAmount, SkinProduct } from './skincare';

export interface PhotoRef { id: string; date: string; area: PhotoArea; view?: PhotoView }

/** How full the bottle is drawn. Without a recorded amount it is drawn full. */
export const BOTTLE_LEVEL: Record<RemainingAmount, number> = { '': 1, full: 0.92, medium: 0.52, low: 0.2, empty: 0 };

export interface TimelineMoment<P extends PhotoRef> { date: string; products: SkinProduct[]; photos: P[] }

/** Groups product starts and photos by day, oldest first. */
export function timelineMoments<P extends PhotoRef>(products: SkinProduct[], photos: P[]): TimelineMoment<P>[] {
  const days = new Map<string, TimelineMoment<P>>();
  const at = (date: string) => {
    let day = days.get(date);
    if (!day) days.set(date, (day = { date, products: [], photos: [] }));
    return day;
  };
  for (const p of products) if (p.entry_date) at(p.entry_date).products.push(p);
  for (const f of photos) at(f.date).photos.push(f);
  return [...days.values()].sort((a, b) => a.date.localeCompare(b.date));
}

/**
 * Horizontal center of each moment, proportional to its date but at least `gap` apart
 * and `pad` away from the edges. `dates` come sorted; the line ends at `today` or later.
 */
export function timelinePositions(dates: string[], today: string, width: number, gap = 72, pad = 32): number[] {
  if (dates.length === 0) return [];
  if (dates.length === 1) return [width / 2];
  const start = dates[0];
  const last = dates[dates.length - 1];
  const span = Math.max(1, daysBetweenISO(start, last > today ? last : today));
  const min = Math.min(gap, (width - pad * 2) / (dates.length - 1));
  const out: number[] = new Array(dates.length);
  let limit = width - pad;
  for (let i = dates.length - 1; i >= 0; i--) {
    const wanted = (daysBetweenISO(start, dates[i]) / span) * width;
    out[i] = Math.max(pad + i * min, Math.min(limit, wanted));
    limit = out[i] - min;
  }
  return out;
}

const viewOf = (p: PhotoRef) => p.view ?? 'unspecified';
/** Only photos of the same area and angle can be compared. */
export const comparablePhotos = (a: PhotoRef, b: PhotoRef) => a.area === b.area && viewOf(a) === viewOf(b);

/** Before/after to show: the user's pick, or the newest photo with the oldest one that matches it. */
export function photoPair<P extends PhotoRef>(photos: P[], picked: string[] = []): P[] {
  const sorted = [...photos].sort((a, b) => a.date.localeCompare(b.date));
  const chosen = sorted.filter((p) => picked.includes(p.id));
  if (chosen.length > 0) return chosen;
  for (let i = sorted.length - 1; i > 0; i--) {
    const first = sorted.slice(0, i).find((p) => comparablePhotos(p, sorted[i]));
    if (first) return [first, sorted[i]];
  }
  return sorted.slice(-1);
}

/** Next pick after tapping a photo: at most two, dropping the one picked first. */
export function togglePick(current: string[], id: string): string[] {
  if (current.includes(id)) return current.length > 1 ? current.filter((x) => x !== id) : current;
  return [...current.slice(-1), id];
}
