export const DISCREET_NOTIF_KEY = 'cycle_sync_discreet_notifications';
export const DISCREET_NOTIF_CHANGED_EVENT = 'cycle-sync-discreet-notif-changed';

export interface NotificationPrefs {
  /** When true, notifications hide medication names and sensitive details on the lock screen. */
  discreet: boolean;
}

export const DEFAULT_NOTIFICATION_PREFS: NotificationPrefs = {
  discreet: true,
};

export function loadNotificationPrefs(): NotificationPrefs {
  try {
    const raw = globalThis.localStorage?.getItem(DISCREET_NOTIF_KEY);
    if (raw === null || raw === undefined) return { ...DEFAULT_NOTIFICATION_PREFS };
    const parsed = JSON.parse(raw) as Partial<NotificationPrefs>;
    return {
      discreet: typeof parsed.discreet === 'boolean' ? parsed.discreet : true,
    };
  } catch {
    return { ...DEFAULT_NOTIFICATION_PREFS };
  }
}

export function saveNotificationPrefs(prefs: NotificationPrefs): void {
  try {
    globalThis.localStorage?.setItem(DISCREET_NOTIF_KEY, JSON.stringify({ discreet: prefs.discreet }));
  } catch {
    // Storage blocked or full.
  }
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(DISCREET_NOTIF_CHANGED_EVENT, { detail: prefs }));
  }
}

export function buildMedicationNotificationCopy(options: {
  discreet: boolean;
  es: boolean;
  medicationName?: string;
}): { title: string; body: string } {
  const { discreet, es, medicationName } = options;
  if (discreet || !medicationName?.trim()) {
    return es
      ? { title: 'Recordatorio de cuidado', body: 'Tienes un recordatorio pendiente en Azela.' }
      : { title: 'Care reminder', body: 'You have a pending reminder in Azela.' };
  }
  const cleanName = medicationName.trim();
  return es
    ? { title: 'Recordatorio en Azela', body: `Hora de registrar: ${cleanName}.` }
    : { title: 'Azela reminder', body: `Time to log: ${cleanName}.` };
}

export type NotificationDeliveryStatus = 'granted' | 'denied' | 'default' | 'unsupported';

export function getNotificationDeliveryStatus(): NotificationDeliveryStatus {
  if (typeof window === 'undefined' || !('Notification' in window)) return 'unsupported';
  return Notification.permission;
}

export function buildCareModuleNotificationCopy(options: {
  discreet: boolean;
  es: boolean;
  moduleLabel?: string;
}): { title: string; body: string } {
  const { discreet, es, moduleLabel } = options;
  if (discreet || !moduleLabel?.trim()) {
    return es
      ? { title: 'Recordatorio de cuidado', body: 'Tienes un espacio reservado en Azela.' }
      : { title: 'Care reminder', body: 'You have a reserved moment in Azela.' };
  }
  const cleanLabel = moduleLabel.trim();
  return es
    ? { title: 'Recordatorio en Azela', body: `Momento para tu rutina de ${cleanLabel}.` }
    : { title: 'Azela reminder', body: `Time for your ${cleanLabel} routine.` };
}
