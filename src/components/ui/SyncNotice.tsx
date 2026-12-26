'use client';
import { useSyncStatus } from '@/lib/sync/syncStatus';

const FIELDS: Record<string, { es: string; en: string }> = {
  hideNumbers: { es: 'Modo sin números', en: 'No-numbers mode' },
  hidePredictions: { es: 'Ocultar predicciones', en: 'Hide predictions' },
  moduleOrder: { es: 'Orden de módulos', en: 'Module order' },
  cycleSuggestions: { es: 'Sugerencias por ciclo', en: 'Cycle suggestions' },
  suggestionFallback: { es: 'Alternativa de sugerencias', en: 'Suggestion fallback' },
  nutritionEnabled: { es: 'Alimentación', en: 'Nutrition' },
  movementEnabled: { es: 'Movimiento', en: 'Movement' },
  skinEnabled: { es: 'Piel', en: 'Skin' },
  habitsEnabled: { es: 'Hábitos', en: 'Habits' },
  nutritionReminderTime: { es: 'Hora aviso alimentación', en: 'Nutrition reminder time' },
  movementReminderTime: { es: 'Hora aviso movimiento', en: 'Movement reminder time' },
  skinReminderTime: { es: 'Hora aviso piel', en: 'Skin reminder time' },
  habitsReminderTime: { es: 'Hora aviso hábitos', en: 'Habits reminder time' },
  quickAccess: { es: 'Accesos rápidos', en: 'Quick access' },
  progressIndicators: { es: 'Indicadores de progreso', en: 'Progress indicators' },
  timezone: { es: 'Zona horaria', en: 'Timezone' },
  heightCm: { es: 'Altura', en: 'Height' },
  startWeightKg: { es: 'Peso inicial', en: 'Starting weight' },
  startDate: { es: 'Fecha de inicio', en: 'Start date' },
  mealsPerDay: { es: 'Comidas al día', en: 'Meals per day' },
  firstMealTime: { es: 'Hora de la primera comida', en: 'First meal time' },
  goalWeightKg: { es: 'Peso objetivo', en: 'Goal weight' },
  answers: { es: 'Cuestionario', en: 'Questionnaire' },
  glucose: { es: 'Glucosa o HbA1c', en: 'Glucose or HbA1c' },
  lipids: { es: 'Perfil lipídico', en: 'Lipid profile' },
  blood_pressure: { es: 'Presión arterial', en: 'Blood pressure' },
  vitamin_b12: { es: 'Vitamina B12', en: 'Vitamin B12' },
  focusHabits: { es: 'Hábitos', en: 'Habits' },
};

/** A check-up's agreed date and external exam, the two things a person compares between devices. */
const showCheckup = (v: { agreedDueDate?: unknown; externalCompletedDate?: unknown; pendingReview?: unknown }, es: boolean) => [
  v.agreedDueDate ? `${es ? 'fecha acordada' : 'agreed date'} ${v.agreedDueDate}` : (es ? 'sin fecha acordada' : 'no agreed date'),
  v.externalCompletedDate && `${es ? 'examen externo' : 'external exam'} ${v.externalCompletedDate}`,
  v.pendingReview === true && (es ? 'por revisar' : 'to review'),
].filter(Boolean).join(', ');

const show = (v: unknown, es: boolean) =>
  v && typeof v === 'object' && 'agreedDueDate' in v ? showCheckup(v, es) : v === null || v === undefined || v === '' ? (es ? 'Sin elegir' : 'Not set') : typeof v === 'object' && !Array.isArray(v) ? (es ? 'otras respuestas' : 'other answers') : v === true ? (es ? 'Sí' : 'On') : v === false ? (es ? 'No' : 'Off') : String(v);

/** "Not synced" line or conflict card for one synced value (`name` is its storage name). */
export function SyncNotice({ name, language }: { name: string; language: 'es' | 'en' }) {
  const item = useSyncStatus((s) => s.items[name]);
  const es = language === 'es';
  if (!item) return null;
  if (item.conflicts) {
    return (
      <div role="alert" className="mb-4 rounded-2xl border border-border bg-card p-4 text-sm">
        <p className="font-semibold text-foreground">{es ? 'Cambiaste esto aquí y también en tu cuenta' : 'You changed this here and in your account'}</p>
        <ul className="mt-2 space-y-1 text-muted-foreground">
          {item.conflicts.map((c) => (
            <li key={c.field}>
              <span className="text-foreground">{FIELDS[c.field]?.[language] ?? c.field}</span>
              {': '}
              {es ? 'En este dispositivo' : 'On this device'} {show(c.local, es)}. {es ? 'Guardado en tu cuenta' : 'Saved in your account'} {show(c.remote, es)}.
            </li>
          ))}
        </ul>
        <div className="mt-3 flex flex-wrap gap-2">
          <button type="button" onClick={() => item.resolve('local')} className="rounded-full bg-primary px-4 py-2 text-primary-foreground">
            {es ? 'Mantener los de este dispositivo' : 'Keep this device’s'}
          </button>
          <button type="button" onClick={() => item.resolve('remote')} className="rounded-full border border-border px-4 py-2">
            {es ? 'Usar los guardados' : 'Use the saved ones'}
          </button>
        </div>
      </div>
    );
  }
  if (!item.unsynced) return null;
  return (
    <p role="status" className="mb-3 text-xs text-muted-foreground">
      {es ? 'Sin sincronizar. Se enviará cuando haya conexión.' : 'Not synced. It will be sent when you’re online.'}
    </p>
  );
}
