import { describe, expect, it } from 'vitest';
import type { Habit, HabitLog } from '@/types';
import {
  buildRestockShoppingInput,
  buildRoutineStepSnapshot,
  completeAllRoutineStepsSnapshot,
  dayOfUse,
  moveStep,
  parseProduct,
  PERSONAL_CARE_DEPARTMENT,
  productExpiryState,
  productStatus,
  productsOnDate,
  resolveRoutineHabit,
  routineCandidates,
  routineHabitTime,
  routineSteps,
  summarizeRoutineLog,
  todayRoutineSnapshot,
  toggleRoutineStepSnapshot,
  weekDates,
  zoneCounts,
  type SkinProduct,
} from './skincare';

const product = (over: Partial<SkinProduct>): SkinProduct => ({
  id: 'p', title: 'P', details: '', category: 'other', concentration: '', routine_times: [], zones: [],
  entry_date: null, end_date: null, paused_at: null, morning_position: null, evening_position: null, ...over,
});

const habit = (over: Partial<Habit>): Habit => ({
  id: 'h', user_id: 'u1', name: 'Habit', type: 'custom', goal: 1, unit: 'veces', active: true, ...over,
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
    const paused = [product({ id: 'c', entry_date: '2026-11-03', paused_at: '2026-11-20' })];
    expect(productsOnDate(paused, '2026-11-19')).toHaveLength(1);
    expect(productsOnDate(paused, '2026-11-20')).toEqual([]);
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

  it('parses vanity fields defensively and distinguishes opened_at from entry_date', () => {
    const p = parseProduct({
      id: 'p1',
      title: 'Retinol',
      brand: 'CeraVe',
      entry_date: '2026-11-01',
      opened_at: '2026-11-05',
      expires_at: '2027-05-01',
      frequency: 'alternate',
      remaining_amount: 'low',
      rating: 4.6,
      custom_icon: 'nightlight',
    });
    expect(p.brand).toBe('CeraVe');
    expect(p.entry_date).toBe('2026-11-01');
    expect(p.opened_at).toBe('2026-11-05');
    expect(p.expires_at).toBe('2027-05-01');
    expect(p.frequency).toBe('alternate');
    expect(p.remaining_amount).toBe('low');
    expect(p.rating).toBe(5);
    expect(p.custom_icon).toBe('nightlight');

    const bad = parseProduct({ id: 'p2', title: 'X', remaining_amount: 'half', rating: 9, opened_at: 'invalid' });
    expect(bad.remaining_amount).toBe('');
    expect(bad.rating).toBeNull();
    expect(bad.opened_at).toBeNull();
  });

  it('resolves routine habits by persistent ID even when renamed or language changes', () => {
    const renamed = habit({
      id: 'h-am',
      name: 'Mi cuidado facial matinal',
      linked_activity_type: 'skincare',
      linked_activity_id: 'morning',
    });
    const res = resolveRoutineHabit([renamed], 'morning');
    expect(res.habit?.id).toBe('h-am');
    expect(res.needsLinkMigration).toBe(false);
    expect(res.ambiguousCandidates).toEqual([]);
  });

  it('migrates only unambiguous legacy matches and surfaces ambiguous candidates', () => {
    const legacyEs = habit({ id: 'h-es', name: 'Rutina de piel de mañana' });
    const legacyEn = habit({ id: 'h-en', name: 'Morning skincare' });

    const single = resolveRoutineHabit([legacyEs], 'morning');
    expect(single.habit?.id).toBe('h-es');
    expect(single.needsLinkMigration).toBe(true);

    const both = resolveRoutineHabit([legacyEs, legacyEn], 'morning');
    expect(both.habit).toBeNull();
    expect(both.ambiguousCandidates.map((h) => h.id)).toEqual(['h-es', 'h-en']);
  });

  it('keeps immutable daily step snapshots and tracks partial vs complete outcomes', () => {
    const steps = [
      product({ id: 'a', title: 'Limpiador' }),
      product({ id: 'b', title: 'Sérum' }),
      product({ id: 'c', title: 'Hidratante' }),
      product({ id: 'd', title: 'SPF' }),
    ];
    let snap = buildRoutineStepSnapshot(steps);
    let outcome = toggleRoutineStepSnapshot(snap, 'a');
    outcome = toggleRoutineStepSnapshot(outcome.steps, 'b');
    expect(outcome.doneCount).toBe(2);
    expect(outcome.totalCount).toBe(4);
    expect(outcome.completed).toBe(false);
    expect(outcome.status).toBe('partial');

    // Reordering, pausing or ending a product later must not rewrite the saved snapshot.
    const changedProducts = [product({ id: 'z', title: 'Nuevo' })];
    const preserved = buildRoutineStepSnapshot(changedProducts, outcome.steps);
    expect(preserved.map((s) => s.id)).toEqual(['a', 'b', 'c', 'd']);

    const doneAll = completeAllRoutineStepsSnapshot(preserved);
    expect(doneAll.doneCount).toBe(4);
    expect(doneAll.completed).toBe(true);
    expect(doneAll.status).toBe('done');
  });

  it('lets today follow the routine without losing what was already done', () => {
    const saved = [{ id: 'a', label: 'A', done: true }, { id: 'b', label: 'B', done: false }, { id: 'c', label: 'C', done: true }];
    const now = [product({ id: 'n', title: 'Nuevo' }), product({ id: 'a', title: 'A' })];
    expect(todayRoutineSnapshot(now, saved)).toEqual([
      { id: 'n', label: 'Nuevo', done: false },
      { id: 'a', label: 'A', done: true },
      { id: 'c', label: 'C', done: true },
    ]);
  });

  it('does not turn legacy completed routine logs into per-product claims', () => {
    const legacyLog: HabitLog = {
      id: 'l1', user_id: 'u1', habit_id: 'h1', date: '2026-12-01', value: 1, completed: true,
    };
    expect(summarizeRoutineLog(legacyLog)).toEqual({
      mode: 'legacy', doneCount: 0, totalCount: 0, completed: true, status: 'done',
    });
  });

  it('evaluates declared expiry state relative to today', () => {
    expect(productExpiryState(null, '2026-12-21')).toBe('none');
    expect(productExpiryState('2026-12-20', '2026-12-21')).toBe('expired');
    expect(productExpiryState('2027-01-10', '2026-12-21')).toBe('soon');
    expect(productExpiryState('2027-06-01', '2026-12-21')).toBe('ok');
  });

  it('builds a private personal-care restock line excluded from shared lists', () => {
    const item = buildRestockShoppingInput({ id: 'p1', title: 'Niacinamida', brand: 'TO', concentration: '10%' }, '2026-12-21');
    expect(item).toMatchObject({
      weekStart: '2026-12-21',
      label: 'TO Niacinamida 10%',
      source: 'restock',
      department: PERSONAL_CARE_DEPARTMENT,
      isPrivate: true,
      extraPurchase: true,
      recipeRef: 'skincare:p1',
    });
  });
});
