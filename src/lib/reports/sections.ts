/** Explicit choices for the information that may leave the app in a medical PDF. */
export const REPORT_SECTION_KEYS = [
  'cycle', 'daily', 'symptoms', 'habits', 'medications', 'labs',
  'hirsutism', 'history', 'questions', 'wellbeing',
] as const;

export type ReportSection = typeof REPORT_SECTION_KEYS[number];
export type ReportSections = Record<ReportSection, boolean>;

export const DEFAULT_REPORT_SECTIONS: ReportSections = {
  cycle: true, daily: true, symptoms: true, habits: true, medications: true,
  labs: true, hirsutism: true, history: false, questions: true, wellbeing: false,
};

/** Hidden PMOS tools must not silently enable hirsutism in the downloaded report. */
export function effectiveReportSections(sections: ReportSections, showPmos: boolean): ReportSections {
  return { ...sections, hirsutism: showPmos && sections.hirsutism };
}
