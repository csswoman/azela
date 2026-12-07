// Pure sync rules for offline edits (plan 005): the envelope kept in local storage and the
// three-way merge of food preferences. No imports from the app so tests can use it directly.
import { parseFoodPreferences, type FoodPreferences } from '@/lib/nutrition/foodPreferences';

/** Local copy of one account's data plus what is needed to tell whether it was ever confirmed. */
export interface Envelope<T> {
  owner: string;
  value: T;
  /** Last remote copy confirmed by the server, and its `updated_at`. */
  base: T | null;
  baseAt: string | null;
  /** An edit made here that the server has not confirmed. */
  dirty: boolean;
  editedAt: string;
}

/**
 * Reads a stored envelope. A plain value from before envelopes existed becomes a clean one
 * (never dirty). Returns null for another account's envelope or unreadable data.
 */
export function parseEnvelope<T>(raw: unknown, owner: string, parseValue: (v: unknown) => T): Envelope<T> | null {
  if (!raw || typeof raw !== 'object') return null;
  const o = raw as Record<string, unknown>;
  if (!('owner' in o) || !('value' in o)) {
    return { owner, value: parseValue(raw), base: null, baseAt: null, dirty: false, editedAt: '' };
  }
  if (o.owner !== owner) return null;
  return {
    owner,
    value: parseValue(o.value),
    base: o.base == null ? null : parseValue(o.base),
    baseAt: typeof o.baseAt === 'string' ? o.baseAt : null,
    dirty: o.dirty === true,
    editedAt: typeof o.editedAt === 'string' ? o.editedAt : '',
  };
}

export interface FoodConflict {
  /** `food:<entry>`, `sun` or `activity`. */
  field: string;
  local: string;
  remote: string;
}

type Side = 'like' | 'avoid' | 'none';
const sideOf = (p: FoodPreferences, entry: string): Side => (p.likes.includes(entry) ? 'like' : p.avoid.includes(entry) ? 'avoid' : 'none');

export type MergeResult = { ok: true; value: FoodPreferences } | { ok: false; conflicts: FoodConflict[] };

/**
 * Applies each side's change since `base`. A field only conflicts when both sides changed it to
 * different values; when only one side changed it, that side wins.
 */
export function mergeFoodPreferences(base: FoodPreferences | null, local: FoodPreferences, remote: FoodPreferences): MergeResult {
  const b = base ?? parseFoodPreferences(null);
  const conflicts: FoodConflict[] = [];
  const pick = <V,>(field: string, bv: V, lv: V, rv: V): V => {
    const lc = lv !== bv;
    const rc = rv !== bv;
    if (lc && rc && lv !== rv) {
      conflicts.push({ field, local: String(lv ?? ''), remote: String(rv ?? '') });
      return rv;
    }
    return lc ? lv : rv;
  };
  const entries = Array.from(new Set([...remote.likes, ...remote.avoid, ...local.likes, ...local.avoid, ...b.likes, ...b.avoid]));
  const likes: string[] = [];
  const avoid: string[] = [];
  for (const e of entries) {
    const s = pick<Side>(`food:${e}`, sideOf(b, e), sideOf(local, e), sideOf(remote, e));
    if (s === 'like') likes.push(e);
    else if (s === 'avoid') avoid.push(e);
  }
  const allergyEntries = Array.from(new Set([...(remote.allergies ?? []), ...(local.allergies ?? []), ...(b.allergies ?? [])]));
  const allergies: string[] = [];
  for (const a of allergyEntries) {
    const active = pick<boolean>(
      `allergy:${a}`,
      (b.allergies ?? []).includes(a),
      (local.allergies ?? []).includes(a),
      (remote.allergies ?? []).includes(a),
    );
    if (active) allergies.push(a);
  }
  const safeLikes = likes.filter((l) => !allergies.includes(l));
  const sun = pick('sun', b.sun, local.sun, remote.sun);
  const activity = pick('activity', b.activity, local.activity, remote.activity);
  return conflicts.length ? { ok: false, conflicts } : { ok: true, value: { likes: safeLikes, avoid, allergies, sun, activity } };
}

export type LoadDecision =
  | { action: 'accept-remote' }
  | { action: 'push-local' }
  | { action: 'push-merged'; value: FoodPreferences }
  | { action: 'conflict'; conflicts: FoodConflict[] };

/**
 * Rule 3 of the plan. `remote` is null when the read succeeded and the account has no row;
 * a failed read never reaches this function (the caller keeps the local copy).
 */
export function decideOnLoad(env: Envelope<FoodPreferences>, remote: { value: FoodPreferences; updatedAt: string | null } | null): LoadDecision {
  if (!env.dirty) return { action: 'accept-remote' };
  if (!remote || remote.updatedAt === env.baseAt) return { action: 'push-local' };
  const merged = mergeFoodPreferences(env.base, env.value, remote.value);
  if (merged.ok === false) return { action: 'conflict', conflicts: merged.conflicts };
  return { action: 'push-merged', value: merged.value };
}
