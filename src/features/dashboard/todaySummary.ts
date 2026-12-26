import { showsPmosTools, type OnboardingAnswers } from '@/features/setup/onboarding';
import type { MealSlot } from '@/lib/planner/week';
import type { PMOSMetricEntry } from '@/lib/pmos/metrics';
import { screeningPlan, type ScreeningInput } from '@/lib/pmos/screening';
import { scoresFromEntry, symptomLabel, SYMPTOM_KEYS } from '@/lib/pmos/symptomCatalog';
import type { PMOSSymptomEntry } from '@/types';

export type DashboardLang = 'es' | 'en';

const SLOT_LABELS: Record<DashboardLang, Record<MealSlot, string>> = {
  es: { breakfast: 'Desayuno', lunch: 'Almuerzo', snack: 'Snack', dinner: 'Cena' },
  en: { breakfast: 'Breakfast', lunch: 'Lunch', snack: 'Snack', dinner: 'Dinner' },
};

const POST_MEAL_SLOT_LABELS: Record<DashboardLang, Record<MealSlot, string>> = {
  es: { breakfast: 'post-desayuno', lunch: 'post-almuerzo', snack: 'post-snack', dinner: 'post-cena' },
  en: { breakfast: 'post-breakfast', lunch: 'post-lunch', snack: 'post-snack', dinner: 'post-dinner' },
};

const SEVERITY_LABELS: Record<DashboardLang, Record<1 | 2 | 3, string>> = {
  es: { 1: 'Leve', 2: 'Moderado', 3: 'Severo' },
  en: { 1: 'Mild', 2: 'Moderate', 3: 'Severe' },
};

const PENDING_GLUCOSE_WINDOW_DAYS = 7;

/** Whether the phase explorer should display SOMP/PMOS context for irregular or anovulatory cycles. */
export function hasPmosExplorerContext(answers: OnboardingAnswers): boolean {
  return showsPmosTools(answers);
}

/** Explicit visibility flags for TodayNumbers under no-numbers mode. */
export function todayNumbersDisplayConfig(hideNumbers: boolean) {
  return {
    showStepsAndSleep: !hideNumbers,
    showWatchConnect: !hideNumbers,
    showNumericHabits: !hideNumbers,
    showNumericEnergyProgress: !hideNumbers,
  };
}

/** Qualitative label for habit tiles when hideNumbers is active. */
export function qualitativeHabitStatus(done: number, goal: number, lang: DashboardLang): string {
  if (goal > 0 && done >= goal) return lang === 'es' ? 'Completado' : 'Done';
  if (done > 0) return lang === 'es' ? 'En curso' : 'In progress';
  return lang === 'es' ? 'Sin empezar' : 'Not started';
}

/** Qualitative energy label for chart accessibility when hideNumbers is active. */
export function qualitativeEnergyLabel(value: number | null, lang: DashboardLang): string {
  if (value == null) return lang === 'es' ? 'Sin registro' : 'Not logged';
  if (value <= 3) return lang === 'es' ? 'Energía baja' : 'Low energy';
  if (value <= 7) return lang === 'es' ? 'Energía media' : 'Medium energy';
  return lang === 'es' ? 'Energía alta' : 'High energy';
}

export interface PostMealGlucoseTodaySummary {
  hasReadings: boolean;
  count: number;
  latestMgDl: number | null;
  hasDoneMealWithoutGlucose: boolean;
  summary: string;
}

/**
 * Summarizes today's post-meal glucose readings (and any completed planner meal awaiting a reading)
 * for PmosTodayBar.
 */
export function summarizePostMealGlucoseToday(
  entries: readonly PMOSMetricEntry[],
  today: string,
  lang: DashboardLang,
  doneMeals: readonly { slot: MealSlot; title: string }[] = [],
  hideNumbers = false,
): PostMealGlucoseTodaySummary {
  const postMeal = entries.filter(
    (e) => e.date === today && e.glucose_context === 'post_meal' && e.glucose_mg_dl != null && Number.isFinite(Number(e.glucose_mg_dl)),
  );
  if (postMeal.length > 0) {
    const latest = postMeal[postMeal.length - 1];
    const mgDl = Math.round(Number(latest.glucose_mg_dl));
    const slotText = latest.meal_slot ? SLOT_LABELS[lang][latest.meal_slot] : latest.meal_label?.trim() || null;
    const intervalText = latest.minutes_after_meal ? ` (${latest.minutes_after_meal / 60} h)` : '';
    const extra = postMeal.length > 1 ? ` +${postMeal.length - 1}` : '';
    const logged = lang === 'es' ? 'Registrada' : 'Logged';
    const summary = hideNumbers
      ? `${logged}${slotText ? ` · ${slotText}` : ''}`
      : `${mgDl} mg/dL${slotText ? ` · ${slotText}` : ''}${intervalText}${extra}`;
    return {
      hasReadings: true,
      count: postMeal.length,
      latestMgDl: mgDl,
      hasDoneMealWithoutGlucose: false,
      summary,
    };
  }

  if (doneMeals.length > 0) {
    const latestMeal = doneMeals[doneMeals.length - 1];
    const slotText = SLOT_LABELS[lang][latestMeal.slot];
    return {
      hasReadings: false,
      count: 0,
      latestMgDl: null,
      hasDoneMealWithoutGlucose: true,
      summary: lang === 'es' ? `${slotText} hecho · sin glucosa` : `${slotText} done · no glucose`,
    };
  }

  return {
    hasReadings: false,
    count: 0,
    latestMgDl: null,
    hasDoneMealWithoutGlucose: false,
    summary: lang === 'es' ? 'Sin lecturas hoy' : 'No readings today',
  };
}

