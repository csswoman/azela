import { readUserJson, writeUserJson } from '@/lib/privacy/userStorage';
export type Goal = 'performance' | 'pmos' | 'fertility' | 'wellness';

export type Diagnosis = 'yes' | 'suspect' | 'no' | 'private';
export type NoPeriodReason = 'breastfeeding' | 'contraception' | 'stoppedPill' | 'perimenopause' | 'unknown';
/** Manual override for the PMOS toolkit; 'auto' follows the profile. */
export type PmosToolsPref = 'auto' | 'show' | 'hide';
/** Life stage context kept separate from diagnosis and cycle regularity. */
export type LifeStage = 'standard' | 'postpartum' | 'perimenopause' | 'menopause' | 'prefer_not_say';
/** Home experience adapted to user preferences and observed data. */
export type HomeSummaryMode = 'pmos' | 'exploring' | 'variable' | 'predictable' | 'empty';
/** What the app adapts to: PMOS (diagnosed or suspected), irregular cycles without PMOS, or regular cycles. */
export type CycleProfile = 'pmos' | 'irregular' | 'regular';
/** Needs chosen during onboarding or in Settings to personalize dashboard, quick actions and modules. */
export type FocusArea =
  | 'cycle'
  | 'pmos'
  | 'symptoms'
  | 'medications'
  | 'appointments'
  | 'nutrition'
  | 'activity'
  | 'skin'
  | 'wellbeing';
/** Daily logging depth: 'essential' keeps the log light; 'detailed' shows every panel. */
export type LoggingMode = 'essential' | 'detailed';

export const ALL_FOCUS_AREAS: readonly FocusArea[] = [
  'cycle',
  'pmos',
  'symptoms',
  'medications',
  'appointments',
  'nutrition',
  'activity',
  'skin',
  'wellbeing',
] as const;

export const FOCUS_AREA_ICONS: Record<FocusArea, string> = {
  cycle: 'calendar_month',
  pmos: 'spa',
  symptoms: 'vital_signs',
  medications: 'medication',
  appointments: 'event',
  nutrition: 'restaurant',
  activity: 'fitness_center',
  skin: 'skincare',
  wellbeing: 'favorite',
};

export interface OnboardingAnswers {
  goal?: Goal;
  /** Selected needs ("What would you like to achieve with Azela?"). */
  focusAreas?: FocusArea[];
  /** Preferred logging depth: essential (quick) or detailed (full). */
  loggingMode?: LoggingMode;
  diagnosis?: Diagnosis;
  /** Separate from diagnosis: true when the user is currently looking for medical answers. */
  seekingAnswers?: boolean;
  /** True when the user experiences recurrent pelvic or cycle-related pain. */
  recurrentPain?: boolean;
  /** Optional life-stage context. */
  lifeStage?: LifeStage;
  regularity?: 'regular' | 'irregular' | 'unsure' | 'none';
  /** Only asked when regularity is 'none'. */
  noPeriodReason?: NoPeriodReason;
  contraception?: 'none' | 'pill' | 'iud' | 'other' | 'nonhormonal';
  symptoms?: string[];
  activity?: 'low' | 'moderate' | 'high';
  pmosTools?: PmosToolsPref;
  /** ISO date of the last time the questionnaire was completed. */
  answeredAt?: string;
}

export interface OnboardingQuestion {
  id: keyof OnboardingAnswers;
  multi: boolean;
  /** Option ids; text comes from onboardingText.archetype.options[`${prefix}_${id}`]. */
  prefix: string;
  options: { id: string; icon: string }[];
  /** Asked only when this returns true; otherwise skipped. */
  when?: (answers: OnboardingAnswers) => boolean;
}

