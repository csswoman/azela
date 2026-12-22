'use client';

import { supabase } from '@/lib/supabase';
import { db } from '@/lib/offlineDb';
import { syncAll } from '@/hooks/useOfflineSync';
import { getPendingSyncCount } from '@/lib/offlineHelpers';
import { purgeOrMarkPending } from '@/lib/privacy/pendingCleanup';
import { clearPersonalKeys, countDirtyEnvelopes } from '@/lib/privacy/userStorage';

function clearPersonalStorage() {
  clearPersonalKeys();
  try {
    window.sessionStorage.clear();
  } catch {
    // Storage blocked: nothing stored there either.
  }
}

/** Removes offline rows (for `userId` when given, or all rows) and personal browser keys from this device. */
export async function clearAllLocalData(userId?: string): Promise<boolean> {
  let cleared = true;
  await Promise.all(
    db.tables.map((t) => (userId ? t.filter((row: { userId?: string }) => row.userId === userId).delete() : t.clear())),
  ).catch(() => {
    cleared = false;
  });
  clearPersonalStorage();
  await purgeOrMarkPending();
  return cleared;
}

/** Removes rows already saved on the server; unsynced rows are kept so nothing is lost. */
export async function clearSyncedLocalData() {
  await Promise.all(
    db.tables.map((t) =>
      t
        .filter((row: { synced?: boolean; dirtyFields?: string[]; status?: string }) =>
          t.name === 'inventoryOps'
            ? row.status === 'synced'
            : row.synced !== false && !row.dirtyFields?.length,
        )
        .delete(),
    ),
  ).catch(() => undefined);
  clearPersonalStorage();
  // Called fire-and-forget: a failed purge sets the pending flag and startCleanupRetries retries it.
  await purgeOrMarkPending().catch((e) => console.warn('cache purge failed, retrying in background', e));
}

/**
 * Signs out and wipes this device's copy of the user's health data.
 * Tries to upload pending offline entries first; if some can't be uploaded, asks before discarding them.
 * Returns false if the user cancelled.
 */
export async function signOutAndClearDevice(es: boolean): Promise<boolean> {
  await syncAll();
  const { data: { session } } = await supabase.auth.getSession().catch(() => ({ data: { session: null } }));
  const uid = session?.user?.id;
  const pending = (uid ? await getPendingSyncCount(uid).catch(() => 0) : 0) + (uid ? countDirtyEnvelopes(uid) : 0);
  if (pending > 0) {
    const ok = window.confirm(
      es
        ? `Tienes ${pending} registro(s) sin sincronizar (sin conexión). Si cierras sesión ahora se borrarán de este dispositivo. ¿Cerrar sesión de todos modos?`
        : `You have ${pending} unsynced entr${pending === 1 ? 'y' : 'ies'} (offline). Signing out now will delete them from this device. Sign out anyway?`,
    );
    if (!ok) return false;
  }
  await supabase.auth.signOut().catch(() => undefined);
  if (!(await clearAllLocalData(uid))) {
    window.alert(
      es
        ? 'Cerraste sesión, pero no se pudo borrar la copia en caché de este dispositivo. Vuelve a cerrar sesión o borra los datos del sitio en el navegador.'
        : 'You signed out, but this device’s cached copy could not be cleared. Sign out again or clear this site’s data in your browser.',
    );
    return false;
  }
  return true;
}
