/** Explicit choices for the information that may leave the app in a medical PDF. */
export const REPORT_SECTION_KEYS = [
  'cycle', 'pattern', 'daily', 'symptoms', 'habits', 'medications', 'labs',
  'hirsutism', 'history', 'questions', 'wellbeing',
] as const;

export type ReportSection = typeof REPORT_SECTION_KEYS[number];
export type ReportSections = Record<ReportSection, boolean>;

export const DEFAULT_REPORT_SECTIONS: ReportSections = {
  cycle: true, pattern: true, daily: true, symptoms: true, habits: true, medications: true,
  labs: true, hirsutism: true, history: false, questions: true, wellbeing: false,
};

/** Sections containing numeric scores, lab values, counts, or charts; excluded in no-numbers mode. */
export const NUMERIC_REPORT_SECTIONS: readonly ReportSection[] = [
  'pattern',
  'daily',
  'symptoms',
  'habits',
  'labs',
  'hirsutism',
  'wellbeing',
] as const;

/** Hidden PMOS tools must not silently enable hirsutism, and no-numbers mode excludes numeric sections. */
/** Periods the report can cover, in days. */
export const REPORT_RANGES = [30, 90, 180] as const;
export type ReportRange = typeof REPORT_RANGES[number];

export function effectiveReportSections(
  sections: ReportSections,
  showPmos: boolean,
  hideNumbers = false,
): ReportSections {
  const next: ReportSections = { ...sections, hirsutism: showPmos && sections.hirsutism };
  if (hideNumbers) {
    for (const key of NUMERIC_REPORT_SECTIONS) next[key] = false;
  }
  return next;
}
