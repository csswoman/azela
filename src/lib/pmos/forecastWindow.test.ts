import { describe, expect, it } from 'vitest';
import { forecastWindow } from './forecastWindow';

const d = (day: number) => new Date(2026, 11, day);

describe('forecastWindow', () => {
  it('counts the days until the range starts', () => {
    const w = forecastWindow(d(10), d(14), d(7));
    expect(w.position).toBe('before');
    expect(w.daysUntil).toBe(3);
    expect(w.days.filter((x) => x.state === 'today')).toHaveLength(1);
  });
  it('marks past and coming days inside the range', () => {
    const w = forecastWindow(d(10), d(14), d(12));
    expect(w.position).toBe('inside');
    expect(w.days.map((x) => x.state)).toEqual(['past', 'past', 'today', 'ahead', 'ahead']);
  });
  it('still shows today once the range is over', () => {
    const w = forecastWindow(d(10), d(14), d(20));
    expect(w.position).toBe('after');
    expect(w.days.at(-1)).toEqual({ iso: '2026-12-20', state: 'today' });
  });
});
