'use client';
import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { Icon } from '@/components/ui/Icon';
import { SyncNotice } from '@/components/ui/SyncNotice';
import { useCarePrefs } from '@/hooks/useCarePrefs';
import { useDisplayPrefs } from '@/hooks/useDisplayPrefs';
import { useBodyProfile } from '@/hooks/useBodyProfile';
import {
  ALL_DAY_SLOTS,
  ALL_DAYS,
  ALL_QUICK_ACCESS,
  CARE_PREFS_STORAGE_NAME,
  getBrowserTimezone,
  isModulePausedOnDate,
  type CareModuleId,
  type DayOfWeek,
  type DaySlot,
  type QuickAccessId,
  type SuggestionFallback,
} from '@/lib/carePrefs';
import {
  DISCREET_NOTIF_CHANGED_EVENT,
  getNotificationDeliveryStatus,
  loadNotificationPrefs,
  type NotificationDeliveryStatus,
} from '@/lib/privacy/notificationPrefs';
import { toISODate } from '@/lib/cycle/cycleEngine';
import { Segmented, SwitchRow, btnMuted, btnSoft } from './components/SettingsComponents';

interface Props {
  language: 'es' | 'en';
  onOpenDisplayTab?: () => void;
}

const MODULE_META: Record<CareModuleId, { icon: string; es: string; en: string; descEs: string; descEn: string }> = {
  nutrition: {
    icon: 'restaurant',
    es: 'Alimentación',
    en: 'Nutrition',
    descEs: 'Comidas de hoy, despensa, recetas y compras',
    descEn: 'Today’s meals, kitchen, recipes and shopping',
  },
  movement: {
    icon: 'fitness_center',
    es: 'Movimiento',
    en: 'Movement',
    descEs: 'Rutinas, sesiones y actividad semanal',
    descEn: 'Routines, sessions and weekly activity',
  },
  skin: {
    icon: 'spa',
    es: 'Piel',
    en: 'Skin',
    descEs: 'Tocador, pasos AM/PM, notas y fotos privadas',
    descEn: 'Shelf, AM/PM steps, notes and private photos',
  },
  habits: {
    icon: 'check_circle',
    es: 'Hábitos',
    en: 'Habits',
    descEs: 'Agua, sueño, atención plena y hábitos propios',
    descEn: 'Water, sleep, mindfulness and custom habits',
  },
};

const QUICK_ACCESS_META: Record<QuickAccessId, { icon: string; es: string; en: string; href: string }> = {
  nutrition: { icon: 'restaurant', es: 'Hoy comida', en: 'Meals today', href: '/nutrition' },
  kitchen: { icon: 'kitchen', es: 'Mi cocina', en: 'My kitchen', href: '/nutrition?tab=kitchen' },
  recipes: { icon: 'menu_book', es: 'Recetas', en: 'Recipes', href: '/nutrition?tab=recipes' },
  planner: { icon: 'calendar_month', es: 'Plan semanal', en: 'Weekly plan', href: '/planner' },
  shopping: { icon: 'shopping_cart', es: 'Compras', en: 'Shopping', href: '/nutrition?tab=shopping' },
  movement: { icon: 'fitness_center', es: 'Movimiento', en: 'Movement', href: '/routines' },
  skin: { icon: 'spa', es: 'Mi piel', en: 'My skin', href: '/skincare' },
  habits: { icon: 'check_circle', es: 'Hábitos', en: 'Habits', href: '/skincare#habits' },
  progress: { icon: 'insights', es: 'Mi progreso', en: 'My progress', href: '/progress' },
  trends: { icon: 'monitoring', es: 'Patrones', en: 'Patterns', href: '/trends' },
  log: { icon: 'edit_calendar', es: 'Registrar hoy', en: 'Log today', href: '/log' },
};

const DAY_LABELS: Record<DayOfWeek, { es: string; en: string }> = {
  1: { es: 'L', en: 'M' },
  2: { es: 'M', en: 'T' },
  3: { es: 'X', en: 'W' },
  4: { es: 'J', en: 'T' },
  5: { es: 'V', en: 'F' },
  6: { es: 'S', en: 'S' },
  0: { es: 'D', en: 'S' },
};

