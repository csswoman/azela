import { describe, expect, it } from 'vitest';
import {
  formatObservationForReport,
  OBSERVATION_KINDS,
  observationKindLabel,
  observationText,
  type VisitObservation,
} from './visitObservations';

const baseClinical: VisitObservation = {
  id: 'obs-1',
  symptom_key: null,
  start_date: null,
  end_date: null,
  days_present: null,
  days_evaluated: null,
  question: 'Endocrinóloga aumentó metformina a 850 mg',
  kind: 'medication_adjustment',
  next_appointment_date: '2026-09-15',
  include_in_report: true,
  created_at: '2026-06-01T12:00:00Z',
};

describe('visitObservations', () => {
  it('returns localized labels for all four observation kinds', () => {
    expect(OBSERVATION_KINDS).toHaveLength(4);
    expect(observationKindLabel('medication_adjustment', 'es')).toBe('Ajuste de medicación');
    expect(observationKindLabel('study_request', 'en')).toBe('Study request');
    expect(observationKindLabel('general_indication', 'es')).toBe('Indicación general');
    expect(observationKindLabel('referral', 'en')).toBe('Referral');
    expect(observationKindLabel(null, 'es')).toBeNull();
  });

  it('returns empty snapshot text for clinical observations without symptom_key', () => {
    expect(observationText(baseClinical, 'es')).toBe('');
  });

  it('formats clinical observations with kind and next appointment date for the PDF report', () => {
    const es = formatObservationForReport(baseClinical, 'es');
    expect(es).toContain('Ajuste de medicación: Endocrinóloga aumentó metformina a 850 mg');
    expect(es).toContain('próxima consulta:');

    const en = formatObservationForReport(
      { ...baseClinical, kind: 'study_request', question: 'Transvaginal ultrasound ordered', next_appointment_date: null },
      'en',
    );
    expect(en).toBe('Study request: Transvaginal ultrasound ordered');
  });

  it('keeps legacy symptom-pattern observation formatting when kind and next date are null', () => {
    const legacy: VisitObservation = {
      id: 'obs-2',
      symptom_key: 'pelvic_pain',
      start_date: '2026-05-01',
      end_date: '2026-05-30',
      days_present: 5,
      days_evaluated: 30,
      question: '¿Es normal este patrón?',
      kind: null,
      next_appointment_date: null,
      include_in_report: true,
      created_at: '2026-05-31T12:00:00Z',
    };
    const formatted = formatObservationForReport(legacy, 'es');
    expect(formatted).toContain('5 de 30 días con registro de este síntoma');
    expect(formatted).toContain('— ¿Es normal este patrón?');
  });
});
