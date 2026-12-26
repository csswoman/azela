/**
 * Monthly wellbeing screening. PHQ-2 and GAD-2 are validated two-question screeners
 * (each answer 0-3, a total of 3 or more is a positive screen that deserves a fuller
 * assessment). The sleep questions come from STOP-Bang (snoring, tiredness, observed apnea).
 * Depression, anxiety and sleep apnea are all more common with PMOS (2023 guideline).
 */
/** Each answer is null when the user chose not to answer it. */
export interface WellbeingAnswers {
  phq_interest: number | null;
  phq_mood: number | null;
  gad_nervous: number | null;
  gad_worry: number | null;
  snoring: boolean | null;
  daytime_tiredness: boolean | null;
  observed_apnea: boolean | null;
}

export interface WellbeingResult {
  /** Sum of the answered items (0-6); null when none of them was answered. */
  phq2: number | null;
  gad2: number | null;
  /** Items left unanswered per scale. With any skipped, a score is a lower bound. */
  skipped: { mood: number; anxiety: number; sleep: number };
  moodFlag: boolean;
  anxietyFlag: boolean;
  /** Sleep-apnea signs answered "yes" (0-3). */
  sleepSigns: number;
  /** Two or more sleep-apnea signs. */
  sleepFlag: boolean;
}

export const SCREEN_CUTOFF = 3;
export const CHECK_INTERVAL_DAYS = 30;

type Lang = 'es' | 'en';
/** A PHQ-2 or GAD-2 score in words, for no-numbers mode. */
export function screenWord(score: number | null | undefined, lang: Lang): string {
  if (score == null) return lang === 'es' ? 'Sin respuesta' : 'Not answered';
  if (score >= SCREEN_CUTOFF) return lang === 'es' ? 'Conviene hablarlo' : 'Worth talking about';
  if (score > 0) return lang === 'es' ? 'Algunas molestias' : 'Some discomfort';
  return lang === 'es' ? 'Sin molestias' : 'No discomfort';
}

const answered = <T,>(xs: (T | null | undefined)[]) => xs.filter((x): x is T => x != null);
const total = (xs: (number | null | undefined)[]) => {
  const a = answered(xs);
  return a.length ? a.reduce((sum, v) => sum + v, 0) : null;
};

/**
 * PHQ-2 / GAD-2 totals and flags. Skipped answers are not counted as 0: the score sums only
 * what was answered, so a positive flag still holds and a negative one is reported as partial.
 */
export function scoreWellbeing(a: WellbeingAnswers): WellbeingResult {
  const mood = [a.phq_interest, a.phq_mood];
  const anxiety = [a.gad_nervous, a.gad_worry];
  const sleep = [a.snoring, a.daytime_tiredness, a.observed_apnea];
  const phq2 = total(mood);
  const gad2 = total(anxiety);
  const sleepSigns = sleep.filter((v) => v === true).length;
  return {
    phq2, gad2, sleepSigns,
    skipped: { mood: mood.length - answered(mood).length, anxiety: anxiety.length - answered(anxiety).length, sleep: sleep.length - answered(sleep).length },
    moodFlag: phq2 != null && phq2 >= SCREEN_CUTOFF,
    anxietyFlag: gad2 != null && gad2 >= SCREEN_CUTOFF,
    sleepFlag: sleepSigns >= 2,
  };
}

/**
 * SCOFF: five yes/no questions about eating. Two or more "yes" answers is a positive screen that
 * deserves a conversation with a professional. It is optional and asked every 90 days.
 */
