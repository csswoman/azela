import { groupMoments } from '@/lib/pmos/treatmentMoments';
import type { TreatmentAnchor } from '@/lib/pmos/treatmentComparison';

export type MomentItemKind = 'medication' | 'dose' | 'care' | 'labs' | 'visit';
/** 'mixed': different kinds of treatment started the same day. */
export type MomentKind = MomentItemKind | 'mixed';

export interface HealthMoment {
  id: string;
  date: string;
  kind: MomentKind;
  items: { id: string; kind: MomentItemKind; label: string }[];
  /** Change to compare before and after; visits and labs have none. */
  anchorId: string | null;
}

/**
 * Everything on the timeline, oldest first. Treatments that started the same day are one moment,
 * because their effects cannot be told apart; labs of a day are one, and each visit is its own.
 */
export function buildMoments(anchors: TreatmentAnchor[], visits: { id: string; date: string; specialty: string | null }[], labDates: string[]): HealthMoment[] {
  const treatments = groupMoments(anchors).map<HealthMoment>(({ anchor, changes, date }) => {
    const kinds = new Set(changes.map((c) => c.kind));
    return {
      id: `treatment:${date}`, date, anchorId: anchor.id,
      kind: kinds.size === 1 ? anchor.kind : kinds.has('care') ? 'mixed' : 'medication',
      items: changes.map((c) => ({ id: c.id, kind: c.kind, label: c.label.replace(' · ', ' ') })),
    };
  });
  const labs = [...new Set(labDates.map((d) => d.slice(0, 10)))].map<HealthMoment>((date) => ({ id: `labs:${date}`, date, kind: 'labs', items: [], anchorId: null }));
  const appointments = visits.map<HealthMoment>((v) => ({
    id: `visit:${v.id}`, date: v.date.slice(0, 10), kind: 'visit', anchorId: null,
    items: v.specialty ? [{ id: `visit:${v.id}`, kind: 'visit', label: v.specialty }] : [],
  }));
  return [...treatments, ...labs, ...appointments].sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id));
}
