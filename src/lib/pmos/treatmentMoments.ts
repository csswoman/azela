import type { TreatmentAnchor } from './treatmentComparison';

/** Changes that started on the same day. They are compared together: their effects cannot be told apart. */
export interface TreatmentMoment {
  /** Anchor used for the comparison; its windows are the ones shown. */
  anchor: TreatmentAnchor;
  changes: TreatmentAnchor[];
  date: string;
}

/** Newest first. A medication or dose stands for the day before a care product, because its window can end earlier. */
export function groupMoments(anchors: TreatmentAnchor[]): TreatmentMoment[] {
  const byDate = new Map<string, TreatmentAnchor[]>();
  for (const a of anchors) byDate.set(a.date, [...(byDate.get(a.date) ?? []), a]);
  return [...byDate.entries()]
    .sort(([a], [b]) => b.localeCompare(a))
    .map(([date, changes]) => ({ date, changes, anchor: changes.find((c) => c.kind !== 'care') ?? changes[0] }));
}
