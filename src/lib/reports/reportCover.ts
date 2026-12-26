import type { ReportData } from '@/services/medicalReportService';
import type { LabTrend } from './labTrends';

export type CoverChange =
  | { kind: 'medication'; name: string; dose: string | null; date: string }
  | { kind: 'dose'; name: string; dose: string; date: string }
  | { kind: 'lab'; label: string; unit: string; before: number; after: number; date: string }
  | { kind: 'first_lab'; label: string; value: string; date: string }
  | { kind: 'period'; date: string };

export interface ReportCover {
  changes: CoverChange[];
  moreChanges: number;
  trends: LabTrend[];
  medications: { name: string; dose: string | null; paused: boolean }[];
  moreMedications: number;
  questions: string[];
  moreQuestions: number;
}

/** What fits on the first page at its fullest. */
export const COVER_MAX = { changes: 4, trends: 2, medications: 4, questions: 3, questionChars: 160, nameChars: 60 };

export const shorten = (text: string, max: number) => {
  const t = text.trim();
  return t.length <= max ? t : `${t.slice(0, max - 1).trimEnd()}…`;
};
const plainDose = (text: string) => text.toLowerCase().replace(/\s+/g, '').replace(',', '.');
const newestFirst = <T extends { date: string }>(items: T[]) => items.sort((a, b) => b.date.localeCompare(a.date));
const last = (t: LabTrend) => t.points[t.points.length - 1];
const outOfRange = (t: LabTrend) => (t.low != null && last(t).value < t.low) || (t.high != null && last(t).value > t.high);

/** A logged dose change does not update the medication card: the latest one, when it says something else. */
export function doseMismatch(data: ReportData, m: { name: string; dose: string | null }) {
  const latest = newestFirst((data.pmos?.doseChanges ?? []).filter((c) => c.medication === m.name && (!data.today || c.date <= data.today)))[0];
  return latest && plainDose(latest.dose) !== plainDose(m.dose ?? '') ? latest : null;
}

/**
 * Picks what the clinician reads first. `data` must already be filtered by `selectReportData`,
 * so nothing she left out can reach the cover. `from` is the first day counted as a change.
 */
export function selectCover(data: ReportData, from: string): ReportCover | null {
  const p = data.pmos;
  const recent = (date: string | null | undefined): date is string => !!date && date >= from && (!data.today || date <= data.today);
  /** When the card and the log disagree, neither is stated as current. */
  const dose = (m: { name: string; dose: string | null }) => (doseMismatch(data, m) ? null : m.dose);
  /** The last result before `from`; when every earlier one is also recent, the previous result. */
  const before = (t: LabTrend) => (t.points.slice(0, -1).filter((x) => x.date < from).at(-1) ?? t.points[t.points.length - 2]).value;
  const trends = (p?.labTrends ?? []).filter((t) => t.points.length > 1);

  const changes: CoverChange[] = [
    ...newestFirst((p?.medications ?? []).flatMap((m) => (recent(m.since) ? [{ kind: 'medication' as const, name: m.name, dose: dose(m), date: m.since }] : []))),
    ...newestFirst((p?.doseChanges ?? []).filter((c) => recent(c.date)).map((c) => ({ kind: 'dose' as const, name: c.medication, dose: c.dose, date: c.date }))),
    ...newestFirst(trends.filter((t) => recent(last(t).date)).map((t) => ({
      kind: 'lab' as const, label: t.label, unit: t.unit, before: before(t), after: last(t).value, date: last(t).date,
    }))),
    ...newestFirst((p?.labs ?? []).filter((l) => l.first && recent(l.date)).map((l) => ({ kind: 'first_lab' as const, label: l.label, value: l.value, date: l.date }))),
    ...(recent(data.lastPeriodStart) ? [{ kind: 'period' as const, date: data.lastPeriodStart }] : []),
  ];
  const medications = (p?.medications ?? []).map((m) => ({ name: m.name, dose: dose(m), paused: !!m.paused }));
  const questions = p?.questions ?? [];
  if (!changes.length && !trends.length && !medications.length && !questions.length) return null;

  const more = (all: unknown[], max: number) => Math.max(0, all.length - max);
  return {
    changes: changes.slice(0, COVER_MAX.changes), moreChanges: more(changes, COVER_MAX.changes),
    trends: [...trends].sort((a, b) => Number(outOfRange(b)) - Number(outOfRange(a)) || last(b).date.localeCompare(last(a).date)).slice(0, COVER_MAX.trends),
    medications: medications.slice(0, COVER_MAX.medications), moreMedications: more(medications, COVER_MAX.medications),
    questions: questions.slice(0, COVER_MAX.questions).map((q) => shorten(q, COVER_MAX.questionChars)), moreQuestions: more(questions, COVER_MAX.questions),
  };
}
