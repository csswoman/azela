import { describe, expect, it } from 'vitest';
import { fgAreasForPhotoArea, scoreWellbeing, type WellbeingAnswers } from './wellbeing';

const none: WellbeingAnswers = { phq_interest: null, phq_mood: null, gad_nervous: null, gad_worry: null, snoring: null, daytime_tiredness: null, observed_apnea: null };

describe('scoreWellbeing with skipped answers', () => {
  it('reports no score, not 0, when a whole scale was skipped', () => {
    const r = scoreWellbeing(none);
    expect(r.phq2).toBeNull();
    expect(r.gad2).toBeNull();
    expect(r.skipped).toEqual({ mood: 2, anxiety: 2, sleep: 3 });
    expect(r.moodFlag).toBe(false);
    expect(r.sleepFlag).toBe(false);
  });

  it('sums only the answered item and keeps a positive flag', () => {
    const r = scoreWellbeing({ ...none, phq_mood: 3, gad_nervous: 1 });
    expect(r.phq2).toBe(3);
    expect(r.moodFlag).toBe(true);
    expect(r.gad2).toBe(1);
    expect(r.anxietyFlag).toBe(false);
    expect(r.skipped.mood).toBe(1);
    expect(r.skipped.anxiety).toBe(1);
  });

  it('counts only "yes" sleep answers as signs', () => {
    const r = scoreWellbeing({ ...none, snoring: true, daytime_tiredness: true, observed_apnea: null });
    expect(r.sleepSigns).toBe(2);
    expect(r.sleepFlag).toBe(true);
    expect(r.skipped.sleep).toBe(1);
  });

  it('scores a fully answered check as before', () => {
    const r = scoreWellbeing({ phq_interest: 2, phq_mood: 1, gad_nervous: 0, gad_worry: 0, snoring: false, daytime_tiredness: false, observed_apnea: false });
    expect(r).toMatchObject({ phq2: 3, gad2: 0, moodFlag: true, anxietyFlag: false, sleepSigns: 0, skipped: { mood: 0, anxiety: 0, sleep: 0 } });
  });
});

describe('fgAreasForPhotoArea', () => {
  it('maps body and skin photo areas to matching Ferriman-Gallwey zones', () => {
    expect(fgAreasForPhotoArea('abdomen')).toEqual(['upper_abdomen', 'lower_abdomen']);
    expect(fgAreasForPhotoArea('arms')).toEqual(['upper_arm']);
    expect(fgAreasForPhotoArea('thighs')).toEqual(['thigh']);
    expect(fgAreasForPhotoArea('waist')).toEqual([]);
  });
});
