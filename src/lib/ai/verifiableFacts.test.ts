import { describe, expect, it } from 'vitest';
import {
  computeVerifiedFacts,
  validateGeminiSelection,
  validateVerifiedRequest,
  type RawVerifiedData,
  type VerifiedRequest,
} from './verifiableFacts';
import {
  computeEvidenceFingerprint,
  signPreviewToken,
  verifyPreviewToken,
} from './verifiableFacts.server';

function baseRaw(overrides: Partial<RawVerifiedData> = {}): RawVerifiedData {
  return {
    today: '2026-12-20',
    hideNumbers: false,
    readErrors: [],
    truncatedSources: [],
    pcosRows: [],
    dailyLogs: [],
    appointments: [],
    doctorQuestions: [],
    labs: [],
    periods: [],
    medications: [],
    doseChanges: [],
    sideEffects: [],
    medLogs: [],
    bleedingDates: [],
    workoutDates: [],
    mealDates: [],
    customTrackings: [],
    ...overrides,
  };
}

function baseReq(overrides: Partial<VerifiedRequest> = {}): VerifiedRequest {
  return {
    intent: 'symptom_frequency',
    symptomKey: 'fatigue',
    startDate: '2026-12-14',
    endDate: '2026-12-20',
    compare: false,
    contextCategories: ['symptoms'],
    exclusions: { dates: [], rowKeys: [] },
    language: 'es',
    ...overrides,
  };
}