export const SCOFF_QUESTIONS = ['sick', 'control', 'weight', 'fat', 'food'] as const;
export type ScoffKey = (typeof SCOFF_QUESTIONS)[number];
export type ScoffAnswers = Record<ScoffKey, boolean>;
export const SCOFF_CUTOFF = 2;
export const SCOFF_INTERVAL_DAYS = 90;
export function scoreScoff(answers: Partial<ScoffAnswers>): { score: number; positive: boolean } {
  const score = SCOFF_QUESTIONS.filter((k) => answers[k] === true).length;
  return { score, positive: score >= SCOFF_CUTOFF };
}
/** True when SCOFF was never shown, or the last time it was answered or skipped was 90 days ago or more. */
export function isScoffDue(lastDate: string | null, today: string): boolean {
  if (!lastDate) return true;
  const [y1, m1, d1] = lastDate.split('-').map(Number);
  const [y2, m2, d2] = today.split('-').map(Number);
  return (new Date(y2, m2 - 1, d2).getTime() - new Date(y1, m1 - 1, d1).getTime()) / 86_400_000 >= SCOFF_INTERVAL_DAYS;
}
/** Quick-log symptom keys (stored in daily_logs.symptoms) used to follow eating patterns. */
export const EATING_SYMPTOMS = {
  binge: 'Binge / Loss of Control',
  emotional: 'Emotional Eating',
  skipped: 'Skipped Meals',
} as const;

export function isCheckDue(lastDate: string | null, today: string): boolean {
  if (!lastDate) return true;
  const [y1, m1, d1] = lastDate.split('-').map(Number);
  const [y2, m2, d2] = today.split('-').map(Number);
  return (new Date(y2, m2 - 1, d2).getTime() - new Date(y1, m1 - 1, d1).getTime()) / 86_400_000 >= CHECK_INTERVAL_DAYS;
}

/**
 * Modified Ferriman-Gallwey: nine androgen-sensitive areas scored 0 (no terminal hair) to 4
 * (extensive). The guideline suggests 4–6 or more as hirsutism, depending on ethnicity; the
 * app uses it only to follow the trend over time.
 */
export const FG_AREAS = [
  { key: 'upper_lip', es: 'Labio superior', en: 'Upper lip' },
  { key: 'chin', es: 'Mentón y mandíbula', en: 'Chin and jaw' },
  { key: 'chest', es: 'Pecho', en: 'Chest' },
  { key: 'upper_abdomen', es: 'Abdomen superior', en: 'Upper abdomen' },
  { key: 'lower_abdomen', es: 'Abdomen inferior', en: 'Lower abdomen' },
  { key: 'upper_arm', es: 'Brazos (parte superior)', en: 'Upper arms' },
  { key: 'thigh', es: 'Muslos', en: 'Thighs' },
  { key: 'upper_back', es: 'Espalda alta', en: 'Upper back' },
  { key: 'lower_back', es: 'Espalda baja', en: 'Lower back' },
] as const;

export type FGArea = (typeof FG_AREAS)[number]['key'];
export const FG_THRESHOLD = 6;

export function fgTotal(scores: Partial<Record<FGArea, number>>): number {
  return FG_AREAS.reduce((sum, a) => sum + Math.max(0, Math.min(4, Math.round(scores[a.key] ?? 0))), 0);
}

const FG_AREA_WORDS: Record<Lang, readonly string[]> = {
  es: ['Nada', 'Poco', 'Medio', 'Bastante', 'Mucho'],
  en: ['None', 'A little', 'Some', 'Quite a bit', 'A lot'],
};
/** One area's 0-4 score in words, for no-numbers mode. */
export const fgAreaWord = (value: number, lang: Lang): string => FG_AREA_WORDS[lang][Math.max(0, Math.min(4, Math.round(value)))];
/** The total in words: only whether it reaches the reference, never a severity. */
export function fgTotalWord(value: number, lang: Lang): string {
  if (value >= FG_THRESHOLD) return lang === 'es' ? 'Más marcado' : 'More marked';
  if (value > 0) return lang === 'es' ? 'Poco marcado' : 'Slightly marked';
  return lang === 'es' ? 'Sin vello marcado' : 'No marked hair';
}

const PHOTO_TO_FG_AREAS: Partial<Record<string, readonly FGArea[]>> = {
  chin: ['chin'],
  chest: ['chest'],
  abdomen: ['upper_abdomen', 'lower_abdomen'],
  arms: ['upper_arm'],
  thighs: ['thigh'],
  back: ['upper_back', 'lower_back'],
};

/** Maps a progress-photo body/skin area key to the corresponding Ferriman-Gallwey zones. */
export function fgAreasForPhotoArea(photoArea: string): readonly FGArea[] {
  return PHOTO_TO_FG_AREAS[photoArea] ?? [];
}
