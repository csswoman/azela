import { describe, expect, it } from 'vitest';
import type { TreatmentAnchor } from './treatmentComparison';
import { groupMoments } from './treatmentMoments';

const a = (id: string, date: string, kind: TreatmentAnchor['kind']) => ({ id, date, kind, label: id } as TreatmentAnchor);

describe('groupMoments', () => {
  it('groups changes of the same day, newest first', () => {
    const moments = groupMoments([a('old', '2026-10-01', 'medication'), a('cream', '2026-12-03', 'care'), a('soap', '2026-12-03', 'care')]);
    expect(moments.map((m) => m.changes.map((c) => c.id))).toEqual([['cream', 'soap'], ['old']]);
  });
  it('compares from the medication when a care product starts the same day', () => {
    expect(groupMoments([a('cream', '2026-12-03', 'care'), a('pill', '2026-12-03', 'medication')])[0].anchor.id).toBe('pill');
  });
});