describe('verifiableFacts', () => {
  it('treats 0 as evaluated negative, excludes null, deduplicates by date, and handles >5 rows', () => {
    const raw = baseRaw({
      pcosRows: [
        { id: '1', date: '2026-12-14', symptom_scores: { fatigue: 2 } },
        { id: '2', date: '2026-12-15', symptom_scores: { fatigue: 0 } },
        { id: '3', date: '2026-12-16', symptom_scores: { fatigue: 1 } },
        // duplicate date: latest id wins (explicit 0 replaces 3)
        { id: '4', date: '2026-12-17', symptom_scores: { fatigue: 3 } },
        { id: '5', date: '2026-12-17', symptom_scores: { fatigue: 0 } },
        { id: '6', date: '2026-12-18', symptom_scores: { fatigue: 2 } },
        { id: '7', date: '2026-12-19', symptom_scores: {} }, // fatigue absent (null/undefined)
        { id: '8', date: '2026-12-20', symptom_scores: { fatigue: 1 } },
      ],
    });
    const res = computeVerifiedFacts(raw, baseReq());
    const f = res.facts[0];
    expect(f.numeric).toEqual({ present: 4, evaluated: 6 });
    expect(f.coverage.missing).toBe(1);
    expect(f.coverage.complete).toBe(false);
    // Sources include both positive and evaluated negative days.
    expect(res.sources.filter((s) => s.role === 'positive')).toHaveLength(4);
    expect(res.sources.filter((s) => s.role === 'negative')).toHaveLength(2);
  });

  it('recalculates numerator, denominator, and sources when excluding the only positive day', () => {
    const raw = baseRaw({
      pcosRows: [
        { id: '1', date: '2026-12-18', symptom_scores: { fatigue: 2 } },
        { id: '2', date: '2026-12-19', symptom_scores: { fatigue: 0 } },
        { id: '3', date: '2026-12-20', symptom_scores: { fatigue: 0 } },
      ],
    });
    const res = computeVerifiedFacts(
      raw,
      baseReq({
        startDate: '2026-12-18',
        endDate: '2026-12-20',
        exclusions: { dates: [], rowKeys: ['pcos:2026-12-18'] },
      }),
    );
    expect(res.facts[0].numeric).toEqual({ present: 0, evaluated: 2 });
    expect(res.facts[0].coverage.excluded).toBe(1);
    expect(res.sources.map((s) => s.date)).toEqual(['2026-12-19', '2026-12-20']);
  });

  it('does NOT state a trend direction when coverage is incomplete in either window', () => {
    // 7-day windows: previous has 6 evaluated, current has 2 evaluated.
    const raw = baseRaw({
      pcosRows: [
        { id: 'p1', date: '2026-12-07', symptom_scores: { fatigue: 2 } },
        { id: 'p2', date: '2026-12-08', symptom_scores: { fatigue: 2 } },
        { id: 'p3', date: '2026-12-09', symptom_scores: { fatigue: 2 } },
        { id: 'p4', date: '2026-12-10', symptom_scores: { fatigue: 0 } },
        { id: 'p5', date: '2026-12-11', symptom_scores: { fatigue: 0 } },
        { id: 'p6', date: '2026-12-12', symptom_scores: { fatigue: 0 } },
        { id: 'c1', date: '2026-12-19', symptom_scores: { fatigue: 1 } },
        { id: 'c2', date: '2026-12-20', symptom_scores: { fatigue: 0 } },
      ],
    });
    const res = computeVerifiedFacts(raw, baseReq({ compare: true }));
    const cmp = res.facts.find((f) => f.kind === 'symptom_comparison')!;
    expect(cmp.explanationKey).toBe('incomplete_comparison');
    expect(cmp.valueText).toContain('no se puede confirmar una tendencia');
    expect(cmp.valueText).not.toContain('menos días que');
  });

  it('omits numeric counts when hideNumbers is active', () => {
    const raw = baseRaw({
      hideNumbers: true,
      pcosRows: [
        { id: '1', date: '2026-12-18', symptom_scores: { fatigue: 2 } },
        { id: '2', date: '2026-12-19', symptom_scores: { fatigue: 0 } },
        { id: '3', date: '2026-12-20', symptom_scores: { fatigue: 1 } },
      ],
    });
    const res = computeVerifiedFacts(raw, baseReq({ startDate: '2026-12-18', endDate: '2026-12-20' }));
    expect(res.facts[0].numeric).toBeUndefined();
    expect(res.text).not.toMatch(/\d+\s+de\s+\d+/);
    expect(res.geminiPayload.hideNumbers).toBe(true);
    expect(res.suggestedActions.every((a) => !/\d+\s+de\s+\d+/.test(a.draft.body))).toBe(true);
  });

  it('requires visit attendance confirmation before summarizing changes since last visit', () => {
    const raw = baseRaw({
      appointments: [{ id: 'a1', date: '2026-12-01', specialty: 'Ginecología' }],
      labs: [{ id: 'l1', marker: 'fasting_glucose', value: 92, date: '2026-12-10' }],
    });
    const unconfirmed = computeVerifiedFacts(
      raw,
      baseReq({
        intent: 'since_last_visit',
        contextCategories: ['visits', 'labs'],
        referenceDate: '2026-12-01',
        confirmedAttended: false,
      }),
    );
    expect(unconfirmed.facts[0].status).toBe('needs_confirmation');
    expect(unconfirmed.facts.some((f) => f.kind === 'visit_change')).toBe(false);

    const confirmed = computeVerifiedFacts(
      raw,
      baseReq({
        intent: 'since_last_visit',
        contextCategories: ['visits', 'labs'],
        referenceDate: '2026-12-01',
        confirmedAttended: true,
      }),
    );
    expect(confirmed.facts.some((f) => f.explanationKey === 'visit_labs')).toBe(true);
  });

  it('never leaks doctor question text into geminiPayload', () => {
    const secretQuestion = '¿Mi prolactina alta de 45 afecta mi ovulación?';
    const raw = baseRaw({
      doctorQuestions: [
        { id: 'q1', question: secretQuestion, done: false, created_at: '2026-12-18T10:00:00Z' },
      ],
    });
    const res = computeVerifiedFacts(
      raw,
      baseReq({ intent: 'pending_questions', contextCategories: ['visits'] }),
    );
    expect(res.sources[0].valueText).toBe(secretQuestion);
    expect(JSON.stringify(res.geminiPayload)).not.toContain(secretQuestion);
    expect(JSON.stringify(res.geminiPayload)).not.toContain('q1');
  });

  it('validates Gemini JSON strictly and rejects invented or duplicate fact IDs', () => {
    expect(validateGeminiSelection('{"orderedFactIds":["f2","f1"],"noteKey":"highlight_comparison"}', ['f1', 'f2'])).toEqual({
      orderedFactIds: ['f2', 'f1'],
      noteKey: 'highlight_comparison',
    });
    expect(validateGeminiSelection('{"orderedFactIds":["f999"],"noteKey":"none"}', ['f1'])).toBeNull();
    expect(validateGeminiSelection('{"orderedFactIds":["f1","f1"],"noteKey":"none"}', ['f1'])).toBeNull();
    expect(validateGeminiSelection('not-json', ['f1'])).toBeNull();
  });

  it('rejects invalid requests before any read', () => {
    expect(validateVerifiedRequest({ intent: 'bad' }, '2026-12-20').ok).toBe(false);
    expect(
      validateVerifiedRequest(
        { intent: 'symptom_frequency', startDate: '2026-01-01', endDate: '2026-12-20', contextCategories: ['symptoms'] },
        '2026-12-20',
      ).ok,
    ).toBe(false);
    expect(
      validateVerifiedRequest(
        { intent: 'symptom_frequency', startDate: '2026-12-14', endDate: '2026-12-20', contextCategories: ['users'] },
        '2026-12-20',
      ).ok,
    ).toBe(false);
  });

  it('verifies HMAC preview tokens and rejects tampering, wrong user, or changed evidence', () => {
    const req = baseReq();
    const res1 = computeVerifiedFacts(baseRaw({ pcosRows: [{ id: '1', date: '2026-12-20', fatigue: 1 }] }), req);
    const res2 = computeVerifiedFacts(baseRaw({ pcosRows: [{ id: '1', date: '2026-12-20', fatigue: 2 }] }), req);
    const fp1 = computeEvidenceFingerprint(res1, req, 'user-a');
    const fp2 = computeEvidenceFingerprint(res2, req, 'user-a');
    expect(fp1).not.toBe(fp2);

    const token = signPreviewToken(fp1, 'user-a', 1000);
    expect(verifyPreviewToken(token, 'user-a', fp1, 2000)).toEqual({ ok: true });
    expect(verifyPreviewToken(token, 'user-b', fp1, 2000)).toEqual({ ok: false, reason: 'mismatch' });
    expect(verifyPreviewToken(token, 'user-a', fp2, 2000)).toEqual({ ok: false, reason: 'mismatch' });
    expect(verifyPreviewToken(token, 'user-a', fp1, 1000 + 20 * 60 * 1000)).toEqual({ ok: false, reason: 'expired' });
  });

  it('phase 1 closure: 7-day window with 2 pain, 1 no pain, 4 unevaluated reports 2 of 3 evaluated days', () => {
    const req = baseReq({
      intent: 'symptom_frequency',
      symptomKey: 'pelvic_pain',
      startDate: '2026-12-14',
      endDate: '2026-12-20',
      contextCategories: ['symptoms'],
    });
    const res = computeVerifiedFacts(
      baseRaw({
        pcosRows: [
          { id: '1', date: '2026-12-14', symptom_scores: { pelvic_pain: 2 } },
          { id: '2', date: '2026-12-15', symptom_scores: { pelvic_pain: 1 } },
          { id: '3', date: '2026-12-16', symptom_scores: { pelvic_pain: 0 } },
          { id: '4', date: '2026-12-17', symptom_scores: {} },
        ],
      }),
      req,
    );
    expect(res.facts[0]?.valueText).toContain('2 de 3 días evaluados');
    expect(res.facts[0]?.coverage).toMatchObject({ evaluated: 3, expected: 7, missing: 4 });

    const empty = computeVerifiedFacts(baseRaw({ pcosRows: [] }), req);
    expect(empty.facts[0]?.status).toBe('insufficient');
    expect(empty.facts[0]?.valueText).toContain('sin días evaluados');
  });
});