export interface LatestGlucoseSummary {
  hasReading: boolean;
  mgDl: number | null;
  valueLabel: string;
  contextLabel: string | null;
  dateLabel: string | null;
  isToday: boolean;
  date: string | null;
}

function calendarDayDiff(fromIso: string, toIso: string): number {
  const [y1, m1, d1] = fromIso.slice(0, 10).split('-').map(Number);
  const [y2, m2, d2] = toIso.slice(0, 10).split('-').map(Number);
  return Math.round((new Date(y2, m2 - 1, d2).getTime() - new Date(y1, m1 - 1, d1).getTime()) / 86_400_000);
}

function formatShortDate(iso: string, lang: DashboardLang): string {
  const [y, m, d] = iso.slice(0, 10).split('-').map(Number);
  return new Date(y, m - 1, d)
    .toLocaleDateString(lang === 'es' ? 'es-MX' : 'en-US', { day: 'numeric', month: 'short' })
    .replace('.', '');
}

/**
 * Summarizes the most recent glucose reading from `pmos_metrics` regardless of context/date,
 * formatting context such as `post-desayuno, 60 min después`.
 */
export function summarizeLatestGlucose(
  entries: readonly PMOSMetricEntry[],
  today: string,
  lang: DashboardLang,
): LatestGlucoseSummary {
  const withGlucose = entries
    .filter((e) => e.glucose_mg_dl != null && Number.isFinite(Number(e.glucose_mg_dl)))
    .map((entry, idx) => ({ entry, idx }))
    .sort((a, b) => a.entry.date.slice(0, 10).localeCompare(b.entry.date.slice(0, 10)) || a.idx - b.idx);

  const latest = withGlucose.at(-1)?.entry;
  if (!latest) {
    return {
      hasReading: false,
      mgDl: null,
      valueLabel: lang === 'es' ? 'Sin lecturas' : 'No readings',
      contextLabel: lang === 'es' ? 'Registra tu primera medición' : 'Log your first reading',
      dateLabel: null,
      isToday: false,
      date: null,
    };
  }

  const mgDl = Math.round(Number(latest.glucose_mg_dl));
  const entryDate = latest.date.slice(0, 10);
  const isToday = entryDate === today;
  const diffDays = calendarDayDiff(entryDate, today);
  const dateLabel = isToday
    ? null
    : diffDays === 1
      ? (lang === 'es' ? 'ayer' : 'yesterday')
      : formatShortDate(entryDate, lang);

  let contextLabel: string | null = null;
  if (latest.glucose_context === 'post_meal') {
    const mealText = latest.meal_slot
      ? POST_MEAL_SLOT_LABELS[lang][latest.meal_slot]
      : latest.meal_label?.trim()
        ? `${lang === 'es' ? 'tras' : 'after'} ${latest.meal_label.trim()}`
        : (lang === 'es' ? 'post-comida' : 'post-meal');
    const minutesText = latest.minutes_after_meal != null && latest.minutes_after_meal > 0
      ? (lang === 'es' ? `${latest.minutes_after_meal} min después` : `${latest.minutes_after_meal} min after`)
      : null;
    contextLabel = [mealText, minutesText].filter(Boolean).join(', ');
  } else if (latest.glucose_context === 'fasting') {
    contextLabel = lang === 'es' ? 'en ayunas' : 'fasting';
  } else if (latest.glucose_context === 'random') {
    contextLabel = lang === 'es' ? 'aleatoria' : 'random';
  }

  return {
    hasReading: true,
    mgDl,
    valueLabel: `${mgDl} mg/dL`,
    contextLabel,
    dateLabel,
    isToday,
    date: entryDate,
  };
}

export interface TodayMedicationsSummary {
  total: number;
  taken: number;
  status: 'none' | 'all_done' | 'pending';
  label: string;
  detail: string | null;
}

