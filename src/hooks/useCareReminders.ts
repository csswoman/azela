'use client';
import { useEffect } from 'react';
import { useCarePrefs } from '@/hooks/useCarePrefs';
import { useAppStore } from '@/stores/appStore';
import { ALL_CARE_MODULES, getModulePrefs, isModuleScheduledOnDate } from '@/lib/carePrefs';
import { buildCareModuleNotificationCopy, loadNotificationPrefs } from '@/lib/privacy/notificationPrefs';
import { toISODate } from '@/lib/planner/week';

export function useCareReminders() {
  const userId = useAppStore((s) => s.user?.id ?? null);
  const { prefs } = useCarePrefs();
  useEffect(() => {
    if (!userId || typeof Notification === 'undefined' || Notification.permission !== 'granted') return;
    let cancelled = false;
    let timers: ReturnType<typeof setTimeout>[] = [];
    const schedule = () => {
      timers.forEach(clearTimeout);
      timers = [];
      const now = new Date();
      const date = toISODate(now);
      for (const id of ALL_CARE_MODULES) {
        const module = getModulePrefs(prefs, id);
        if (!module.reminderEnabled || !isModuleScheduledOnDate(prefs, id, date)) continue;
        const [hour, minute] = module.reminderTime.split(':').map(Number);
        const due = new Date(now.getFullYear(), now.getMonth(), now.getDate(), hour, minute).getTime();
        if (due < now.getTime()) continue;
        timers.push(setTimeout(async () => {
          if (cancelled || Notification.permission !== 'granted') return;
          const key = `care-notified:${userId}:${date}:${id}`;
          try { if (localStorage.getItem(key)) return; localStorage.setItem(key, '1'); } catch { /* unavailable */ }
          const es = document.documentElement.lang.startsWith('es');
          const labels = es ? { nutrition: 'alimentación', movement: 'movimiento', skin: 'piel', habits: 'hábitos' } : { nutrition: 'nutrition', movement: 'movement', skin: 'skin care', habits: 'habits' };
          const { title, body } = buildCareModuleNotificationCopy({ discreet: loadNotificationPrefs().discreet, es, moduleLabel: labels[id] });
          const registration = await navigator.serviceWorker?.getRegistration();
          if (cancelled) return;
          if (registration) await registration.showNotification(title, { body, tag: key, data: { url: '/' } });
          else new Notification(title, { body, tag: key });
        }, due - now.getTime()));
      }
      timers.push(setTimeout(schedule, new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1).getTime() - now.getTime() + 1000));
    };
    schedule();
    const visible = () => { if (document.visibilityState === 'visible') schedule(); };
    document.addEventListener('visibilitychange', visible);
    return () => { cancelled = true; timers.forEach(clearTimeout); document.removeEventListener('visibilitychange', visible); };
  }, [userId, prefs]);
}
