import { describe, it, expect } from 'vitest';
import { buildExport, EXPORT_TABLES } from './export';

describe('buildExport', () => {
  it('keeps tables with rows, lists unreadable ones, drops empty ones', () => {
    const results: Record<string, unknown[] | null> = {};
    for (const t of EXPORT_TABLES) results[t] = [];
    results.periods = [{ id: 1 }];
    results.cycle_signs = null;
    const out = buildExport({ id: 'u1', email: 'a@b.c' }, results, new Date('2026-01-02T03:04:05Z'));
    expect(out.tables).toEqual({ periods: [{ id: 1 }] });
    expect(out.skipped).toEqual(['cycle_signs']);
    expect(out.userId).toBe('u1');
    expect(out.exportedAt).toBe('2026-01-02T03:04:05.000Z');
  });
  it('never exports secret tokens', () => {
    expect(EXPORT_TABLES).not.toContain('health_webhook_tokens' as never);
    expect(EXPORT_TABLES).not.toContain('fitbit_tokens' as never);
  });
});

it('includes saved menu templates in a full account export', () => {
  const template = { id: 'template', name: 'Test menu' };
  const out = buildExport({ id: 'owner' }, { meal_plan_templates: [template] });
  expect(out.tables.meal_plan_templates).toEqual([template]);
  expect(out.skipped).not.toContain('meal_plan_templates');
});

it('includes all self-care tables in account export', () => {
  const required = [
    'pantry_items', 'grocery_checks', 'shopping_list_items', 'inventory_movements',
    'meal_analyses', 'habits', 'habit_logs', 'self_care_entries', 'cycle_config',
    'workout_logs', 'workout_plan_entries', 'meal_plan_entries',
  ] as const;
  for (const table of required) {
    expect(EXPORT_TABLES).toContain(table);
  }
  const results = Object.fromEntries(required.map((t) => [t, [{ id: t }]]));
  const out = buildExport({ id: 'owner' }, results);
  for (const table of required) {
    expect(out.tables[table]).toEqual([{ id: table }]);
  }
});