export const ONBOARDING_QUESTIONS: OnboardingQuestion[] = [
  {
    id: 'goal', multi: false, prefix: 'goal',
    options: [
      { id: 'performance', icon: 'trending_up' },
      { id: 'pmos', icon: 'spa' },
      { id: 'fertility', icon: 'child_friendly' },
      { id: 'wellness', icon: 'favorite' },
    ],
  },
  {
    id: 'focusAreas', multi: true, prefix: 'focus',
    options: ALL_FOCUS_AREAS.map((id) => ({ id, icon: FOCUS_AREA_ICONS[id] })),
  },
  {
    id: 'loggingMode', multi: false, prefix: 'logmode',
    options: [
      { id: 'essential', icon: 'bolt' },
      { id: 'detailed', icon: 'tune' },
    ],
  },
  {
    id: 'diagnosis', multi: false, prefix: 'dx',
    options: [
      { id: 'yes', icon: 'verified' },
      { id: 'suspect', icon: 'search' },
      { id: 'no', icon: 'block' },
      { id: 'private', icon: 'lock' },
    ],
  },
  {
    id: 'regularity', multi: false, prefix: 'reg',
    options: [
      { id: 'regular', icon: 'event_available' },
      { id: 'irregular', icon: 'event_repeat' },
      { id: 'unsure', icon: 'help' },
      { id: 'none', icon: 'event_busy' },
    ],
  },
  {
    id: 'noPeriodReason', multi: false, prefix: 'np',
    when: (a) => a.regularity === 'none',
    options: [
      { id: 'breastfeeding', icon: 'child_care' },
      { id: 'contraception', icon: 'medication' },
      { id: 'stoppedPill', icon: 'event_repeat' },
      { id: 'perimenopause', icon: 'hourglass' },
      { id: 'unknown', icon: 'help' },
    ],
  },
  {
    id: 'contraception', multi: false, prefix: 'con',
    options: [
      { id: 'none', icon: 'block' },
      { id: 'pill', icon: 'medication' },
      { id: 'iud', icon: 'health_and_safety' },
      { id: 'other', icon: 'vaccines' },
      { id: 'nonhormonal', icon: 'shield' },
    ],
  },
  {
    id: 'symptoms', multi: true, prefix: 'sym',
    options: [
      { id: 'cramps', icon: 'sentiment_stressed' },
      { id: 'fatigue', icon: 'battery_2_bar' },
      { id: 'mood', icon: 'mood' },
      { id: 'bloating', icon: 'air' },
      { id: 'acne', icon: 'face' },
      { id: 'headache', icon: 'psychology_alt' },
      { id: 'sleep', icon: 'bedtime' },
      { id: 'cravings', icon: 'cookie' },
      { id: 'hair', icon: 'content_cut' },
    ],
  },
  {
    id: 'activity', multi: false, prefix: 'act',
    options: [
      { id: 'low', icon: 'weekend' },
      { id: 'moderate', icon: 'directions_walk' },
      { id: 'high', icon: 'fitness_center' },
    ],
  },
];

/** Questions that apply to these answers, in order (conditional ones are skipped). */
export function activeQuestions(answers: OnboardingAnswers): OnboardingQuestion[] {
  return ONBOARDING_QUESTIONS.filter((q) => !q.when || q.when(answers));
}

/** Drops answers to conditional questions that no longer apply. */
export function pruneAnswers(answers: OnboardingAnswers): OnboardingAnswers {
  const out = { ...answers };
  for (const q of ONBOARDING_QUESTIONS) if (q.when && !q.when(answers)) delete out[q.id];
  return out;
}

/** Optional preference questions can be skipped so nobody gets stuck. */
export function isQuestionAnswered(q: OnboardingQuestion, answers: OnboardingAnswers): boolean {
  if (
    q.id === 'symptoms' ||
    q.id === 'focusAreas' ||
    q.id === 'loggingMode' ||
    q.id === 'seekingAnswers' ||
    q.id === 'recurrentPain' ||
    q.id === 'lifeStage'
  ) return true;
  return answers[q.id] !== undefined;
}

/** Value stored in cycle_config.archetype. */
export function deriveArchetype(answers: OnboardingAnswers): Goal {
  return answers.goal ?? 'wellness';
}

/** Hormonal methods suppress natural ovulation, so ovulation estimates do not apply. */
export function usesHormonalContraception(answers: OnboardingAnswers): boolean {
  return answers.contraception === 'pill' || answers.contraception === 'iud' || answers.contraception === 'other';
}

/**
 * The diagnosis answer decides PMOS, not regularity: PMOS can come with fairly regular cycles and
 * irregular cycles have many other causes. Answers saved before the diagnosis question existed
 * (no `diagnosis`) keep the PMOS profile unless the cycle was reported regular, so nobody loses
 * tools they were already using.
 */
