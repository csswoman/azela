// Categories of health records the user may attach to one chat. Default: none.
export const CONTEXT_CATEGORIES = ['cycle', 'symptoms', 'wellbeing', 'medications', 'labs', 'metrics', 'pregnancy', 'nutrition', 'profile', 'visits'] as const;
export type ContextCategory = (typeof CONTEXT_CATEGORIES)[number];

export type ContextSelectionResult = { ok: true; value: ContextCategory[] } | { ok: false };

/** Missing field (old clients) means no context. Anything but an array of known names is rejected. */
export function parseContextSelection(raw: unknown): ContextSelectionResult {
  if (raw === undefined) return { ok: true, value: [] };
  if (!Array.isArray(raw)) return { ok: false };
  const known = new Set<string>(CONTEXT_CATEGORIES);
  if (!raw.every((c) => typeof c === 'string' && known.has(c))) return { ok: false };
  const set = new Set(raw as string[]);
  return { ok: true, value: CONTEXT_CATEGORIES.filter((c) => set.has(c)) };
}
