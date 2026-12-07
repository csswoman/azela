import { describe, it, expect } from 'vitest';
import {
  AI_CONSENTS_KEY,
  AI_CONSENT_KEY,
  buildConsentMetadataPatch,
  getAiConsentState,
  hasAiScopeConsent,
  hasAnyAiConsent,
  missingAiConsentScopes,
} from './consentKey';

describe('granular AI consent', () => {
  it('defaults all scopes to false when no metadata exists', () => {
    expect(getAiConsentState(undefined)).toEqual({
      food: false,
      labs: false,
      media: false,
      chat: false,
      wellbeing: false,
    });
    expect(hasAnyAiConsent(null)).toBe(false);
    expect(missingAiConsentScopes(undefined, ['food'])).toEqual(['food']);
  });

  it('treats legacy ai_consent_at without ai_consents as granting existing scopes', () => {
    const meta = { [AI_CONSENT_KEY]: '2026-11-20T10:00:00.000Z' };
    expect(hasAiScopeConsent(meta, 'food')).toBe(true);
    expect(hasAiScopeConsent(meta, 'wellbeing')).toBe(true);
    expect(missingAiConsentScopes(meta, ['chat', 'wellbeing'])).toEqual([]);
  });

  it('enforces granular map once ai_consents is present', () => {
    const meta = {
      [AI_CONSENT_KEY]: '2026-12-06T10:00:00.000Z',
      [AI_CONSENTS_KEY]: {
        food: '2026-12-06T10:00:00.000Z',
        labs: null,
        media: null,
        chat: null,
        wellbeing: null,
      },
    };
    expect(hasAiScopeConsent(meta, 'food')).toBe(true);
    expect(hasAiScopeConsent(meta, 'chat')).toBe(false);
    expect(hasAiScopeConsent(meta, 'wellbeing')).toBe(false);
    expect(hasAnyAiConsent(meta)).toBe(true);
    expect(missingAiConsentScopes(meta, ['food'])).toEqual([]);
    expect(missingAiConsentScopes(meta, ['chat', 'wellbeing'])).toEqual(['chat', 'wellbeing']);
  });

  it('builds metadata patches that preserve accepted scopes and clear ai_consent_at when all revoked', () => {
    const step1 = buildConsentMetadataPatch({}, { food: true }, '2026-12-06T12:00:00.000Z');
    expect(hasAiScopeConsent(step1, 'food')).toBe(true);
    expect(hasAiScopeConsent(step1, 'wellbeing')).toBe(false);
    expect(step1[AI_CONSENT_KEY]).toBe('2026-12-06T12:00:00.000Z');

    const step2 = buildConsentMetadataPatch(step1, { chat: true }, '2026-12-06T12:05:00.000Z');
    expect(hasAiScopeConsent(step2, 'food')).toBe(true);
    expect(hasAiScopeConsent(step2, 'chat')).toBe(true);
    expect(hasAiScopeConsent(step2, 'wellbeing')).toBe(false);

    const step3 = buildConsentMetadataPatch(step2, { food: false, chat: false }, '2026-12-06T12:10:00.000Z');
    expect(hasAnyAiConsent(step3)).toBe(false);
    expect(step3[AI_CONSENT_KEY]).toBeNull();
  });
});
