'use client';
import { foodLabel } from '@/lib/nutrition/foodPreferences';
import type { FoodConflict } from '@/lib/sync/foodMerge';

interface Props {
  language: 'es' | 'en';
  unsynced: boolean;
  conflict: { conflicts: FoodConflict[] } | null;
  onResolve: (choice: 'local' | 'remote') => void;
}

const VALUES: Record<string, { es: string; en: string }> = {
  like: { es: 'Me gusta', en: 'Like' },
  avoid: { es: 'Evito', en: 'Avoid' },
  none: { es: 'Sin elegir', en: 'Not set' },
  daily: { es: 'A diario', en: 'Daily' },
  sometimes: { es: 'A veces', en: 'Sometimes' },
  rarely: { es: 'Casi nunca', en: 'Rarely' },
  sedentary: { es: 'Sedentaria', en: 'Sedentary' },
  light: { es: 'Ligera', en: 'Light' },
  active: { es: 'Activa', en: 'Active' },
  true: { es: 'Alergia', en: 'Allergy' },
  false: { es: 'Quitada', en: 'Removed' },
  '': { es: 'Sin elegir', en: 'Not set' },
};

/** Sync state of "Mis gustos": a quiet "not synced" line, or a non-blocking conflict card with two choices. */
export function FoodSyncNotice({ language, unsynced, conflict, onResolve }: Props) {
  const es = language === 'es';
  const val = (v: string) => VALUES[v]?.[language] ?? v;
  const name = (f: string) =>
    f.startsWith('food:')
      ? foodLabel(f.slice(5), language)
      : f.startsWith('allergy:')
        ? `${es ? 'Alergia' : 'Allergy'}: ${foodLabel(f.slice(8), language)}`
        : f === 'sun' ? (es ? 'Sol' : 'Sun') : es ? 'Actividad' : 'Activity';
  if (conflict) {
    return (
      <div role="alert" className="mb-4 rounded-2xl border border-border bg-card p-4 text-sm">
        <p className="font-semibold text-foreground">
          {es ? 'Cambiaste esto aquí y también en tu cuenta' : 'You changed this here and in your account'}
        </p>
        <ul className="mt-2 space-y-1 text-muted-foreground">
          {conflict.conflicts.map((c) => (
            <li key={c.field}>
              <span className="text-foreground">{name(c.field)}</span>
              {': '}
              {es ? 'En este dispositivo' : 'On this device'} {val(c.local)}. {es ? 'Guardado en tu cuenta' : 'Saved in your account'} {val(c.remote)}.
            </li>
          ))}
        </ul>
        <div className="mt-3 flex flex-wrap gap-2">
          <button type="button" onClick={() => onResolve('local')} className="rounded-full bg-primary px-4 py-2 text-primary-foreground">
            {es ? 'Mantener los de este dispositivo' : 'Keep this device’s'}
          </button>
          <button type="button" onClick={() => onResolve('remote')} className="rounded-full border border-border px-4 py-2">
            {es ? 'Usar los guardados' : 'Use the saved ones'}
          </button>
        </div>
      </div>
    );
  }
  if (!unsynced) return null;
  return (
    <p role="status" className="mb-3 text-xs text-muted-foreground">
      {es ? 'Sin sincronizar. Se enviará cuando haya conexión.' : 'Not synced. It will be sent when you’re online.'}
    </p>
  );
}