export function cycleProfile(answers: OnboardingAnswers): CycleProfile {
  if (answers.diagnosis === 'yes' || answers.diagnosis === 'suspect' || answers.goal === 'pmos') return 'pmos';
  if (answers.regularity === 'regular') return 'regular';
  if (answers.diagnosis === undefined) return 'pmos';
  return 'irregular';
}

/** True when the user has explicitly selected one or more focus areas. */
export function hasCustomFocus(answers: OnboardingAnswers): boolean {
  return Array.isArray(answers.focusAreas) && answers.focusAreas.length > 0;
}

/** PMOS toolkit and PMOS wording: the manual setting wins, otherwise focus areas or profile decide. */
export function showsPmosTools(answers: OnboardingAnswers): boolean {
  if (answers.pmosTools === 'show') return true;
  if (answers.pmosTools === 'hide') return false;
  if (hasCustomFocus(answers)) {
    return answers.focusAreas!.includes('pmos') || answers.diagnosis === 'yes' || answers.diagnosis === 'suspect';
  }
  // Choosing only symptoms without a diagnosis or PMOS goal must not activate the PMOS label.
  if (!answers.diagnosis && !answers.goal && Array.isArray(answers.symptoms) && answers.symptoms.length > 0) {
    return false;
  }
  return cycleProfile(answers) === 'pmos';
}

/**
 * Selects the home summary emphasis without collapsing diagnosis, regularity, or goals.
 * Choosing only medication or symptoms never activates the 'pmos' mode.
 */
export function resolveHomeSummaryMode(
  answers: OnboardingAnswers,
  context: { hasCycleData: boolean; isIrregular?: boolean; isHormonal?: boolean },
): HomeSummaryMode {
  const hasExplicitPmos =
    answers.pmosTools === 'show' ||
    (answers.pmosTools !== 'hide' && (
      answers.diagnosis === 'yes' ||
      answers.diagnosis === 'suspect' ||
      answers.goal === 'pmos' ||
      Boolean(answers.focusAreas?.includes('pmos'))
    ));
  if (hasExplicitPmos) return 'pmos';
  if (answers.seekingAnswers) return 'exploring';
  if (!context.hasCycleData && !answers.regularity) return 'empty';
  if (
    context.isHormonal ||
    context.isIrregular ||
    answers.regularity === 'irregular' ||
    answers.regularity === 'unsure' ||
    answers.regularity === 'none'
  ) {
    return 'variable';
  }
  if (!context.hasCycleData) return 'empty';
  return 'predictable';
}

/**
 * Focus areas active for this user. Existing profiles that never chose focus areas keep all
 * modules available (respecting `showsPmosTools` for PMOS) so nothing disappears unexpectedly.
 */
export function getEffectiveFocusAreas(answers: OnboardingAnswers): FocusArea[] {
  if (hasCustomFocus(answers)) {
    return answers.focusAreas!.filter((id): id is FocusArea => ALL_FOCUS_AREAS.includes(id));
  }
  const pmos = showsPmosTools(answers);
  return pmos ? [...ALL_FOCUS_AREAS] : ALL_FOCUS_AREAS.filter((id) => id !== 'pmos');
}

export function hasFocusArea(answers: OnboardingAnswers, area: FocusArea): boolean {
  return getEffectiveFocusAreas(answers).includes(area);
}

/** Logging depth; defaults to 'detailed' for existing accounts without a saved preference. */
export function getLoggingMode(answers: OnboardingAnswers): LoggingMode {
  return answers.loggingMode === 'essential' ? 'essential' : 'detailed';
}

export type AppModuleId =
  | 'pmos'
  | 'medications'
  | 'visit'
  | 'nutrition'
  | 'routines'
  | 'planner'
  | 'skincare'
  | 'period-history'
  | 'progress'
  | 'tracking'
  | 'export'
  | 'trends'
  | 'articles';

/**
 * Whether a module is part of the user's prioritized experience. Modules not prioritized are kept
 * tucked inside "Más herramientas" so the app feels calmer without permanently blocking any tool.
 */
