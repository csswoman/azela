import { describe, expect, it } from 'vitest';
import { SELECTIVE_DELETE_CATEGORIES } from './selectiveDelete';

describe('SELECTIVE_DELETE_CATEGORIES', () => {
  it('uses the actual database date column names for self_care_entries and lab_results', () => {
    const symptomsSkin = SELECTIVE_DELETE_CATEGORIES.find((c) => c.id === 'symptoms_skin');
    expect(symptomsSkin?.remoteTables.find((t) => t.table === 'self_care_entries')?.dateColumn).toBe('entry_date');

    const labs = SELECTIVE_DELETE_CATEGORIES.find((c) => c.id === 'labs');
    expect(labs?.remoteTables.find((t) => t.table === 'lab_results')?.dateColumn).toBe('date');
  });
});
