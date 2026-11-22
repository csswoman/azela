import { readUserJson, userKey, writeUserJson } from '@/lib/privacy/userStorage';

const NAME = 'routine_builder_draft';

/** The unfinished routine of one account (or the guest). Untrusted JSON: the caller validates fields. */
export function readRoutineDraft(userId: string | null): Record<string, unknown> | null {
  const d = readUserJson(userId, NAME);
  return d && typeof d === 'object' && !Array.isArray(d) ? (d as Record<string, unknown>) : null;
}

/** Saves the draft, or removes it when `draft` is null. */
export function writeRoutineDraft(userId: string | null, draft: unknown | null): void {
  if (draft === null) {
    try { localStorage.removeItem(userKey(userId, NAME)); } catch { /* storage blocked */ }
  } else {
    writeUserJson(userId, NAME, draft);
  }
}
