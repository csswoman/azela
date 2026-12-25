import { describe, expect, it } from 'vitest';
import type { TreatmentAnchor } from '@/lib/pmos/treatmentComparison';
import { buildMoments } from './healthMoments';

const anchor = (id: string, kind: TreatmentAnchor['kind'], date: string): TreatmentAnchor => ({ id, sourceId: id, kind, label: `${id} · x`, date });

describe('buildMoments', () => {
  it('groups what started the same day and orders everything by date', () => {
    const moments = buildMoments(
      [anchor('care:1', 'care', '2026-12-03'), anchor('care:2', 'care', '2026-12-03'), anchor('dose:1', 'dose', '2026-12-10')],
      [{ id: 'v', date: '2026-12-05', specialty: 'Ginecología' }, { id: 'w', date: '2026-12-05', specialty: null }],
      ['2026-12-05', '2026-12-05T10:00:00Z'],
    );
    expect(moments.map((m) => [m.id, m.kind, m.items.length, m.anchorId])).toEqual([
      ['treatment:2026-12-03', 'care', 2, 'care:1'],
      ['labs:2026-12-05', 'labs', 0, null],
      ['visit:v', 'visit', 1, null],
      ['visit:w', 'visit', 0, null],
      ['treatment:2026-12-10', 'dose', 1, 'dose:1'],
    ]);
    expect(moments[0].items[0].label).toBe('care:1 x');
  });
  it('tells apart a mix of care and medication from medication alone', () => {
    const kinds = (list: TreatmentAnchor['kind'][]) => buildMoments(list.map((k, i) => anchor(`a${i}`, k, '2026-12-03')), [], [])[0].kind;
    expect(kinds(['care', 'medication'])).toBe('mixed');
    expect(kinds(['dose', 'medication'])).toBe('medication');
  });
});