const SLOT_LABELS: Record<DaySlot, { es: string; en: string }> = {
  morning: { es: 'Mañana', en: 'Morning' },
  afternoon: { es: 'Tarde', en: 'Afternoon' },
  evening: { es: 'Noche', en: 'Evening' },
  anytime: { es: 'Cuando quieras', en: 'Anytime' },
};

const FALLBACK_LABELS: Record<SuggestionFallback, { es: string; en: string }> = {
  energy: { es: 'Energía', en: 'Energy' },
  schedule: { es: 'Horario', en: 'Schedule' },
  manual: { es: 'Manual', en: 'Manual' },
};

export const CustomizeSettings: React.FC<Props> = ({ language, onOpenDisplayTab }) => {
  const es = language === 'es';
  const lang = es ? 'es' : 'en';
  const { prefs, moduleOrder, update, updateModule, reorderModule, reset, getModule } = useCarePrefs();
  const { hidePredictions } = useDisplayPrefs();
  const body = useBodyProfile();
  const [expanded, setExpanded] = useState<CareModuleId | null>(null);
  const [pauseOfferFor, setPauseOfferFor] = useState<CareModuleId | null>(null);
  const [resetDone, setResetDone] = useState(false);
  const [notifStatus, setNotifStatus] = useState<NotificationDeliveryStatus>('default');
  const [discreetNotif, setDiscreetNotif] = useState(true);
  const todayISO = toISODate(new Date());
  const detectedTimezone = getBrowserTimezone();
  const effectiveTimezone = prefs.timezone ?? detectedTimezone;

  useEffect(() => {
    const syncNotif = () => {
      setNotifStatus(getNotificationDeliveryStatus());
      setDiscreetNotif(loadNotificationPrefs().discreet);
    };
    syncNotif();
    window.addEventListener(DISCREET_NOTIF_CHANGED_EVENT, syncNotif);
    return () => window.removeEventListener(DISCREET_NOTIF_CHANGED_EVENT, syncNotif);
  }, []);

  const toggleModuleEnabled = (id: CareModuleId, nextEnabled: boolean) => {
    const current = getModule(id);
    updateModule(id, { enabled: nextEnabled });
    if (!nextEnabled && current.reminderEnabled) {
      setPauseOfferFor(id);
    } else if (nextEnabled && pauseOfferFor === id) {
      setPauseOfferFor(null);
    }
  };

  const toggleDay = (id: CareModuleId, day: DayOfWeek) => {
    const current = getModule(id).days;
    const exists = current.includes(day);
    const next = exists ? current.filter((d) => d !== day) : [...current, day];
    // Keep at least one day selected; to hide the module use its main toggle or pause date.
    if (next.length === 0) return;
    updateModule(id, { days: next });
  };

  const handleToggleReminder = async (id: CareModuleId, nextEnabled: boolean) => {
    if (!nextEnabled) {
      updateModule(id, { reminderEnabled: false });
      return;
    }
    // Only ask for browser notification permission on explicit user action.
    if (typeof window !== 'undefined' && 'Notification' in window && Notification.permission === 'default') {
      try {
        const result = await Notification.requestPermission();
        setNotifStatus(result);
        if (result !== 'granted') {
          updateModule(id, { reminderEnabled: false });
          return;
        }
      } catch {
        setNotifStatus(getNotificationDeliveryStatus());
        updateModule(id, { reminderEnabled: false });
        return;
      }
    }
    const currentStatus = getNotificationDeliveryStatus();
    setNotifStatus(currentStatus);
    updateModule(id, { reminderEnabled: currentStatus !== 'denied' && currentStatus !== 'unsupported' });
  };

  const toggleQuickAccess = (id: QuickAccessId) => {
    const exists = prefs.quickAccess.includes(id);
    const next = exists
      ? prefs.quickAccess.filter((x) => x !== id)
      : [...prefs.quickAccess, id];
    update({ quickAccess: next });
  };

  const toggleProgressIndicator = (id: CareModuleId) => {
    const exists = prefs.progressIndicators.includes(id);
    const next = exists
      ? prefs.progressIndicators.filter((x) => x !== id)
      : [...prefs.progressIndicators, id];
    update({ progressIndicators: next });
  };

  const handleReset = () => {
    reset();
    setPauseOfferFor(null);
    setResetDone(true);
    window.setTimeout(() => setResetDone(false), 3000);
  };

  const activeModules = moduleOrder.filter((id) => getModule(id).enabled);
  const pausedModules = moduleOrder.filter((id) => getModule(id).enabled && isModulePausedOnDate(prefs, id, todayISO));
  const hiddenModules = moduleOrder.filter((id) => !getModule(id).enabled);
  const effectiveSuggestionMode =
    prefs.cycleSuggestions && !hidePredictions ? 'phase' : prefs.suggestionFallback;

  const deliveryLabel =
    notifStatus === 'granted'
      ? es ? 'Avisos permitidos en este dispositivo' : 'Notifications allowed on this device'
      : notifStatus === 'denied'
        ? es ? 'Avisos bloqueados en el navegador' : 'Notifications blocked in browser'
        : notifStatus === 'unsupported'
          ? es ? 'Este dispositivo no admite avisos del navegador' : 'Browser notifications not supported'
          : es ? 'Se pedirán permisos solo si activas un aviso' : 'Permission is asked only when you enable a reminder';

  return (
    <div className="flex flex-col gap-6">
      <SyncNotice name={CARE_PREFS_STORAGE_NAME} language={language} />

      {/* 1. Modules order, visibility, schedule, pause and voluntary reminders */}
      <section className="flex flex-col gap-3" aria-labelledby="care-modules-heading">
        <div>
          <h3 id="care-modules-heading" className="text-base font-bold text-foreground">
            {es ? 'Módulos de cuidado y orden' : 'Care modules and order'}
          </h3>
          <p className="text-sm text-muted-foreground">
            {es
              ? 'Activa, oculta u ordena las áreas que quieres ver. Ocultar un módulo nunca borra tu historial.'
              : 'Show, hide or reorder the areas you want to see. Hiding a module never deletes your history.'}
          </p>
        </div>

        <ul className="flex flex-col gap-3">
          {moduleOrder.map((id, idx) => {
            const meta = MODULE_META[id];
            const mod = getModule(id);
            const isOpen = expanded === id;
            const paused = isModulePausedOnDate(prefs, id, todayISO);
            return (
              <li key={id} className="rounded-3xl bg-secondary p-4 sm:p-5 flex flex-col gap-3">
                <div className="flex items-center gap-3">
                  <span className="size-11 shrink-0 rounded-2xl bg-card border border-border/70 flex items-center justify-center text-primary">
                    <Icon name={meta.icon} size={20} />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="font-bold text-foreground">{meta[lang]}</p>
                      {!mod.enabled && (
                        <span className="rounded-full bg-muted px-2.5 py-0.5 text-xs font-medium text-muted-foreground">
                          {es ? 'Oculto' : 'Hidden'}
                        </span>
                      )}
                      {mod.enabled && paused && (
                        <span className="rounded-full bg-durazno-soft px-2.5 py-0.5 text-xs font-semibold text-durazno-ink">
                          {es ? `En pausa hasta ${mod.pausedUntil}` : `Paused until ${mod.pausedUntil}`}
                        </span>
                      )}
                      {mod.enabled && mod.reminderEnabled && (
                        <span className="rounded-full bg-verde-soft px-2.5 py-0.5 text-xs font-semibold text-verde-ink">
                          {mod.reminderTime}
                        </span>
                      )}
                    </div>
                    <p className="text-xs sm:text-sm text-muted-foreground">{es ? meta.descEs : meta.descEn}</p>
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => reorderModule(id, 'up')}
                      disabled={idx === 0}
                      aria-label={es ? `Subir ${meta.es}` : `Move ${meta.en} up`}
                      className="size-11 rounded-full flex items-center justify-center text-foreground hover:bg-card disabled:opacity-30"
                    >
                      <Icon name="arrow_upward" size={18} />
                    </button>
                    <button
                      type="button"
                      onClick={() => reorderModule(id, 'down')}
                      disabled={idx === moduleOrder.length - 1}
                      aria-label={es ? `Bajar ${meta.es}` : `Move ${meta.en} down`}
                      className="size-11 rounded-full flex items-center justify-center text-foreground hover:bg-card disabled:opacity-30"
                    >
                      <Icon name="arrow_downward" size={18} />
                    </button>
                    <label className="relative inline-flex items-center cursor-pointer ml-1">
                      <span className="sr-only">{es ? `Mostrar ${meta.es}` : `Show ${meta.en}`}</span>
                      <input
                        type="checkbox"
                        role="switch"
                        className="peer sr-only"
                        checked={mod.enabled}
                        onChange={(e) => toggleModuleEnabled(id, e.target.checked)}
                      />
                      <span
                        aria-hidden="true"
                        className="block w-[3.25rem] h-8 rounded-full border transition-colors bg-rosa-soft border-border-empty peer-checked:bg-primary peer-checked:border-primary peer-focus-visible:ring-2 peer-focus-visible:ring-primary peer-focus-visible:ring-offset-2 ring-offset-background after:absolute after:top-1 after:left-1 after:size-6 after:rounded-full after:bg-card after:shadow after:transition-transform peer-checked:after:translate-x-5"
                      />
                    </label>
                  </div>
                </div>

                {pauseOfferFor === id && !mod.enabled && mod.reminderEnabled && (
                  <div
                    role="status"
                    className="rounded-2xl bg-durazno-soft/70 px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-sm text-durazno-ink"
                  >
                    <span>
                      {es
                        ? `¿Pausar también los avisos de ${meta.es.toLowerCase()}?`
                        : `Pause ${meta.en.toLowerCase()} reminders too?`}
                    </span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          updateModule(id, { reminderEnabled: false });
                          setPauseOfferFor(null);
                        }}
                        className="min-h-10 px-4 rounded-full bg-foreground text-background text-xs font-bold"
                      >
                        {es ? 'Pausar avisos' : 'Pause reminders'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setPauseOfferFor(null)}
                        className="min-h-10 px-3 rounded-full text-xs font-semibold hover:underline"
                      >
                        {es ? 'Mantener' : 'Keep'}
                      </button>
                    </div>
                  </div>
                )}

                <div className="flex items-center justify-between gap-2 pt-1">
                  <span className="text-xs text-muted-foreground">
                    {SLOT_LABELS[mod.slot][lang]} · {mod.days.length >= 7 ? (es ? 'Todos los días' : 'Every day') : `${mod.days.length} ${es ? 'días/sem' : 'days/wk'}`}
                  </span>
                  <button
                    type="button"
                    onClick={() => setExpanded(isOpen ? null : id)}
                    aria-expanded={isOpen}
                    className="min-h-10 inline-flex items-center gap-1 px-3 rounded-full text-xs font-semibold text-foreground hover:bg-card"
                  >
                    <Icon name={isOpen ? 'expand_less' : 'tune'} size={16} />
                    {isOpen ? (es ? 'Cerrar horarios' : 'Close schedule') : (es ? 'Horarios y avisos' : 'Schedule & reminders')}
                  </button>
                </div>

                {isOpen && (
                  <div className="rounded-2xl bg-card border border-border/70 p-4 flex flex-col gap-4">
                    <div className="flex flex-col gap-2">
                      <span className="text-xs font-bold text-foreground">{es ? 'Días activos' : 'Active days'}</span>
                      <div className="flex flex-wrap gap-1.5" role="group" aria-label={es ? 'Días activos' : 'Active days'}>
                        {ALL_DAYS.map((day) => {
                          const selected = mod.days.includes(day);
                          return (
                            <button
                              key={day}
                              type="button"
                              aria-pressed={selected}
                              onClick={() => toggleDay(id, day)}
                              className={`min-w-11 min-h-11 rounded-full text-sm font-semibold border transition-colors ${
                                selected
                                  ? 'bg-foreground text-background border-foreground'
                                  : 'bg-secondary text-muted-foreground border-transparent hover:text-foreground'
                              }`}
                            >
                              {DAY_LABELS[day][lang]}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <Segmented
                      label={es ? 'Franja preferida' : 'Preferred time slot'}
                      name={`slot-${id}`}
                      value={mod.slot}
                      options={ALL_DAY_SLOTS.map((s) => ({ id: s, label: SLOT_LABELS[s][lang] }))}
                      onChange={(slot) => updateModule(id, { slot })}
                    />

                    <div className="flex flex-wrap items-end gap-3">
                      <label className="flex flex-col gap-1.5 text-xs font-bold text-foreground">
                        {es ? 'Pausar hasta (opcional)' : 'Pause until (optional)'}
                        <input
                          type="date"
                          value={mod.pausedUntil ?? ''}
                          onChange={(e) => updateModule(id, { pausedUntil: e.target.value || null })}
                          className="min-h-11 rounded-full bg-secondary px-4 text-sm font-normal text-foreground border border-transparent focus:outline-none focus:border-primary"
                        />
                      </label>
                      {mod.pausedUntil && (
                        <button
                          type="button"
                          onClick={() => updateModule(id, { pausedUntil: null })}
                          className="min-h-11 px-4 rounded-full bg-secondary text-xs font-semibold text-foreground hover:bg-surface-hover"
                        >
                          {es ? 'Reanudar' : 'Resume'}
                        </button>
                      )}
                    </div>

                    <div className="border-t border-border/70 pt-3 flex flex-col gap-2.5">
                      <SwitchRow
                        title={es ? 'Aviso voluntario' : 'Voluntary reminder'}
                        description={deliveryLabel}
                        checked={mod.reminderEnabled}
                        onChange={(checked) => void handleToggleReminder(id, checked)}
                      />
                      {mod.reminderEnabled && (
                        <div className="flex flex-wrap items-center gap-3 px-2">
                          <label className="flex items-center gap-2 text-sm text-foreground">
                            <span>{es ? 'Hora' : 'Time'}</span>
                            <input
                              type="time"
                              value={mod.reminderTime}
                              onChange={(e) => updateModule(id, { reminderTime: e.target.value })}
                              className="min-h-11 rounded-full bg-secondary px-4 text-sm text-foreground"
                            />
                          </label>
                          <span className="text-xs text-muted-foreground">
                            {discreetNotif
                              ? es ? 'Modo discreto activo (oculta detalles).' : 'Discreet mode on (hides details).'
                              : es ? 'Modo estándar.' : 'Standard mode.'}
                          </span>
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      </section>

      {/* 2. Cycle suggestions & fallback */}
      <section className="flex flex-col gap-3" aria-labelledby="care-cycle-heading">
        <div>
          <h3 id="care-cycle-heading" className="text-base font-bold text-foreground">
            {es ? 'Sugerencias según tu ciclo' : 'Cycle-based suggestions'}
          </h3>
          <p className="text-sm text-muted-foreground">
            {es
              ? 'Solo se usan si tienes una fase fiable y las predicciones activadas.'
              : 'Used only when you have a reliable phase and predictions are enabled.'}
          </p>
        </div>

        <SwitchRow
          title={es ? 'Adaptar ideas a mi fase del ciclo' : 'Adapt ideas to my cycle phase'}
          description={
            hidePredictions
              ? es
                ? 'Las predicciones están ocultas en Visualización; se usará la opción alternativa.'
                : 'Predictions are hidden in Display; your fallback option will be used.'
              : es
                ? 'Si faltan datos o hay pausa, usamos tu opción alternativa.'
                : 'When data is missing or paused, we use your fallback option.'
          }
          checked={prefs.cycleSuggestions}
          onChange={(checked) => update({ cycleSuggestions: checked })}
        />

        <div className="rounded-3xl bg-secondary p-4 sm:p-5">
          <Segmented
            onMuted
            label={es ? 'Cuando no se use la fase, sugerir según' : 'When phase is off, suggest by'}
            name="suggestion-fallback"
            value={prefs.suggestionFallback}
            options={(['energy', 'schedule', 'manual'] as SuggestionFallback[]).map((id) => ({
              id,
              label: FALLBACK_LABELS[id][lang],
            }))}
            onChange={(suggestionFallback) => update({ suggestionFallback })}
          />
        </div>
      </section>

      {/* 3. Quick access & progress indicators */}
      <section className="flex flex-col gap-4" aria-labelledby="care-shortcuts-heading">
        <div>
          <h3 id="care-shortcuts-heading" className="text-base font-bold text-foreground">
            {es ? 'Accesos rápidos e indicadores' : 'Quick access and indicators'}
          </h3>
          <p className="text-sm text-muted-foreground">
            {es
              ? 'Elige los atajos de Inicio y qué áreas destacar en Mi progreso.'
              : 'Pick your Home shortcuts and which areas to highlight in My progress.'}
          </p>
        </div>

        <div className="rounded-3xl bg-secondary p-4 sm:p-5 flex flex-col gap-3">
          <span className="text-sm font-bold text-foreground">{es ? 'Accesos rápidos' : 'Quick access'}</span>
          <div className="flex flex-wrap gap-2">
            {ALL_QUICK_ACCESS.map((id) => {
              const selected = prefs.quickAccess.includes(id);
              const meta = QUICK_ACCESS_META[id];
              return (
                <button
                  key={id}
                  type="button"
                  aria-pressed={selected}
                  onClick={() => toggleQuickAccess(id)}
                  className={`min-h-11 px-4 rounded-full inline-flex items-center gap-2 text-sm font-medium border transition-colors ${
                    selected
                      ? 'bg-foreground text-background border-foreground'
                      : 'bg-card text-foreground border-border hover:bg-surface-hover'
                  }`}
                >
                  <Icon name={meta.icon} size={16} />
                  <span>{meta[lang]}</span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="rounded-3xl bg-secondary p-4 sm:p-5 flex flex-col gap-3">
          <span className="text-sm font-bold text-foreground">{es ? 'Indicadores de progreso' : 'Progress indicators'}</span>
          <div className="flex flex-wrap gap-2">
            {(['nutrition', 'movement', 'skin', 'habits'] as CareModuleId[]).map((id) => {
              const selected = prefs.progressIndicators.includes(id);
              const meta = MODULE_META[id];
              return (
                <button
                  key={id}
                  type="button"
                  aria-pressed={selected}
                  onClick={() => toggleProgressIndicator(id)}
                  className={`min-h-11 px-4 rounded-full inline-flex items-center gap-2 text-sm font-medium border transition-colors ${
                    selected
                      ? 'bg-foreground text-background border-foreground'
                      : 'bg-card text-foreground border-border hover:bg-surface-hover'
                  }`}
                >
                  <Icon name={meta.icon} size={16} />
                  <span>{meta[lang]}</span>
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {/* 4. Timezone & existing source-of-truth links/editors */}
      <section className="flex flex-col gap-3" aria-labelledby="care-sources-heading">
        <div>
          <h3 id="care-sources-heading" className="text-base font-bold text-foreground">
            {es ? 'Tus datos y horarios (sin duplicar copias)' : 'Your data and schedules (single source)'}
          </h3>
          <p className="text-sm text-muted-foreground">
            {es
              ? 'Cada ajuste vive en su lugar original para que todo coincida.'
              : 'Each setting stays in its original source so everything matches.'}
          </p>
        </div>

        <div className="rounded-3xl bg-secondary p-4 sm:p-5 flex flex-col gap-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="text-sm font-bold text-foreground">{es ? 'Zona horaria de tus horarios' : 'Schedule timezone'}</p>
              <p className="text-xs text-muted-foreground">{effectiveTimezone}</p>
            </div>
            {prefs.timezone !== detectedTimezone && (
              <button
                type="button"
                onClick={() => update({ timezone: detectedTimezone })}
                className="min-h-10 px-4 rounded-full bg-card border border-border text-xs font-semibold text-foreground hover:bg-surface-hover"
              >
                {es ? 'Usar la del dispositivo' : 'Use device timezone'}
              </button>
            )}
          </div>

          <div className="border-t border-border/60 pt-3 flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-sm font-bold text-foreground">{es ? 'Horarios de comida' : 'Meal schedule'}</p>
              <p className="text-xs text-muted-foreground">
                {es ? 'Guardado en tu perfil corporal.' : 'Stored in your body profile.'}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Segmented
                hideLabel
                onMuted
                label={es ? 'Comidas al día' : 'Meals per day'}
                name="customize-meals-per-day"
                value={String(body.profile.mealsPerDay ?? 4) as '3' | '4'}
                options={[
                  { id: '3', label: es ? '3 comidas' : '3 meals' },
                  { id: '4', label: es ? '4 comidas' : '4 meals' },
                ]}
                onChange={(val) => void body.save({ mealsPerDay: Number(val) as 3 | 4 })}
              />
              <label className="sr-only" htmlFor="customize-first-meal">{es ? 'Hora de la primera comida' : 'First meal time'}</label>
              <input
                id="customize-first-meal"
                type="time"
                value={body.profile.firstMealTime ?? '08:00'}
                onChange={(e) => void body.save({ firstMealTime: e.target.value })}
                className="min-h-11 rounded-full bg-card border border-border px-4 text-sm text-foreground"
              />
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          <Link href="/nutrition?tab=preferences" className={btnSoft}>
            <Icon name="restaurant" size={18} />
            {es ? 'Gustos y alergias' : 'Likes & allergies'}
          </Link>
          <Link href="/planner" className={btnSoft}>
            <Icon name="group" size={18} />
            {es ? 'Porciones del hogar' : 'Household servings'}
          </Link>
          <Link href="/skincare" className={btnSoft}>
            <Icon name="check_circle" size={18} />
            {es ? 'Objetivos de hábitos' : 'Habit goals'}
          </Link>
          <Link href="/medications" className={btnSoft}>
            <Icon name="medication" size={18} />
            {es ? 'Avisos de medicación' : 'Medication reminders'}
          </Link>
        </div>

        {onOpenDisplayTab && (
          <button type="button" onClick={onOpenDisplayTab} className={`${btnMuted} w-fit`}>
            <Icon name="visibility" size={18} />
            {es ? 'Modo sin números y predicciones' : 'No-numbers mode and predictions'}
          </button>
        )}
      </section>

      {/* 5. Live preview & safe reset */}
      <section className="rounded-3xl border border-border bg-card p-5 flex flex-col gap-3" aria-label={es ? 'Vista previa' : 'Preview'}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-base font-bold text-foreground">{es ? 'Vista previa de tu inicio' : 'Preview of your home'}</h3>
          <span className="rounded-full bg-secondary px-3 py-1 text-xs font-semibold text-foreground">
            {effectiveSuggestionMode === 'phase'
              ? es ? 'Sugerencias por fase' : 'Phase suggestions'
              : `${es ? 'Sugerencias por' : 'Suggestions by'} ${FALLBACK_LABELS[effectiveSuggestionMode][lang].toLowerCase()}`}
          </span>
        </div>

        {activeModules.length > 0 ? (
          <div className="flex flex-wrap gap-2">
            {activeModules.map((id, i) => (
              <span
                key={id}
                className="inline-flex items-center gap-1.5 rounded-full bg-verde-soft text-verde-ink px-3.5 py-1.5 text-sm font-semibold"
              >
                <span className="tabular-nums text-xs opacity-75">{i + 1}.</span>
                <Icon name={MODULE_META[id].icon} size={16} />
                {MODULE_META[id][lang]}
              </span>
            ))}
          </div>
        ) : (
          <p className="text-sm text-muted-foreground">
            {es ? 'Todos los módulos de cuidado están ocultos.' : 'All care modules are hidden.'}
          </p>
        )}

        {(hiddenModules.length > 0 || pausedModules.length > 0) && (
          <p className="text-xs text-muted-foreground">
            {hiddenModules.length > 0 && (
              <span>
                {es ? 'Ocultos: ' : 'Hidden: '}
                {hiddenModules.map((id) => MODULE_META[id][lang]).join(', ')}.{' '}
              </span>
            )}
            {pausedModules.length > 0 && (
              <span>
                {es ? 'En pausa hoy: ' : 'Paused today: '}
                {pausedModules.map((id) => MODULE_META[id][lang]).join(', ')}.
              </span>
            )}
          </p>
        )}

        <div className="pt-2 flex flex-wrap items-center gap-3">
          <button type="button" onClick={handleReset} className={btnSoft}>
            <Icon name="restart_alt" size={18} />
            {es ? 'Restaurar disposición inicial' : 'Restore default layout'}
          </button>
          <span className="text-xs text-muted-foreground" aria-live="polite">
            {resetDone
              ? es ? 'Disposición restaurada. Tu historial sigue intacto.' : 'Layout restored. Your history is untouched.'
              : es ? 'Restaurar no borra ningún registro.' : 'Restoring never deletes any records.'}
          </span>
        </div>
      </section>
    </div>
  );
};

export default CustomizeSettings;
