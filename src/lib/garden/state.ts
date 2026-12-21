import { readUserJson, writeUserJson } from '@/lib/privacy/userStorage';
import { indices, plants, parseArchive, type Archive } from './growth';
import { parseISODate, weekStartOf, toISODate } from '@/lib/planner/week';

export type Layout = {
  order: number[];
  colors: number[];
  flowers: number[];
  pot: number;
  decor: boolean;
  theme: number;
};
export const defaults: Layout = {
  order: indices,
  colors: indices,
  flowers: indices,
  pot: 0,
  decor: true,
  theme: 0,
};
export const speciesNames = [
  ...plants.map((p) => [p[2], p[3]]),
  ['Dalia', 'Dahlia'],
  ['Cosmos', 'Cosmos'],
  ['Amapola', 'Poppy'],
];
export function parseLayout(value: unknown): Layout | null {
  const raw = value as Layout | null;
  const list = (v: unknown): v is number[] =>
    Array.isArray(v) && v.length > 0 && v.every((i) => indices.includes(i));
  if (
    !raw ||
    !list(raw.order) ||
    new Set(raw.order).size !== raw.order.length ||
    !list(raw.colors) ||
    raw.colors.length !== plants.length ||
    !Array.isArray(raw.flowers) ||
    raw.flowers.length !== plants.length ||
    !raw.flowers.every((v) => Number.isInteger(v) && !!speciesNames[v]) ||
    ![0, 1, 2, 3].includes(raw.pot) ||
    typeof raw.decor !== 'boolean'
  )
    return null;
  return {
    order: raw.order,
    colors: raw.colors,
    flowers: raw.flowers,
    pot: raw.pot,
    decor: raw.decor,
    theme: [1, 2].includes(raw.theme) ? raw.theme : 0,
  };
}

export function mergeGrowth(...archives: Archive[]): Archive {
  const all: Archive = {};
  for (const archive of archives)
    for (const [month, counts] of Object.entries(archive)) {
      all[month] = indices.map((i) => Math.max(all[month]?.[i] ?? 0, counts[i]));
    }
  return all;
}

export function mergeReflections(...sets: unknown[]) {
  const dates = sets
    .flatMap((s) => (Array.isArray(s) ? s : []))
    .filter(
      (d): d is string =>
        typeof d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d) && toISODate(parseISODate(d)) === d,
    );
  const weeks = new Set<string>();
  return dates.sort().filter((d) => {
    const key = weekStartOf(parseISODate(d));
    if (weeks.has(key)) return false;
    weeks.add(key);
    return true;
  });
}

export function mergeLayout(base: Layout | null, local: Layout | null, remote: Layout | null) {
  if (!local) return remote;
  if (!remote || !base) return local;
  const pick = <T>(before: T, here: T, there: T) =>
    JSON.stringify(before) === JSON.stringify(here) ? there : here;
  return {
    order: pick(base.order, local.order, remote.order),
    flowers: indices.map((i) => pick(base.flowers[i], local.flowers[i], remote.flowers[i])),
    colors: indices.map((i) => pick(base.colors[i], local.colors[i], remote.colors[i])),
    pot: pick(base.pot, local.pot, remote.pot),
    decor: pick(base.decor, local.decor, remote.decor),
    theme: pick(base.theme, local.theme, remote.theme),
  };
}

export function localGarden(user: string) {
  return {
    layout: parseLayout(readUserJson(user, 'garden-layout')),
    growth: parseArchive(readUserJson(user, 'garden-growth')),
    reflections: mergeReflections(readUserJson(user, 'garden-reflections')),
  };
}

type Meta = { owner: string; dirty: boolean; base: Layout | null };
export function gardenMeta(user: string): Meta {
  const raw = readUserJson(user, 'garden-sync') as Meta | null;
  return { owner: user, dirty: raw?.dirty === true, base: parseLayout(raw?.base) };
}

export function markGardenPending(user: string) {
  writeUserJson(user, 'garden-sync', { ...gardenMeta(user), dirty: true });
}

export function cacheHabitTypes(user: string, habits: { id: string; type: string }[]) {
  const types: Record<string, string> = {};
  for (const h of habits) if (['water', 'sleep', 'mindfulness'].includes(h.type)) types[h.id] = h.type;
  writeUserJson(user, 'garden-habit-types', types);
  return types;
}
