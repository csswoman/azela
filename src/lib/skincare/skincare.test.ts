import { describe, expect, it } from 'vitest';
import {
  dayOfUse, moveStep, parseProduct, productStatus, productsOnDate, routineCandidates, routineHabitTime,
  routineSteps, weekDates, zoneCounts, type SkinProduct,
} from './skincare';

const product = (over: Partial<SkinProduct>): SkinProduct => ({
  id: 'p', title: 'P', details: '', category: 'other', concentration: '', routine_times: [], zones: [],
  entry_date: null, end_date: null, paused_at: null, morning_position: null, evening_position: null, ...over,
});

describe('skincare helpers', () => {
  it('parses rows defensively', () => {
    const p = parseProduct({ id: 1, title: 'Niacinamida', category: 'bogus', routine_times: ['morning', 'noon', 'morning'], zones: ['face', 'knee'], entry_date: '2026-11-03', paused_at: 'x' });
    expect(p).toMatchObject({ id: '1', category: 'other', routine_times: ['morning'], zones: ['face'], entry_date: '2026-11-03', paused_at: null });
  });

  it('counts the start date as day 1', () => {
    const p = product({ entry_date: '2026-11-01' });
    expect(dayOfUse(p, '2026-11-01')).toBe(1);
    expect(dayOfUse(p, '2026-11-29')).toBe(29);
    expect(dayOfUse(p, '2026-10-31')).toBeNull();
    expect(dayOfUse(product({}), '2026-11-29')).toBeNull();
  });

  it('derives status', () => {
    expect(productStatus(product({ paused_at: '2026-11-20' }), '2026-11-29')).toBe('paused');
    expect(productStatus(product({ end_date: '2026-11-01', entry_date: '2026-10-01' }), '2026-11-29')).toBe('ended');
    expect(productStatus(product({ entry_date: '2026-12-10' }), '2026-11-29')).toBe('upcoming');
    expect(productStatus(product({}), '2026-11-29')).toBe('active');
  });

  it('orders routine steps and lists candidates', () => {
    const a = product({ id: 'a', title: 'A', routine_times: ['morning'], morning_position: 1 });
    const b = product({ id: 'b', title: 'B', routine_times: ['morning'], morning_position: 0 });
    const c = product({ id: 'c', title: 'C', routine_times: ['morning'] });
    const paused = product({ id: 'd', routine_times: ['morning'], paused_at: '2026-11-01' });
    const free = product({ id: 'e', routine_times: ['evening'] });
    const list = [a, b, c, paused, free];
    expect(routineSteps(list, 'morning', '2026-11-29').map((p) => p.id)).toEqual(['b', 'a', 'c']);
    expect(routineCandidates(list, 'morning', '2026-11-29').map((p) => p.id)).toEqual(['e']);
  });

  it('moves a step and returns only changed positions', () => {
    const steps = [product({ id: 'a', morning_position: 0 }), product({ id: 'b', morning_position: 1 }), product({ id: 'c' })];
    expect(moveStep(steps, 1, -1, 'morning')).toEqual([{ id: 'b', position: 0 }, { id: 'a', position: 1 }, { id: 'c', position: 2 }]);
    expect(moveStep(steps, 0, -1, 'morning')).toEqual([]);
  });

  it('counts zones of products not ended', () => {
    const counts = zoneCounts([product({ zones: ['face', 'neck'] }), product({ zones: ['face'], end_date: '2026-01-01', entry_date: '2025-12-01' })], '2026-11-29');
    expect(counts.face).toBe(1);
    expect(counts.neck).toBe(1);
  });

  it('finds products in use on a date', () => {
    const list = [product({ id: 'a', entry_date: '2026-11-03' }), product({ id: 'b', entry_date: '2026-10-01', end_date: '2026-10-30' })];
    expect(productsOnDate(list, '2026-11-29').map((p) => p.id)).toEqual(['a']);
    expect(productsOnDate(list, '2026-11-01')).toEqual([]);
  });

  it('builds a Monday-first week', () => {
    expect(weekDates('2026-11-29')).toEqual(['2026-11-23', '2026-11-24', '2026-11-25', '2026-11-26', '2026-11-27', '2026-11-28', '2026-11-29']);
    expect(weekDates('2026-11-23')[0]).toBe('2026-11-23');
  });

  it('recognises routine habits in both languages', () => {
    expect(routineHabitTime('Rutina de piel de mañana')).toBe('morning');
    expect(routineHabitTime('Evening skincare')).toBe('evening');
    expect(routineHabitTime('Agua')).toBeNull();
  });
});