export function isModuleVisible(answers: OnboardingAnswers, moduleId: AppModuleId): boolean {
  if (moduleId === 'pmos') return showsPmosTools(answers);
  if (!hasCustomFocus(answers)) return true;
  const set = new Set(getEffectiveFocusAreas(answers));
  switch (moduleId) {
    case 'medications':
      return set.has('medications') || set.has('pmos');
    case 'visit':
      return set.has('appointments') || set.has('pmos');
    case 'nutrition':
      return set.has('nutrition');
    case 'routines':
      return set.has('activity');
    case 'planner':
      return set.has('nutrition') || set.has('activity');
    case 'skincare':
      return set.has('skin');
    case 'period-history':
      return set.has('cycle');
    case 'progress':
      return set.has('wellbeing') || set.has('activity') || set.has('nutrition');
    case 'tracking':
      return set.has('symptoms') || set.has('wellbeing') || set.has('pmos');
    case 'export':
      return set.has('appointments') || set.has('pmos') || set.has('cycle');
    case 'trends':
    case 'articles':
      return true;
  }
}

/**
 * True when an already-configured profile showed the PMOS kit and the updated
 * answers would hide it from the sidebar (e.g. switching goal from PMOS to
 * wellness or fertility without a PMOS diagnosis or explicit 'show' override).
 */
export function hidesPreviouslyVisiblePmosTools(
  previous: OnboardingAnswers | undefined,
  next: OnboardingAnswers,
): boolean {
  if (!previous) return false;
  const wasConfigured = Boolean(
    previous.answeredAt || previous.goal || previous.diagnosis || previous.pmosTools,
  );
  return wasConfigured && showsPmosTools(previous) && !showsPmosTools(next);
}

/** Days after which the questionnaire is offered again, since cycles change (postpartum, stopping the pill...). */
export const PROFILE_REVIEW_DAYS = 180;

export function profileNeedsReview(answers: OnboardingAnswers, today: Date = new Date()): boolean {
  if (!answers.answeredAt) return false;
  const answered = new Date(answers.answeredAt);
  if (Number.isNaN(answered.getTime())) return false;
  return (today.getTime() - answered.getTime()) / 86_400_000 >= PROFILE_REVIEW_DAYS;
}

/**
 * Breastfeeding, contraception that stops bleeding and menopause explain long gaps, so the
 * "no period in 90 days" and "few periods a year" alerts are noise for them. 'stoppedPill' and
 * 'unknown' keep the alerts: months without a period after stopping is still worth checking.
 */
export function expectsLongGaps(answers: OnboardingAnswers): boolean {
  return answers.regularity === 'none'
    && (answers.noPeriodReason === 'breastfeeding' || answers.noPeriodReason === 'contraception' || answers.noPeriodReason === 'perimenopause');
}

export type ProfileNudge = 'cyclesChanged' | 'review';
const IRREGULAR_FLAGS = ['longCycles', 'shortCycles', 'noPeriod90', 'fewPeriodsYear'];

/**
 * When to suggest updating the profile. The app never changes it on its own: a user who said her
 * cycle is regular but whose log now looks irregular is asked, and every profile is offered a
 * review after PROFILE_REVIEW_DAYS.
 */
export function profileNudge(
  answers: OnboardingAnswers,
  log: { irregular: boolean; flags: string[] },
  today: Date = new Date(),
): ProfileNudge | null {
  const looksIrregular = log.irregular || log.flags.some((f) => IRREGULAR_FLAGS.includes(f));
  if (cycleProfile(answers) === 'regular' && answers.pmosTools !== 'show' && looksIrregular) return 'cyclesChanged';
  if (profileNeedsReview(answers, today)) return 'review';
  return null;
}

const STORAGE_NAME = 'onboarding_answers';

/** Local copy of the answers for one account (`userId` null = guest). Never read before auth is resolved. */
export function loadOnboardingAnswers(userId: string | null): OnboardingAnswers {
  if (typeof window === 'undefined') return {};
  const v = readUserJson(userId, STORAGE_NAME);
  return v && typeof v === 'object' && !Array.isArray(v) ? (v as OnboardingAnswers) : {};
}

export function saveOnboardingAnswers(userId: string | null, answers: OnboardingAnswers): void {
  writeUserJson(userId, STORAGE_NAME, answers);
}
