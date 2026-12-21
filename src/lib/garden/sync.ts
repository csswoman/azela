import { supabase } from '@/lib/supabase';
import { writeUserJson } from '@/lib/privacy/userStorage';
import { parseArchive } from './growth';
import { gardenMeta, localGarden, mergeGrowth, mergeLayout, mergeReflections, parseLayout } from './state';

function same(a: ReturnType<typeof localGarden>, b: ReturnType<typeof localGarden>) {
  const normalize = (v: typeof a) =>
    JSON.stringify([parseLayout(v.layout), v.reflections, Object.entries(v.growth).sort()]);
  return normalize(a) === normalize(b);
}

// Re-read on a version conflict or an edit made while the network request was in flight.
async function reconcile(user: string) {
  for (let attempt = 0; attempt < 4; attempt++) {
    const { data: row, error } = await supabase
      .from('garden_state')
      .select('version,layout,growth,reflections')
      .eq('user_id', user)
      .maybeSingle();
    if (error) return false;
    const remote = {
      layout: parseLayout(row?.layout),
      growth: parseArchive(row?.growth),
      reflections: mergeReflections(row?.reflections),
    };
    const local = localGarden(user);
    const meta = gardenMeta(user);
    const next = {
      layout: mergeLayout(meta.base, local.layout, remote.layout),
      growth: mergeGrowth(remote.growth, local.growth),
      reflections: mergeReflections(remote.reflections, local.reflections),
    };
    if (!same(next, remote)) {
      const table = supabase.from('garden_state');
      const write = row
        ? table
            .update({ ...next, version: row.version + 1 })
            .eq('user_id', user)
            .eq('version', row.version)
        : table.insert({ ...next, user_id: user });
      const saved = await write.select('version').maybeSingle();
      if (saved.error && saved.error.code !== '23505') return false;
      if (!saved.data) continue;
    }
    if ((await supabase.auth.getSession()).data.session?.user.id !== user) return false;
    if (!same(localGarden(user), local)) continue;
    if (next.layout) writeUserJson(user, 'garden-layout', next.layout);
    writeUserJson(user, 'garden-growth', next.growth);
    writeUserJson(user, 'garden-reflections', next.reflections);
    if (!same(localGarden(user), next)) return false;
    writeUserJson(user, 'garden-sync', { owner: user, dirty: false, base: next.layout });
    return true;
  }
  return false;
}

const queues = new Map<string, Promise<boolean>>();
export function syncGarden(user: string): Promise<boolean> {
  const run = (queues.get(user) ?? Promise.resolve(true))
    .then(async () => {
      if (!navigator.onLine || (await supabase.auth.getSession()).data.session?.user.id !== user) return false;
      return reconcile(user);
    })
    .catch(() => false);
  queues.set(user, run);
  void run.then(() => {
    if (queues.get(user) === run) queues.delete(user);
  });
  return run;
}