/** Summarizes today's scheduled medication doses (`X de Y tomadas`) and the next pending dose. */
export function summarizeTodayMedications(
  todayDoses: readonly { med: { id: string; name: string }; time: string }[],
  isTaken: (medicationId: string, time: string) => boolean,
  lang: DashboardLang,
): TodayMedicationsSummary {
  const total = todayDoses.length;
  if (total === 0) {
    return {
      total: 0,
      taken: 0,
      status: 'none',
      label: lang === 'es' ? 'Sin tomas hoy' : 'No doses today',
      detail: lang === 'es' ? 'Configura tu pauta si lo necesitas' : 'Add your schedule if needed',
    };
  }

  const taken = todayDoses.filter((d) => isTaken(d.med.id, d.time)).length;
  const label = lang === 'es' ? `${taken} de ${total} tomadas` : `${taken} of ${total} taken`;

  if (taken === total) {
    return {
      total,
      taken,
      status: 'all_done',
      label,
      detail: lang === 'es' ? 'Todas al día' : 'All caught up',
    };
  }

  const next = todayDoses.find((d) => !isTaken(d.med.id, d.time));
  return {
    total,
    taken,
    status: 'pending',
    label,
    detail: next
      ? (lang === 'es' ? `Próxima: ${next.med.name} (${next.time})` : `Next: ${next.med.name} (${next.time})`)
      : null,
  };
}

export interface MostSevereSymptomSummary {
  status: 'active' | 'none' | 'unrated';
  severity: 1 | 2 | 3 | null;
  label: string;
  detail: string | null;
}

/** Finds today's highest-severity symptom from `pmos_symptom_entries`. */
export function summarizeMostSevereSymptomToday(
  todayEntry: Partial<PMOSSymptomEntry> | null | undefined,
  lang: DashboardLang,
): MostSevereSymptomSummary {
  const scores = scoresFromEntry(todayEntry ?? {});
  const active = Object.entries(scores)
    .filter((entry): entry is [string, 1 | 2 | 3] => typeof entry[1] === 'number' && entry[1] > 0)
    .sort((a, b) => b[1] - a[1] || SYMPTOM_KEYS.indexOf(a[0] as typeof SYMPTOM_KEYS[number]) - SYMPTOM_KEYS.indexOf(b[0] as typeof SYMPTOM_KEYS[number]));

  if (active.length === 0) {
    const hasExplicitZero = Object.keys(scores).length > 0;
    return {
      status: hasExplicitZero ? 'none' : 'unrated',
      severity: null,
      label: hasExplicitZero
        ? (lang === 'es' ? 'Sin molestias hoy' : 'No discomfort today')
        : (lang === 'es' ? 'Sin registrar hoy' : 'Not logged today'),
      detail: hasExplicitZero ? null : (lang === 'es' ? 'Toca para evaluar síntomas' : 'Tap to log symptoms'),
    };
  }

  const [topKey, topSeverity] = active[0];
  const tiedCount = active.filter(([, s]) => s === topSeverity).length;
  const extraCount = active.length - 1;
  const detail = tiedCount > 1
    ? (lang === 'es' ? `+${tiedCount - 1} con igual intensidad` : `+${tiedCount - 1} at same level`)
    : extraCount > 0
      ? (lang === 'es' ? `+${extraCount} más registrados` : `+${extraCount} more logged`)
      : null;

  return {
    status: 'active',
    severity: topSeverity,
    label: `${symptomLabel(topKey, lang)} · ${SEVERITY_LABELS[lang][topSeverity]}`,
    detail,
  };
}

export interface PendingGlucoseNotice {
  status: 'due' | 'soon';
  message: string;
  href: string;
}

/**
 * Returns a subtle reminder only when `screeningPlan` indicates a periodic glucose lab check
 * is due now or coming up within the next 7 days.
 */
export function summarizePendingGlucoseControl(
  input: ScreeningInput,
  today: string,
  lang: DashboardLang,
): PendingGlucoseNotice | null {
  const glucose = screeningPlan(input, today).find((item) => item.key === 'glucose');
  if (!glucose) return null;

  if (glucose.status === 'due') {
    const dueToday = (glucose.overdueDays ?? 0) === 0;
    return {
      status: 'due',
      message: dueToday
        ? (lang === 'es' ? 'Tienes un control de glucosa pendiente hoy' : 'You have a glucose check due today')
        : (lang === 'es' ? 'Tienes un control de glucosa pendiente' : 'You have an overdue glucose check'),
      href: '/pmos?tab=labs',
    };
  }

  if (glucose.status === 'soon' && (glucose.daysUntilDue ?? Infinity) <= PENDING_GLUCOSE_WINDOW_DAYS) {
    return {
      status: 'soon',
      message: lang === 'es'
        ? 'Tienes un control de glucosa pendiente esta semana'
        : 'You have a glucose check due this week',
      href: '/pmos?tab=labs',
    };
  }

  return null;
}
