import { describe, it, expect } from 'vitest';
import {
  activePauseDate,
  buildTreatmentTimeline,
  feelingLabel,
  skipReasonLabel,
  treatmentDuration,
} from './treatment';

describe('treatmentDuration', () => {
  it('formats days and weeks in Spanish and English', () => {
    expect(treatmentDuration('2026-10-12', '2026-12-21', 'es')).toEqual({ days: 70, weeks: 10, label: '10 semanas' });
    expect(treatmentDuration('2026-12-18', '2026-12-21', 'es')).toEqual({ days: 3, weeks: 0, label: '3 días' });
    expect(treatmentDuration('2026-12-21', '2026-12-21', 'es')?.label).toBe('Empieza hoy');
    expect(treatmentDuration('2026-12-14', '2026-12-21', 'en')?.label).toBe('1 week');
    expect(treatmentDuration('2026-12-25', '2026-12-21', 'es')).toBeNull();
    expect(treatmentDuration(null, '2026-12-21', 'es')).toBeNull();
  });
});

describe('activePauseDate', () => {
  it('returns the pause date only when the latest pause/resume event is a pause', () => {
    expect(activePauseDate([])).toBeNull();
    expect(activePauseDate([{ date: '2026-11-10', kind: 'pause' }])).toBe('2026-11-10');
    expect(activePauseDate([
      { date: '2026-11-10', kind: 'pause' },
      { date: '2026-11-15', kind: 'resume' },
    ])).toBeNull();
    expect(activePauseDate([
      { date: '2026-11-10', kind: 'pause', created_at: '2026-11-10T10:00:00Z' },
      { date: '2026-11-10', kind: 'resume', created_at: '2026-11-10T12:00:00Z' },
    ])).toBeNull();
  });
});

describe('buildTreatmentTimeline', () => {
  it('merges start, dose changes, events, side effects and labs in reverse chronological order', () => {
    const timeline = buildTreatmentTimeline({
      lang: 'es',
      startDate: '2026-10-12',
      initialDose: '500 mg',
      doseChanges: [{ id: 'd1', medication_id: 'm1', date: '2026-11-01', dose: '850 mg', weeks: 6 }],
      events: [
        { id: 'e1', medication_id: 'm1', date: '2026-11-10', kind: 'pause', feeling: null, note: 'Viaje' },
        { id: 'e2', medication_id: 'm1', date: '2026-11-12', kind: 'resume', feeling: null, note: null },
        { id: 'e3', medication_id: 'm1', date: '2026-12-01', kind: 'feeling', feeling: 'well', note: 'Más energía' },
      ],
      sideEffects: [{ row: { id: 's1', medication_id: 'm1', date: '2026-10-20', effect: 'nausea', severity: 2 }, label: 'Náuseas', severityLabel: 'Moderada' }],
      labLinks: [{ id: 'l1', medication_id: 'm1', lab_result_id: 'r1', note: 'Control', date: '2026-12-10', markerLabel: 'HbA1c', value: 5.4, unit: '%' }],
    });

    expect(timeline.map((i) => i.kind)).toEqual([
      'lab',
      'feeling',
      'resume',
      'pause',
      'dose_change',
      'side_effect',
      'start',
    ]);
    expect(timeline[0].title).toBe('HbA1c: 5.4 %');
    expect(timeline[1].title).toBe('Bien');
    expect(timeline[timeline.length - 1].removable).toBeUndefined();
  });
});

describe('labels', () => {
  it('translates skip reasons and feelings', () => {
    expect(skipReasonLabel('forgot', 'es')).toBe('Se me olvidó');
    expect(skipReasonLabel('unknown', 'es')).toBeNull();
    expect(feelingLabel('very_well', 'es')).toBe('Muy bien');
    expect(feelingLabel(null, 'en')).toBeNull();
  });
});
