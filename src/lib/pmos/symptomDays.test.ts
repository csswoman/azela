import { describe, expect, it } from 'vitest';
import { symptomDays } from './symptomDays';

const entry = (date: string, acne: number) => ({ date, symptom_scores: { acne } } as unknown as Parameters<typeof symptomDays>[0][number]);

describe('symptomDays', () => {
  it('gives one cell per day, oldest first, and tells no record from none', () => {
    const [row] = symptomDays([entry('2026-12-25', 2), entry('2026-12-24', 0)], ['acne'], '2026-12-25');
    expect(row.cells).toHaveLength(30);
    expect(row.cells.at(-1)).toEqual({ date: '2026-12-25', score: 2 });
    expect(row.cells.at(-2)?.score).toBe(0);
    expect(row.cells.at(-3)?.score).toBeNull();
    expect(row.severity).toEqual([0, 1, 0]);
    expect(row.days).toBe(1);
  });
  it('compares with the window before only when something was logged in it', () => {
    expect(symptomDays([entry('2026-12-25', 1)], ['acne'], '2026-12-25')[0].delta).toBeNull();
    const rows = symptomDays([entry('2026-12-25', 1), entry('2026-11-20', 1), entry('2026-11-19', 3)], ['acne'], '2026-12-25');
    expect(rows[0].delta).toBe(-1);
  });
});
