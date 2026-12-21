import { describe, it, expect } from 'vitest';
import {
  activeQuestions, ALL_FOCUS_AREAS, cycleProfile, deriveArchetype, expectsLongGaps,
  getEffectiveFocusAreas, getLoggingMode, hasCustomFocus, hidesPreviouslyVisiblePmosTools,
  isModuleVisible, isQuestionAnswered, profileNeedsReview, profileNudge, pruneAnswers,
  resolveHomeSummaryMode, showsPmosTools, usesHormonalContraception, ONBOARDING_QUESTIONS,
} from './onboarding';

describe('onboarding', () => {
  it('derives the archetype from the goal, defaulting to wellness', () => {
    expect(deriveArchetype({ goal: 'fertility' })).toBe('fertility');
    expect(deriveArchetype({})).toBe('wellness');
  });
  it('detects hormonal contraception', () => {
    expect(usesHormonalContraception({ contraception: 'pill' })).toBe(true);
    expect(usesHormonalContraception({ contraception: 'nonhormonal' })).toBe(false);
    expect(usesHormonalContraception({})).toBe(false);
  });
  it('decides the profile from the diagnosis, not from regularity', () => {
    expect(cycleProfile({ diagnosis: 'yes', regularity: 'regular' })).toBe('pmos');
    expect(cycleProfile({ diagnosis: 'suspect', regularity: 'irregular' })).toBe('pmos');
    expect(cycleProfile({ diagnosis: 'no', regularity: 'irregular' })).toBe('irregular');
    expect(cycleProfile({ diagnosis: 'private', regularity: 'none' })).toBe('irregular');
    expect(cycleProfile({ diagnosis: 'no', regularity: 'regular' })).toBe('regular');
    expect(cycleProfile({ diagnosis: 'no', goal: 'pmos', regularity: 'regular' })).toBe('pmos');
  });
  it('keeps older answers without a diagnosis on the PMOS profile unless the cycle is regular', () => {
    expect(cycleProfile({ regularity: 'irregular' })).toBe('pmos');
    expect(cycleProfile({})).toBe('pmos');
    expect(cycleProfile({ regularity: 'regular', goal: 'performance' })).toBe('regular');
  });
  it('shows PMOS tools for the PMOS profile, with a manual override', () => {
    expect(showsPmosTools({ diagnosis: 'yes' })).toBe(true);
    expect(showsPmosTools({ diagnosis: 'no', regularity: 'irregular' })).toBe(false);
    expect(showsPmosTools({ diagnosis: 'no', regularity: 'regular', pmosTools: 'show' })).toBe(true);
    expect(showsPmosTools({ diagnosis: 'yes', pmosTools: 'hide' })).toBe(false);
  });
  it('detects when updating a configured profile would hide previously visible PMOS tools', () => {
    expect(hidesPreviouslyVisiblePmosTools({}, { goal: 'wellness', diagnosis: 'no', regularity: 'regular' })).toBe(false);
    expect(hidesPreviouslyVisiblePmosTools(
      { goal: 'pmos', diagnosis: 'no', regularity: 'irregular', answeredAt: '2026-10-01T00:00:00Z' },
      { goal: 'wellness', diagnosis: 'no', regularity: 'irregular' },
    )).toBe(true);
    expect(hidesPreviouslyVisiblePmosTools(
      { goal: 'pmos', diagnosis: 'no', regularity: 'regular' },
      { goal: 'fertility', diagnosis: 'private', regularity: 'regular', pmosTools: 'show' },
    )).toBe(false);
    expect(hidesPreviouslyVisiblePmosTools(
      { goal: 'wellness', diagnosis: 'no', regularity: 'regular' },
      { goal: 'fertility', diagnosis: 'no', regularity: 'regular' },
    )).toBe(false);
  });
  it('asks why there is no period only when it applies, and drops stale answers', () => {
    const ids = (a: object) => activeQuestions(a).map((q) => q.id);
    expect(ids({ regularity: 'regular' })).not.toContain('noPeriodReason');
    expect(ids({ regularity: 'none' })).toContain('noPeriodReason');
    expect(pruneAnswers({ regularity: 'regular', noPeriodReason: 'breastfeeding' })).toEqual({ regularity: 'regular' });
  });
  it('treats breastfeeding, contraception and menopause as known causes of long gaps', () => {
    expect(expectsLongGaps({ regularity: 'none', noPeriodReason: 'breastfeeding' })).toBe(true);
    expect(expectsLongGaps({ regularity: 'none', noPeriodReason: 'stoppedPill' })).toBe(false);
    expect(expectsLongGaps({ regularity: 'none', noPeriodReason: 'unknown' })).toBe(false);
  });
  it('suggests a profile update when the log contradicts a regular profile, or after six months', () => {
    const regular = { diagnosis: 'no' as const, regularity: 'regular' as const };
    expect(profileNudge(regular, { irregular: true, flags: [] })).toBe('cyclesChanged');
    expect(profileNudge(regular, { irregular: false, flags: ['longCycles'] })).toBe('cyclesChanged');
    expect(profileNudge(regular, { irregular: false, flags: ['heavyBleeding'] })).toBeNull();
    expect(profileNudge({ ...regular, pmosTools: 'show' }, { irregular: true, flags: [] })).toBeNull();
    const today = new Date('2026-11-17T12:00:00Z');
    expect(profileNeedsReview({ answeredAt: '2026-04-01T00:00:00Z' }, today)).toBe(true);
    expect(profileNeedsReview({ answeredAt: '2026-10-01T00:00:00Z' }, today)).toBe(false);
    expect(profileNudge({ answeredAt: '2026-04-01T00:00:00Z', diagnosis: 'yes' }, { irregular: false, flags: [] }, today)).toBe('review');
  });
  it('requires every question except symptoms, focus areas and logging mode', () => {
    const goal = ONBOARDING_QUESTIONS.find((q) => q.id === 'goal')!;
    const symptoms = ONBOARDING_QUESTIONS.find((q) => q.id === 'symptoms')!;
    const focusAreas = ONBOARDING_QUESTIONS.find((q) => q.id === 'focusAreas')!;
    const loggingMode = ONBOARDING_QUESTIONS.find((q) => q.id === 'loggingMode')!;
    expect(isQuestionAnswered(goal, {})).toBe(false);
    expect(isQuestionAnswered(goal, { goal: 'pmos' })).toBe(true);
    expect(isQuestionAnswered(symptoms, {})).toBe(true);
    expect(isQuestionAnswered(focusAreas, {})).toBe(true);
    expect(isQuestionAnswered(loggingMode, {})).toBe(true);
  });
  it('personalizes focus areas, visible modules and logging mode with backwards compatibility', () => {
    // Legacy user without focusAreas keeps all applicable modules visible and detailed logging
    expect(hasCustomFocus({})).toBe(false);
    expect(getEffectiveFocusAreas({ diagnosis: 'yes' })).toEqual([...ALL_FOCUS_AREAS]);
    expect(getEffectiveFocusAreas({ diagnosis: 'no', regularity: 'regular' })).not.toContain('pmos');
    expect(isModuleVisible({ diagnosis: 'no', regularity: 'regular' }, 'nutrition')).toBe(true);
    expect(isModuleVisible({ diagnosis: 'no', regularity: 'regular' }, 'pmos')).toBe(false);
    expect(getLoggingMode({})).toBe('detailed');

    // Cycle-only user sees cycle tools, not PMOS/nutrition/skincare prioritized
    const cycleOnly = { diagnosis: 'no' as const, regularity: 'regular' as const, focusAreas: ['cycle' as const], loggingMode: 'essential' as const };
    expect(hasCustomFocus(cycleOnly)).toBe(true);
    expect(showsPmosTools(cycleOnly)).toBe(false);
    expect(isModuleVisible(cycleOnly, 'period-history')).toBe(true);
    expect(isModuleVisible(cycleOnly, 'nutrition')).toBe(false);
    expect(isModuleVisible(cycleOnly, 'routines')).toBe(false);
    expect(isModuleVisible(cycleOnly, 'skincare')).toBe(false);
    expect(isModuleVisible(cycleOnly, 'pmos')).toBe(false);
    expect(getLoggingMode(cycleOnly)).toBe('essential');

    // PMOS-focused user sees PMOS, medications and visit tools
    const pmosUser = { focusAreas: ['pmos' as const, 'skin' as const] };
    expect(showsPmosTools(pmosUser)).toBe(true);
    expect(isModuleVisible(pmosUser, 'pmos')).toBe(true);
    expect(isModuleVisible(pmosUser, 'medications')).toBe(true);
    expect(isModuleVisible(pmosUser, 'visit')).toBe(true);
    expect(isModuleVisible(pmosUser, 'skincare')).toBe(true);
    expect(isModuleVisible(pmosUser, 'routines')).toBe(false);

    // Manual PMOS override still wins over focusAreas
    expect(showsPmosTools({ focusAreas: ['cycle'], pmosTools: 'show' })).toBe(true);
    expect(showsPmosTools({ focusAreas: ['pmos'], pmosTools: 'hide' })).toBe(false);
  });

  it('never activates the PMOS label when choosing only medication or symptoms', () => {
    expect(showsPmosTools({ focusAreas: ['medications'] })).toBe(false);
    expect(showsPmosTools({ focusAreas: ['symptoms'] })).toBe(false);
    expect(showsPmosTools({ focusAreas: ['medications', 'symptoms'] })).toBe(false);
    expect(showsPmosTools({ symptoms: ['cramps', 'fatigue'] })).toBe(false);
    expect(resolveHomeSummaryMode({ focusAreas: ['medications', 'symptoms'] }, { hasCycleData: false })).toBe('empty');
    expect(resolveHomeSummaryMode({ focusAreas: ['medications', 'symptoms'], regularity: 'regular' }, { hasCycleData: true })).toBe('predictable');
  });

  it('resolves home summary mode across Phase 2 closing profiles', () => {
    // Regular cycle without PMOS
    expect(resolveHomeSummaryMode({ diagnosis: 'no', regularity: 'regular' }, { hasCycleData: true })).toBe('predictable');
    // PMOS with regular cycle
    expect(resolveHomeSummaryMode({ diagnosis: 'yes', regularity: 'regular' }, { hasCycleData: true })).toBe('pmos');
    // Irregular cycle without diagnosis
    expect(resolveHomeSummaryMode({ diagnosis: 'no', regularity: 'irregular' }, { hasCycleData: true, isIrregular: true })).toBe('variable');
    // Seeking answers without diagnosis
    expect(resolveHomeSummaryMode({ diagnosis: 'no', seekingAnswers: true, regularity: 'irregular' }, { hasCycleData: false })).toBe('exploring');
    // Empty profile without data
    expect(resolveHomeSummaryMode({}, { hasCycleData: false })).toBe('empty');
    // Hormonal contraception treats predictions as variable
    expect(resolveHomeSummaryMode({ diagnosis: 'no', regularity: 'regular' }, { hasCycleData: true, isHormonal: true })).toBe('variable');
  });
});
