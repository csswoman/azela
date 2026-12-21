'use client';
import React, { useCallback, useEffect, useState } from 'react';
import { useLanguage } from '@/i18n/LanguageContext';
import { supabase } from '@/lib/supabase';
import { db } from '@/lib/offlineDb';
import { useAppStore } from '@/stores/appStore';
import { revokeAiConsent, updateAiConsents } from '@/lib/ai/consent';
import { AI_CONSENT_SCOPES, AI_CONSENT_SCOPE_META, type AiConsentScope, type AiConsentState } from '@/lib/ai/consentKey';
import { Icon } from '@/components/ui/Icon';
import { SyncStateBadge } from '@/components/ui/SyncStateBadge';
import { SyncNotice } from '@/components/ui/SyncNotice';
import { SettingsPanel, SwitchRow, btnMuted, btnPrimary, btnSoft, inputCls } from './components/SettingsComponents';
import { PIN_CHANGED_EVENT, PIN_LOCK_NOW_EVENT } from '@/components/layout/PinLock';
import { EXPORT_TABLES, buildExport } from '@/lib/privacy/export';
import { downloadTextFile, rowsToCsv } from '@/lib/privacy/csvExport';
import {
  EXPORT_HISTORY_CHANGED_EVENT,
  clearExportHistory,
  loadExportHistory,
  recordExportEntry,
  type ExportHistoryEntry,
} from '@/lib/privacy/exportHistory';
import {
  CONSENT_HISTORY_CHANGED_EVENT,
  clearConsentHistory,
  loadConsentHistory,
  recordConsentEvent,
  type ConsentHistoryEntry,
} from '@/lib/privacy/consentHistory';
import {
  loadNotificationPrefs,
  saveNotificationPrefs,
} from '@/lib/privacy/notificationPrefs';
import {
  SELECTIVE_DELETE_CATEGORIES,
  computeDateBounds,
  isDateInBounds,
  type DateRangePreset,
  type DeleteCategoryId,
} from '@/lib/privacy/selectiveDelete';
import { purgeOrMarkPending } from '@/lib/privacy/pendingCleanup';
import {
  DEFAULT_IDLE_MINUTES, IDLE_OPTIONS, PIN_PATTERN, clearPinRecord, createPinRecord, loadPinRecord, savePinRecord,
} from '@/lib/privacy/pin';
import { requestMedicationNotifications } from '@/hooks/useMedicationReminders';
import { useSyncSummary } from '@/hooks/useSyncSummary';
import { useSyncStatus } from '@/lib/sync/syncStatus';
import { describeCurrentDevice } from '@/lib/sync/syncState';
import { RECORDS_REFRESH_EVENT } from '@/lib/sync/recordEvents';
import { clearAllLocalData } from '@/lib/signOut';

const PAGE = 1000;

async function fetchAll(table: string, userId: string): Promise<unknown[] | null> {
  const rows: unknown[] = [];
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await supabase.from(table).select('*').eq(table === 'recipes' ? 'owner_id' : 'user_id', userId).range(from, from + PAGE - 1);
    if (error) return null; // table missing (migration not applied) or not readable
    rows.push(...(data ?? []));
    if (!data || data.length < PAGE) return rows;
  }
}

type Area = 'pin' | 'notif' | 'sync' | 'ai' | 'export' | 'devices' | 'selective' | 'delete';

interface PrivacySettingsProps {
  /** null while loading. Owned by the page so the menu can show "AI on". */
  aiConsents: AiConsentState | null;
  onAiConsentsChange: (next: AiConsentState) => void;
  onOpenTab?: (tab: 'partner' | 'watch') => void;
}

const EMPTY_AI_CONSENTS: AiConsentState = { food: false, labs: false, media: false, chat: false, wellbeing: false };

const PrivacySettings: React.FC<PrivacySettingsProps> = ({ aiConsents, onAiConsentsChange, onOpenTab }) => {
  const { language } = useLanguage();
  const es = language === 'es';
  const lang: 'es' | 'en' = es ? 'es' : 'en';
  const user = useAppStore((s) => s.user);
  const userId = user?.id ?? null;

  const syncSummary = useSyncSummary();
  const syncItems = useSyncStatus((s) => s.items);
  const conflictNames = Object.entries(syncItems)
    .filter(([, item]) => item.conflicts && item.conflicts.length > 0)
    .map(([name]) => name);

  const [hasPin, setHasPin] = useState(() => loadPinRecord() !== null);
  const [pinFormOpen, setPinFormOpen] = useState(false);
  const [idle, setIdle] = useState<number>(() => loadPinRecord()?.idleMinutes ?? DEFAULT_IDLE_MINUTES);
  const [pin, setPin] = useState('');
  const [pin2, setPin2] = useState('');

  const [discreetNotif, setDiscreetNotif] = useState(() => loadNotificationPrefs().discreet);
  const [notifPermission, setNotifPermission] = useState<NotificationPermission | 'unsupported'>(() =>
    typeof Notification === 'undefined' ? 'unsupported' : Notification.permission,
  );
  const [partnerLinked, setPartnerLinked] = useState<boolean | null>(null);

  const [exporting, setExporting] = useState(false);
  const [csvCategory, setCsvCategory] = useState<string>('daily_logs');
  const [exportingCsv, setExportingCsv] = useState(false);
  const [history, setHistory] = useState<ExportHistoryEntry[]>([]);
  const [consentHistory, setConsentHistory] = useState<ConsentHistoryEntry[]>([]);
  const [quickHidden, setQuickHidden] = useState(false);

  const [sessionBusy, setSessionBusy] = useState<'others' | 'global' | null>(null);
  const [deviceLabel] = useState(() => describeCurrentDevice());

  const [delCategory, setDelCategory] = useState<DeleteCategoryId>('daily_logs');
  const [delPreset, setDelPreset] = useState<DateRangePreset>('30');
  const [delFrom, setDelFrom] = useState('');
  const [delTo, setDelTo] = useState('');
  const [delConfirmOpen, setDelConfirmOpen] = useState(false);
  const [delBusy, setDelBusy] = useState(false);

  const [deleting, setDeleting] = useState(false);
  const accountDeleted = React.useRef(false);
  const [word, setWord] = useState('');
  const [msg, setMsg] = useState<{ area: Area; ok: boolean; text: string } | null>(null);
  const [savingAi, setSavingAi] = useState(false);

  const confirmWord = es ? 'ELIMINAR' : 'DELETE';

  const Msg = ({ area }: { area: Area }) =>
    msg?.area === area ? (
      <p role={msg.ok ? 'status' : 'alert'} className={`text-sm font-medium ${msg.ok ? 'text-verde-ink' : 'text-destructive'}`}>{msg.text}</p>
    ) : null;

  const refreshHistory = useCallback(() => {
    setHistory(loadExportHistory(userId));
  }, [userId]);

  const refreshConsentHistory = useCallback(() => {
    setConsentHistory(loadConsentHistory(userId));
  }, [userId]);

  useEffect(() => {
    refreshHistory();
    refreshConsentHistory();
    window.addEventListener(EXPORT_HISTORY_CHANGED_EVENT, refreshHistory);
    window.addEventListener(CONSENT_HISTORY_CHANGED_EVENT, refreshConsentHistory);
    return () => {
      window.removeEventListener(EXPORT_HISTORY_CHANGED_EVENT, refreshHistory);
      window.removeEventListener(CONSENT_HISTORY_CHANGED_EVENT, refreshConsentHistory);
    };
  }, [refreshHistory, refreshConsentHistory]);

  useEffect(() => {
    if (!userId) {
      setPartnerLinked(false);
      return;
    }
    let active = true;
    void supabase
      .from('partner_connections')
      .select('partner_id')
      .eq('user_id', userId)
      .maybeSingle()
      .then(({ data, error }) => {
        if (active) setPartnerLinked(error ? null : Boolean(data?.partner_id));
      });
    return () => { active = false; };
  }, [userId]);

  const activeAiCount = aiConsents ? AI_CONSENT_SCOPES.filter((s) => aiConsents[s]).length : 0;
  const anyAiActive = activeAiCount > 0;

  const toggleAiScope = async (scope: AiConsentScope, enabled: boolean) => {
    setSavingAi(true);
    setMsg(null);
    const ok = await updateAiConsents({ [scope]: enabled });
    if (ok) {
      onAiConsentsChange({ ...(aiConsents ?? EMPTY_AI_CONSENTS), [scope]: enabled });
      recordConsentEvent(userId, {
        scope: `ai:${scope}`,
        labelEs: `IA · ${AI_CONSENT_SCOPE_META[scope].es.title}`,
        labelEn: `AI · ${AI_CONSENT_SCOPE_META[scope].en.title}`,
        action: enabled ? 'granted' : 'revoked',
      });
      setMsg({ area: 'ai', ok: true, text: es ? 'Preferencia de IA actualizada.' : 'AI preference updated.' });
    } else {
      setMsg({ area: 'ai', ok: false, text: es ? 'No se pudo actualizar el permiso. Inténtalo de nuevo.' : 'Could not update the permission. Try again.' });
    }
    setSavingAi(false);
  };

  const withdrawAi = async () => {
    setSavingAi(true);
    const ok = await revokeAiConsent();
    if (ok) {
      onAiConsentsChange(EMPTY_AI_CONSENTS);
      recordConsentEvent(userId, {
        scope: 'ai:all',
        labelEs: 'Todos los permisos de IA',
        labelEn: 'All AI permissions',
        action: 'revoked',
      });
    }
    setMsg(ok
      ? { area: 'ai', ok: true, text: es ? 'Permisos de IA retirados.' : 'AI permissions withdrawn.' }
      : { area: 'ai', ok: false, text: es ? 'No se pudo retirar el permiso. Inténtalo de nuevo.' : 'Could not withdraw the permission. Try again.' });
    setSavingAi(false);
  };

  const toggleDiscreetNotif = (checked: boolean) => {
    setDiscreetNotif(checked);
    saveNotificationPrefs({ discreet: checked });
    setMsg({
      area: 'notif',
      ok: true,
      text: checked
        ? (es ? 'Las notificaciones ocultarán detalles sensibles.' : 'Notifications will hide sensitive details.')
        : (es ? 'Las notificaciones mostrarán el nombre del recordatorio.' : 'Notifications will show the reminder name.'),
    });
  };

  const askNotificationPermission = async () => {
    const result = await requestMedicationNotifications();
    setNotifPermission(result);
    if (result === 'granted') {
      setMsg({ area: 'notif', ok: true, text: es ? 'Notificaciones permitidas en este dispositivo.' : 'Notifications allowed on this device.' });
    } else if (result === 'denied') {
      setMsg({ area: 'notif', ok: false, text: es ? 'El navegador bloqueó las notificaciones. Puedes cambiarlo en los ajustes del sitio.' : 'Your browser blocked notifications. You can change it in site settings.' });
    }
  };

  const savePin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!PIN_PATTERN.test(pin)) return setMsg({ area: 'pin', ok: false, text: es ? 'El PIN debe tener de 4 a 8 dígitos.' : 'The PIN must be 4 to 8 digits.' });
    if (pin !== pin2) return setMsg({ area: 'pin', ok: false, text: es ? 'Los PIN no coinciden.' : 'The PINs do not match.' });
    savePinRecord(await createPinRecord(pin, idle));
    setHasPin(true); setPinFormOpen(false); setPin(''); setPin2('');
    window.dispatchEvent(new Event(PIN_CHANGED_EVENT));
    setMsg({ area: 'pin', ok: true, text: es ? 'PIN guardado en este dispositivo.' : 'PIN saved on this device.' });
  };
  const removePin = () => {
    clearPinRecord(); setHasPin(false); setPinFormOpen(false); setPin(''); setPin2('');
    window.dispatchEvent(new Event(PIN_CHANGED_EVENT));
    setMsg({ area: 'pin', ok: true, text: es ? 'PIN eliminado.' : 'PIN removed.' });
  };
  const togglePin = (on: boolean) => {
    setMsg(null);
    if (on) setPinFormOpen(true);
    else if (hasPin) removePin();
    else { setPinFormOpen(false); setPin(''); setPin2(''); }
  };
  const changeIdle = (minutes: number) => {
    setIdle(minutes);
    const rec = loadPinRecord();
    if (rec) { savePinRecord({ ...rec, idleMinutes: minutes }); window.dispatchEvent(new Event(PIN_CHANGED_EVENT)); }
  };
  const lockNow = () => {
    window.dispatchEvent(new Event(PIN_LOCK_NOW_EVENT));
  };

  const exportData = async () => {
    setExporting(true); setMsg(null);
    try {
      const { data: { user: authUser } } = await supabase.auth.getUser();
      if (!authUser) throw new Error('no user');
      const results: Record<string, unknown[] | null> = {};
      // 4 workers pull from a shared index so at most 4 tables are fetched at once.
      let next = 0;
      await Promise.all(Array.from({ length: 4 }, async () => {
        while (next < EXPORT_TABLES.length) { const t = EXPORT_TABLES[next++]; results[t] = await fetchAll(t, authUser.id); }
      }));
      const out = buildExport({ id: authUser.id, email: authUser.email }, results);
      const [dailyLogs, habitLogs, symptoms, workouts, cycleSigns] = await Promise.all([
        db.dailyLogs.filter((row) => row.userId === authUser.id && (!row.synced || !!row.dirtyFields?.length)).toArray(),
        db.habitLogs.filter((row) => row.userId === authUser.id && !row.synced).toArray(),
        db.pcosEntries.filter((row) => row.userId === authUser.id && !row.synced).toArray(),
        db.workoutLogs.filter((row) => row.userId === authUser.id && !row.synced).toArray(),
        db.cycleSigns.filter((row) => row.userId === authUser.id && !row.synced).toArray(),
      ]);
      const pendingLocal = { dailyLogs, habitLogs, symptoms, workouts, cycleSigns };
      downloadTextFile(
        `azela-data-${out.exportedAt.slice(0, 10)}.json`,
        JSON.stringify({ ...out, pendingLocal }, null, 2),
        'application/json',
      );
      recordExportEntry(authUser.id, {
        format: 'json',
        source: 'privacy',
        itemCount: Object.keys(out.tables).length,
        incomplete: out.skipped.length > 0,
      });
      if (out.skipped.length) setMsg({ area: 'export', ok: false, text: es
        ? `La descarga está incompleta. No se pudieron leer ${out.skipped.length} secciones; sus nombres están en el archivo.`
        : `The download is incomplete. ${out.skipped.length} sections could not be read; their names are in the file.` });
      else setMsg({ area: 'export', ok: true, text: es ? 'Archivo JSON descargado.' : 'JSON file downloaded.' });
    } catch {
      setMsg({ area: 'export', ok: false, text: es ? 'No se pudieron descargar tus datos.' : 'Could not download your data.' });
    } finally { setExporting(false); }
  };

  const exportCsv = async () => {
    setExportingCsv(true); setMsg(null);
    try {
      const { data: { user: authUser } } = await supabase.auth.getUser();
      if (!authUser) throw new Error('no user');
      const rows = await fetchAll(csvCategory, authUser.id);
      if (rows === null) {
        setMsg({ area: 'export', ok: false, text: es ? 'No se pudo leer esta categoría en la nube.' : 'Could not read this category from the cloud.' });
        return;
      }
      if (!rows.length) {
        setMsg({ area: 'export', ok: false, text: es ? 'No hay registros en esta categoría para exportar.' : 'There are no records in this category to export.' });
        return;
      }
      const csv = rowsToCsv(rows);
      const day = new Date().toISOString().slice(0, 10);
      downloadTextFile(`azela-${csvCategory}-${day}.csv`, csv, 'text/csv;charset=utf-8');
      recordExportEntry(authUser.id, {
        format: 'csv',
        source: 'privacy',
        category: csvCategory,
        itemCount: rows.length,
      });
      setMsg({ area: 'export', ok: true, text: es ? `CSV descargado (${rows.length} filas).` : `CSV downloaded (${rows.length} rows).` });
    } catch {
      setMsg({ area: 'export', ok: false, text: es ? 'No se pudo generar el CSV.' : 'Could not generate the CSV.' });
    } finally { setExportingCsv(false); }
  };

  const signOutScope = async (scope: 'others' | 'global') => {
    setSessionBusy(scope); setMsg(null);
    try {
      const { error } = await supabase.auth.signOut({ scope });
      if (error) throw error;
      if (scope === 'global') {
        await clearAllLocalData(userId ?? undefined);
        window.location.href = '/login';
        return;
      }
      setMsg({
        area: 'devices',
        ok: true,
        text: es ? 'Se cerró la sesión en tus otros dispositivos.' : 'Signed out from your other devices.',
      });
    } catch {
      setMsg({
        area: 'devices',
        ok: false,
        text: es ? 'No se pudo cerrar la sesión remota. Inténtalo de nuevo.' : 'Could not sign out remote sessions. Try again.',
      });
    } finally {
      setSessionBusy(null);
    }
  };

  const runSelectiveDelete = async () => {
    const spec = SELECTIVE_DELETE_CATEGORIES.find((c) => c.id === delCategory);
    if (!spec || !userId) return;
    setDelBusy(true); setMsg(null);
    const bounds = computeDateBounds(delPreset, delFrom, delTo);
    try {
      let remoteFailed = false;
      for (const target of spec.remoteTables) {
        let query = supabase.from(target.table).delete().eq('user_id', userId);
        if (target.dateColumn && bounds.from) {
          query = query.gte(target.dateColumn, target.dateColumn === 'created_at' ? `${bounds.from}T00:00:00.000Z` : bounds.from);
        }
        if (target.dateColumn && bounds.to) {
          query = query.lte(target.dateColumn, target.dateColumn === 'created_at' ? `${bounds.to}T23:59:59.999Z` : bounds.to);
        }
        const { error } = await query;
        if (error) remoteFailed = true;
      }

      if (spec.dexieStore) {
        const table = db[spec.dexieStore];
        await table
          .filter((row: { userId: string; date: string }) => row.userId === userId && isDateInBounds(row.date, bounds))
          .delete();
      }

      window.dispatchEvent(new Event(RECORDS_REFRESH_EVENT));
      setDelConfirmOpen(false);
      await syncSummary.refresh();

      if (remoteFailed) {
        setMsg({
          area: 'selective',
          ok: false,
          text: es
            ? 'Se limpió la copia local, pero algunas tablas en la nube no pudieron borrarse.'
            : 'Local copy was cleared, but some cloud tables could not be deleted.',
        });
      } else {
        setMsg({
          area: 'selective',
          ok: true,
          text: es
            ? 'Registros eliminados en este dispositivo y en tu cuenta.'
            : 'Records deleted on this device and in your account.',
        });
      }
    } catch {
      setMsg({
        area: 'selective',
        ok: false,
        text: es ? 'No se pudieron eliminar los registros. Inténtalo de nuevo.' : 'Could not delete the records. Try again.',
      });
    } finally {
      setDelBusy(false);
    }
  };

  const deleteAccount = async () => {
    setDeleting(true); setMsg(null);
    try {
      if (!accountDeleted.current) {
        const res = await fetch('/api/account/delete', {
          method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ confirm: true }),
        });
        if (!res.ok) throw new Error(String(res.status));
        accountDeleted.current = true;
      }
      // Local copies: browser storage and the offline queue.
      window.localStorage.clear();
      window.sessionStorage.clear();
      db.close();
      await db.delete().catch(() => undefined);
      await supabase.auth.signOut().catch(() => undefined);
      try {
        await purgeOrMarkPending();
      } catch {
        setMsg({ area: 'delete', ok: false, text: es ? 'Cuenta eliminada, limpieza local pendiente. Pulsa de nuevo para reintentar la limpieza.' : 'Account deleted, local cleanup pending. Press again to retry the cleanup.' });
        setDeleting(false);
        return;
      }
      // Full reload: db is an in-memory singleton and is now closed/deleted.
      window.location.href = '/login';
    } catch {
      setMsg({ area: 'delete', ok: false, text: es ? 'No se pudo borrar la cuenta. No se perdió nada; inténtalo de nuevo.' : 'Could not delete the account. Nothing was lost; try again.' });
      setDeleting(false);
    }
  };

  const pinOn = hasPin || pinFormOpen;
  const notifStatusLabel =
    notifPermission === 'granted'
      ? (es ? 'Permitidas' : 'Allowed')
      : notifPermission === 'denied'
        ? (es ? 'Bloqueadas en el navegador' : 'Blocked in browser')
        : notifPermission === 'unsupported'
          ? (es ? 'No soportadas en este navegador' : 'Unsupported in this browser')
          : (es ? 'Sin activar' : 'Not enabled');

  const formatDate = (iso: string) => {
    try {
      return new Intl.DateTimeFormat(es ? 'es-MX' : 'en-US', {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      }).format(new Date(iso));
    } catch {
      return iso.slice(0, 10);
    }
  };

  const lastSignIn = user?.last_sign_in_at ? formatDate(user.last_sign_in_at) : null;
  const boundsPreview = computeDateBounds(delPreset, delFrom, delTo);

  return (
    <div className="flex flex-col gap-5">
      {quickHidden && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={es ? 'Pantalla oculta' : 'Hidden screen'}
          className="fixed inset-0 z-[999] bg-background flex flex-col items-center justify-center gap-4 p-6 text-center"
        >
          <div className="size-14 rounded-2xl bg-secondary text-foreground flex items-center justify-center">
            <Icon name="visibility_off" size={28} />
          </div>
          <p className="text-base font-semibold text-foreground">
            {es ? 'Contenido oculto' : 'Content hidden'}
          </p>
          <button
            type="button"
            onClick={() => setQuickHidden(false)}
            className={btnPrimary}
          >
            {es ? 'Volver a mostrar' : 'Show again'}
          </button>
        </div>
      )}

      {/* 1. Centro de privacidad: resumen unificado de permisos */}
      <SettingsPanel
        icon="shield_lock"
        title={es ? 'Centro de privacidad' : 'Privacy center'}
        description={es
          ? 'Consulta y controla todos tus permisos desde un solo lugar.'
          : 'Review and control all your permissions from one place.'}
      >
        <div className="flex flex-col gap-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="rounded-3xl bg-secondary p-4 flex flex-col gap-1.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-bold text-foreground flex items-center gap-2">
                  <Icon name="sparkle" size={16} className="text-rosa" />
                  {es ? 'Asistente IA' : 'AI assistant'}
                </span>
                <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${anyAiActive ? 'bg-verde-soft text-verde-ink' : 'bg-card text-muted-foreground'}`}>
                  {aiConsents === null ? '…' : `${activeAiCount}/${AI_CONSENT_SCOPES.length}`}
                </span>
              </div>
              <p className="text-xs text-muted-foreground">
                {anyAiActive
                  ? (es ? 'Permisos granulares activos.' : 'Granular permissions active.')
                  : (es ? 'Sin acceso a tus datos.' : 'No access to your data.')}
              </p>
            </div>

            <div className="rounded-3xl bg-secondary p-4 flex flex-col gap-1.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-bold text-foreground flex items-center gap-2">
                  <Icon name="heart" size={16} className="text-rosa" />
                  {es ? 'Compartir con pareja' : 'Partner sharing'}
                </span>
                <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${partnerLinked ? 'bg-verde-soft text-verde-ink' : 'bg-card text-muted-foreground'}`}>
                  {partnerLinked === null ? '…' : partnerLinked ? (es ? 'Vinculada' : 'Linked') : (es ? 'Desactivado' : 'Off')}
                </span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs text-muted-foreground">
                  {es ? 'Solo lo que autorizas de forma explícita.' : 'Only what you explicitly allow.'}
                </p>
                {onOpenTab && (
                  <button type="button" onClick={() => onOpenTab('partner')} className="text-xs font-semibold text-primary hover:underline whitespace-nowrap">
                    {es ? 'Gestionar' : 'Manage'}
                  </button>
                )}
              </div>
            </div>

            <div className="rounded-3xl bg-secondary p-4 flex flex-col gap-1.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-bold text-foreground flex items-center gap-2">
                  <Icon name="pin" size={16} className="text-rosa" />
                  {es ? 'Bloqueo de la app' : 'App lock'}
                </span>
                <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${hasPin ? 'bg-verde-soft text-verde-ink' : 'bg-card text-muted-foreground'}`}>
                  {hasPin ? `${idle} min` : (es ? 'Inactivo' : 'Off')}
                </span>
              </div>
              <p className="text-xs text-muted-foreground">
                {hasPin
                  ? (es ? 'Protegida con PIN en este dispositivo.' : 'Protected with PIN on this device.')
                  : (es ? 'Actívalo si compartes este dispositivo.' : 'Turn it on if you share this device.')}
              </p>
            </div>

            <div className="rounded-3xl bg-secondary p-4 flex flex-col gap-1.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-bold text-foreground flex items-center gap-2">
                  <Icon name="watch" size={16} className="text-rosa" />
                  {es ? 'Reloj y apps' : 'Watch & apps'}
                </span>
                {onOpenTab && (
                  <button type="button" onClick={() => onOpenTab('watch')} className="text-xs font-semibold text-primary hover:underline whitespace-nowrap">
                    {es ? 'Revisar' : 'Review'}
                  </button>
                )}
              </div>
              <p className="text-xs text-muted-foreground">
                {es ? 'Controla tu enlace opcional de datos externos.' : 'Manage your optional external data link.'}
              </p>
            </div>
          </div>

          <div className="rounded-3xl bg-secondary p-4 flex flex-col gap-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-sm font-bold text-foreground">{es ? 'Notificaciones en este dispositivo' : 'Notifications on this device'}</p>
                <p className="text-xs text-muted-foreground">{notifStatusLabel}</p>
              </div>
              {notifPermission === 'default' && (
                <button type="button" onClick={() => void askNotificationPermission()} className={btnSoft}>
                  {es ? 'Activar permiso' : 'Allow notifications'}
                </button>
              )}
            </div>
            <SwitchRow
              title={es ? 'Notificaciones discretas' : 'Discreet notifications'}
              description={es
                ? 'Oculta nombres de medicación o detalles sensibles en la pantalla bloqueada.'
                : 'Hides medication names or sensitive details on the lock screen.'}
              checked={discreetNotif}
              onChange={toggleDiscreetNotif}
            />
            <Msg area="notif" />
            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-border/60">
              <div className="min-w-0">
                <p className="text-sm font-bold text-foreground">{es ? 'Ocultación rápida' : 'Quick hide'}</p>
                <p className="text-xs text-muted-foreground">
                  {es
                    ? 'Cubre el contenido de inmediato si alguien mira tu pantalla.'
                    : 'Immediately covers content if someone glances at your screen.'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => (hasPin ? lockNow() : setQuickHidden(true))}
                className={btnSoft}
              >
                <Icon name="visibility_off" size={16} />
                {es ? 'Ocultar ahora' : 'Hide now'}
              </button>
            </div>
          </div>
        </div>
      </SettingsPanel>

      {/* 2. Estado de sincronización y resolución de conflictos */}
      <SettingsPanel
        icon="sync"
        title={es ? 'Estado de sincronización' : 'Sync status'}
        description={es
          ? 'Distingue qué datos están solo en este dispositivo, sincronizados o pendientes de subirse.'
          : 'See what is stored on this device, synced, or waiting to upload.'}
      >
        <div className="flex flex-col gap-4">
          <div className="rounded-3xl bg-secondary px-5 py-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-col gap-1">
              <div className="flex flex-wrap items-center gap-2">
                <SyncStateBadge state={syncSummary.state} language={lang} pendingCount={syncSummary.totalPending} />
                {!syncSummary.online && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-card px-3 py-1 text-xs font-semibold text-muted-foreground">
                    <Icon name="wifi_off" size={14} />
                    {es ? 'Sin conexión' : 'Offline'}
                  </span>
                )}
              </div>
              <p className="text-xs text-muted-foreground">
                {!userId
                  ? (es ? 'Modo local: inicia sesión para sincronizar con tu cuenta.' : 'Local mode: sign in to sync with your account.')
                  : syncSummary.totalPending > 0
                    ? (es
                        ? `${syncSummary.totalPending} cambio(s) pendiente(s) de guardarse en la nube.`
                        : `${syncSummary.totalPending} change(s) pending upload to the cloud.`)
                    : (es ? 'Todos los cambios de este dispositivo están sincronizados.' : 'All changes on this device are synced.')}
              </p>
            </div>
            {userId && (
              <button
                type="button"
                disabled={syncSummary.syncing || !syncSummary.online}
                onClick={() => void syncSummary.syncNow()}
                className={btnSoft}
              >
                <Icon name={syncSummary.syncing ? 'progress_activity' : 'sync'} size={16} className={syncSummary.syncing ? 'animate-spin' : ''} />
                {syncSummary.syncing ? (es ? 'Sincronizando…' : 'Syncing…') : (es ? 'Sincronizar ahora' : 'Sync now')}
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
            <SyncStateBadge state="device" language={lang} />
            <SyncStateBadge state="synced" language={lang} />
            <SyncStateBadge state="pending" language={lang} />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {syncSummary.categories.map((cat) => (
              <div key={cat.id} className="rounded-2xl border border-border px-4 py-3 flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-foreground truncate">{es ? cat.es : cat.en}</p>
                  <p className="text-xs text-muted-foreground">
                    {cat.pending > 0
                      ? (es ? `${cat.pending} pendiente(s)` : `${cat.pending} pending`)
                      : (es ? `${cat.totalLocal} en caché local` : `${cat.totalLocal} cached locally`)}
                  </p>
                </div>
                <SyncStateBadge state={cat.state} language={lang} compact />
              </div>
            ))}
          </div>

          {conflictNames.length > 0 && (
            <div className="flex flex-col gap-2 pt-2">
              <p className="text-sm font-bold text-foreground flex items-center gap-2">
                <Icon name="warning" size={18} className="text-durazno" />
                {es ? 'Conflictos pendientes de resolver' : 'Conflicts to resolve'}
              </p>
              {conflictNames.map((name) => (
                <SyncNotice key={name} name={name} language={lang} />
              ))}
            </div>
          )}
          <Msg area="sync" />
        </div>
      </SettingsPanel>

      {/* 3. Bloqueo con PIN */}
      <SettingsPanel
        icon="pin"
        title={es ? 'Bloqueo con PIN' : 'PIN lock'}
        description={es
          ? 'Oculta la app al abrirla y tras un rato sin uso. Se guarda solo en este dispositivo: es una pantalla de privacidad y no cifra tus datos.'
          : 'Hides the app when you open it and after a while unused. Stored only on this device: it is a privacy screen and does not encrypt your data.'}
      >
        <div className="flex flex-col gap-4">
          <SwitchRow title={es ? 'Activar bloqueo con PIN' : 'Turn on PIN lock'} checked={pinOn} onChange={togglePin} />
          {hasPin && !pinFormOpen && (
            <div className="flex flex-wrap items-center gap-3 px-1">
              <label className="flex items-center gap-3 text-sm font-semibold text-foreground">
                {es ? 'Bloquear tras' : 'Lock after'}
                <select value={idle} onChange={(e) => changeIdle(Number(e.target.value))} className="h-11 rounded-full bg-secondary px-4 text-foreground border border-transparent focus:outline-none focus:border-primary">
                  {IDLE_OPTIONS.map((m) => <option key={m} value={m}>{m} min</option>)}
                </select>
              </label>
              <button type="button" onClick={() => setPinFormOpen(true)} className={btnMuted}>{es ? 'Cambiar PIN' : 'Change PIN'}</button>
              <button type="button" onClick={lockNow} className={btnSoft}>
                <Icon name="lock" size={16} />
                {es ? 'Bloquear ahora' : 'Lock now'}
              </button>
            </div>
          )}
          {pinFormOpen && (
            <form onSubmit={savePin} className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <input type="password" inputMode="numeric" maxLength={8} autoComplete="off" className={inputCls} value={pin} autoFocus
                onChange={(e) => setPin(e.target.value.replace(/\D/g, ''))} placeholder={hasPin ? (es ? 'Nuevo PIN (4 a 8 dígitos)' : 'New PIN (4 to 8 digits)') : (es ? 'PIN (4 a 8 dígitos)' : 'PIN (4 to 8 digits)')} aria-label="PIN" />
              <input type="password" inputMode="numeric" maxLength={8} autoComplete="off" className={inputCls} value={pin2}
                onChange={(e) => setPin2(e.target.value.replace(/\D/g, ''))} placeholder={es ? 'Repite el PIN' : 'Repeat the PIN'} aria-label={es ? 'Repite el PIN' : 'Repeat the PIN'} />
              <div className="flex gap-3 sm:col-span-2 items-center flex-wrap">
                <button type="submit" className={btnPrimary}>{hasPin ? (es ? 'Guardar PIN nuevo' : 'Save new PIN') : (es ? 'Activar PIN' : 'Turn on PIN')}</button>
                {hasPin && <button type="button" onClick={() => { setPinFormOpen(false); setPin(''); setPin2(''); }} className={btnMuted}>{es ? 'Cancelar' : 'Cancel'}</button>}
                {!hasPin && (
                  <label className="flex items-center gap-3 text-sm font-semibold text-foreground">
                    {es ? 'Bloquear tras' : 'Lock after'}
                    <select value={idle} onChange={(e) => changeIdle(Number(e.target.value))} className="h-11 rounded-full bg-secondary px-4 text-foreground border border-transparent focus:outline-none focus:border-primary">
                      {IDLE_OPTIONS.map((m) => <option key={m} value={m}>{m} min</option>)}
                    </select>
                  </label>
                )}
              </div>
            </form>
          )}
          <Msg area="pin" />
        </div>
      </SettingsPanel>

      {/* 4. Funciones con IA */}
      <SettingsPanel
        icon="sparkle"
        title={es ? 'Funciones con IA (Google Gemini)' : 'AI features (Google Gemini)'}
        description={es
          ? 'Activa o retira permisos según el tipo de consulta. Nunca se envían tu actividad sexual ni tus fotos de progreso.'
          : 'Enable or withdraw permissions per query type. Your sexual activity and progress photos are never sent.'}
      >
        <div className="flex flex-col gap-4">
          <div className={`rounded-3xl px-5 sm:px-6 py-4 flex flex-wrap items-center gap-3 ${anyAiActive ? 'bg-verde-soft' : 'bg-secondary'}`}>
            <span className={`flex items-center gap-3 font-bold flex-1 min-w-[10rem] ${anyAiActive ? 'text-verde-ink' : 'text-foreground'}`}>
              <Icon name={anyAiActive ? 'check_circle' : 'block'} size={22} className={anyAiActive ? '' : 'text-muted-foreground'} />
              {aiConsents === null
                ? '…'
                : anyAiActive
                  ? (es ? `${activeAiCount} de ${AI_CONSENT_SCOPES.length} permisos activos` : `${activeAiCount} of ${AI_CONSENT_SCOPES.length} permissions active`)
                  : (es ? 'Sin permisos activos' : 'No active permissions')}
            </span>
            {anyAiActive && (
              <button type="button" disabled={savingAi} onClick={() => void withdrawAi()} className={btnSoft}>
                {es ? 'Retirar todos' : 'Withdraw all'}
              </button>
            )}
          </div>
          <Msg area="ai" />
          <div className="flex flex-col gap-3">
            {AI_CONSENT_SCOPES.map((scope) => {
              const copy = es ? AI_CONSENT_SCOPE_META[scope].es : AI_CONSENT_SCOPE_META[scope].en;
              return (
                <SwitchRow
                  key={scope}
                  title={copy.title}
                  description={copy.desc}
                  checked={Boolean(aiConsents?.[scope])}
                  disabled={aiConsents === null || savingAi}
                  onChange={(checked) => void toggleAiScope(scope, checked)}
                />
              );
            })}
          </div>

          <div className="flex flex-col gap-2.5 pt-2 border-t border-border/60">
            <div className="flex items-center justify-between gap-2">
              <p className="text-sm font-bold text-foreground flex items-center gap-2">
                <Icon name="history" size={16} className="text-muted-foreground" />
                {es ? 'Historial de consentimientos y revocaciones' : 'Consent & revocation history'}
              </p>
              {consentHistory.length > 0 && (
                <button
                  type="button"
                  onClick={() => { clearConsentHistory(userId); refreshConsentHistory(); }}
                  className="text-xs font-semibold text-muted-foreground hover:text-foreground underline underline-offset-4"
                >
                  {es ? 'Limpiar' : 'Clear'}
                </button>
              )}
            </div>
            {consentHistory.length === 0 ? (
              <p className="text-xs text-muted-foreground rounded-2xl border border-border px-4 py-3">
                {es
                  ? 'Aún no hay cambios de consentimiento registrados en este dispositivo.'
                  : 'No consent changes recorded on this device yet.'}
              </p>
            ) : (
              <ul className="flex flex-col gap-2">
                {consentHistory.slice(0, 10).map((entry) => (
                  <li key={entry.id} className="rounded-2xl border border-border px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="flex items-center gap-2 font-semibold text-foreground">
                      <span className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${entry.action === 'granted' ? 'bg-verde-soft text-verde-ink' : 'bg-secondary text-muted-foreground'}`}>
                        {entry.action === 'granted' ? (es ? 'Activado' : 'Granted') : (es ? 'Revocado' : 'Revoked')}
                      </span>
                      <span>{es ? entry.labelEs : entry.labelEn}</span>
                    </span>
                    <span className="text-muted-foreground">{formatDate(entry.createdAt)}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </SettingsPanel>

      {/* 5. Exportación completa e historial */}
      <SettingsPanel
        icon="download"
        title={es ? 'Exportación completa e historial' : 'Full export & history'}
        description={es
          ? 'Descarga tus datos en JSON o CSV. Las fotos de progreso no se incluyen, solo sus fechas y notas.'
          : 'Download your data in JSON or CSV. Progress photos are not included, only their dates and notes.'}
      >
        <div className="flex flex-col gap-5">
          <div className="flex flex-wrap items-center gap-3">
            <button type="button" onClick={() => void exportData()} disabled={exporting || !userId} className={btnMuted}>
              <Icon name={exporting ? 'progress_activity' : 'download'} size={18} className={exporting ? 'animate-spin' : ''} />
              {exporting ? (es ? 'Preparando…' : 'Preparing…') : (es ? 'Descargar JSON completo' : 'Download full JSON')}
            </button>
          </div>

          <div className="rounded-3xl bg-secondary p-4 flex flex-col gap-3">
            <p className="text-sm font-bold text-foreground">
              {es ? 'Exportar categoría en CSV (hoja de cálculo)' : 'Export category as CSV (spreadsheet)'}
            </p>
            <div className="flex flex-wrap items-center gap-3">
              <select
                value={csvCategory}
                onChange={(e) => setCsvCategory(e.target.value)}
                aria-label={es ? 'Categoría para CSV' : 'CSV category'}
                className="h-11 rounded-full bg-card px-4 text-sm text-foreground border border-border focus:outline-none focus:border-primary"
              >
                {EXPORT_TABLES.map((table) => (
                  <option key={table} value={table}>{table}</option>
                ))}
              </select>
              <button type="button" onClick={() => void exportCsv()} disabled={exportingCsv || !userId} className={btnSoft}>
                <Icon name={exportingCsv ? 'progress_activity' : 'description'} size={16} className={exportingCsv ? 'animate-spin' : ''} />
                {exportingCsv ? (es ? 'Generando…' : 'Generating…') : (es ? 'Descargar CSV' : 'Download CSV')}
              </button>
            </div>
          </div>

          <Msg area="export" />

          <div className="flex flex-col gap-2.5 pt-1">
            <div className="flex items-center justify-between gap-2">
              <p className="text-sm font-bold text-foreground flex items-center gap-2">
                <Icon name="history" size={16} className="text-muted-foreground" />
                {es ? 'Historial de exportaciones (en este dispositivo)' : 'Export history (on this device)'}
              </p>
              {history.length > 0 && (
                <button
                  type="button"
                  onClick={() => { clearExportHistory(userId); refreshHistory(); }}
                  className="text-xs font-semibold text-muted-foreground hover:text-foreground underline underline-offset-4"
                >
                  {es ? 'Limpiar historial' : 'Clear history'}
                </button>
              )}
            </div>
            {history.length === 0 ? (
              <p className="text-xs text-muted-foreground rounded-2xl border border-border px-4 py-3">
                {es ? 'Aún no has generado exportaciones en este dispositivo.' : 'No exports have been generated on this device yet.'}
              </p>
            ) : (
              <ul className="flex flex-col gap-2">
                {history.slice(0, 8).map((entry) => (
                  <li key={entry.id} className="rounded-2xl border border-border px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="font-semibold text-foreground uppercase">
                      {entry.format}
                      <span className="ml-2 font-normal normal-case text-muted-foreground">
                        {entry.source === 'report'
                          ? (es ? 'Informe médico' : 'Medical report')
                          : entry.category
                            ? entry.category
                            : (es ? 'Copia de cuenta' : 'Account copy')}
                        {entry.rangeDays ? ` · ${entry.rangeDays}d` : ''}
                        {entry.itemCount !== undefined ? ` · ${entry.itemCount}` : ''}
                        {entry.incomplete ? (es ? ' · incompleto' : ' · incomplete') : ''}
                      </span>
                    </span>
                    <span className="text-muted-foreground">{formatDate(entry.createdAt)}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </SettingsPanel>

      {/* 6. Gestión de dispositivos y sesiones */}
      <SettingsPanel
        icon="key"
        title={es ? 'Sesiones y dispositivos' : 'Sessions & devices'}
        description={es
          ? 'Revisa esta sesión y cierra el acceso en otros dispositivos cuando lo necesites.'
          : 'Review this session and sign out other devices whenever needed.'}
      >
        <div className="flex flex-col gap-4">
          <div className="rounded-3xl bg-secondary px-5 py-4 flex flex-col gap-1">
            <p className="text-sm font-bold text-foreground">
              {es ? 'Este dispositivo' : 'This device'}: {deviceLabel}
            </p>
            {user?.email && <p className="text-xs text-muted-foreground">{user.email}</p>}
            {lastSignIn && (
              <p className="text-xs text-muted-foreground">
                {es ? `Último inicio de sesión: ${lastSignIn}` : `Last sign-in: ${lastSignIn}`}
              </p>
            )}
            <p className="text-xs text-muted-foreground pt-1">
              {es
                ? 'Por seguridad del servidor de autenticación, no se muestra la lista individual de otros navegadores, pero puedes cerrar su sesión de golpe.'
                : 'For auth-server security, individual remote browser sessions are not listed, but you can sign them all out at once.'}
            </p>
          </div>
          <div className="flex flex-wrap gap-3">
            <button
              type="button"
              disabled={!userId || sessionBusy !== null}
              onClick={() => void signOutScope('others')}
              className={btnSoft}
            >
              <Icon name="logout" size={16} />
              {sessionBusy === 'others'
                ? (es ? 'Cerrando…' : 'Signing out…')
                : (es ? 'Cerrar sesión en otros dispositivos' : 'Sign out other devices')}
            </button>
            <button
              type="button"
              disabled={!userId || sessionBusy !== null}
              onClick={() => void signOutScope('global')}
              className={btnMuted}
            >
              {sessionBusy === 'global'
                ? (es ? 'Cerrando…' : 'Signing out…')
                : (es ? 'Cerrar sesión en todos' : 'Sign out everywhere')}
            </button>
          </div>
          <Msg area="devices" />
        </div>
      </SettingsPanel>

      {/* 7. Eliminación selectiva */}
      <SettingsPanel
        icon="tune"
        title={es ? 'Eliminación selectiva' : 'Selective deletion'}
        description={es
          ? 'Borra solo una categoría o un periodo concreto sin eliminar tu cuenta completa.'
          : 'Delete only a specific category or time window without removing your entire account.'}
      >
        <div className="flex flex-col gap-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="flex flex-col gap-1.5 text-sm font-semibold text-foreground">
              {es ? 'Categoría' : 'Category'}
              <select
                value={delCategory}
                onChange={(e) => { setDelCategory(e.target.value as DeleteCategoryId); setDelConfirmOpen(false); }}
                className="h-12 rounded-full bg-secondary px-4 text-sm text-foreground border border-transparent focus:outline-none focus:border-primary"
              >
                {SELECTIVE_DELETE_CATEGORIES.map((cat) => (
                  <option key={cat.id} value={cat.id}>{es ? cat.es : cat.en}</option>
                ))}
              </select>
            </label>
            <label className="flex flex-col gap-1.5 text-sm font-semibold text-foreground">
              {es ? 'Periodo' : 'Period'}
              <select
                value={delPreset}
                onChange={(e) => { setDelPreset(e.target.value as DateRangePreset); setDelConfirmOpen(false); }}
                className="h-12 rounded-full bg-secondary px-4 text-sm text-foreground border border-transparent focus:outline-none focus:border-primary"
              >
                <option value="30">{es ? 'Últimos 30 días' : 'Last 30 days'}</option>
                <option value="90">{es ? 'Últimos 90 días' : 'Last 90 days'}</option>
                <option value="custom">{es ? 'Rango personalizado' : 'Custom range'}</option>
                <option value="all">{es ? 'Todo el historial de la categoría' : 'All category history'}</option>
              </select>
            </label>
          </div>

          {delPreset === 'custom' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="flex flex-col gap-1.5 text-sm font-semibold text-foreground">
                {es ? 'Desde' : 'From'}
                <input type="date" value={delFrom} onChange={(e) => setDelFrom(e.target.value)} className={inputCls} />
              </label>
              <label className="flex flex-col gap-1.5 text-sm font-semibold text-foreground">
                {es ? 'Hasta' : 'To'}
                <input type="date" value={delTo} onChange={(e) => setDelTo(e.target.value)} className={inputCls} />
              </label>
            </div>
          )}

          {!delConfirmOpen ? (
            <button
              type="button"
              disabled={!userId}
              onClick={() => { setMsg(null); setDelConfirmOpen(true); }}
              className={`${btnMuted} w-fit`}
            >
              <Icon name="delete" size={16} />
              {es ? 'Revisar y borrar selección' : 'Review & delete selection'}
            </button>
          ) : (
            <div role="alert" className="rounded-3xl border border-rosa/50 bg-rosa-soft/40 p-4 flex flex-col gap-3">
              <p className="text-sm font-semibold text-foreground">
                {es
                  ? `Esta acción borrará "${SELECTIVE_DELETE_CATEGORIES.find((c) => c.id === delCategory)?.es}" (${boundsPreview.from || boundsPreview.to ? `${boundsPreview.from ?? '…'} a ${boundsPreview.to ?? '…'}` : 'todo el historial'}). No se puede deshacer.`
                  : `This will delete "${SELECTIVE_DELETE_CATEGORIES.find((c) => c.id === delCategory)?.en}" (${boundsPreview.from || boundsPreview.to ? `${boundsPreview.from ?? '…'} to ${boundsPreview.to ?? '…'}` : 'all history'}). This cannot be undone.`}
              </p>
              <div className="flex flex-wrap gap-3">
                <button
                  type="button"
                  disabled={delBusy}
                  onClick={() => void runSelectiveDelete()}
                  className="inline-flex items-center justify-center min-h-11 px-6 rounded-full bg-destructive text-destructive-foreground font-bold hover:opacity-90 disabled:opacity-50"
                >
                  {delBusy ? (es ? 'Eliminando…' : 'Deleting…') : (es ? 'Confirmar eliminación' : 'Confirm deletion')}
                </button>
                <button type="button" disabled={delBusy} onClick={() => setDelConfirmOpen(false)} className={btnSoft}>
                  {es ? 'Cancelar' : 'Cancel'}
                </button>
              </div>
            </div>
          )}
          <Msg area="selective" />
        </div>
      </SettingsPanel>

      {/* 8. Eliminar cuenta completa */}
      <SettingsPanel
        danger
        icon="delete"
        title={es ? 'Eliminar mi cuenta' : 'Delete my account'}
        description={es
          ? 'Borra tu cuenta, todos tus registros y tus fotos. No se puede deshacer. Si quieres una copia, descarga tus datos primero.'
          : 'Deletes your account, all your records and your photos. This cannot be undone. If you want a copy, download your data first.'}
      >
        <div className="flex flex-col gap-4">
          <label className="flex flex-col gap-2.5 text-sm text-foreground">
            <span>{es ? <>Escribe <strong>{confirmWord}</strong> para confirmar</> : <>Type <strong>{confirmWord}</strong> to confirm</>}</span>
            <input className={inputCls} value={word} onChange={(e) => setWord(e.target.value)} autoComplete="off" spellCheck={false} />
          </label>
          <button type="button" onClick={() => void deleteAccount()} disabled={deleting || word.trim().toUpperCase() !== confirmWord}
            className="inline-flex items-center justify-center min-h-12 px-7 w-fit rounded-full bg-destructive text-destructive-foreground font-bold hover:opacity-90 transition-opacity disabled:bg-destructive/20 disabled:cursor-not-allowed disabled:hover:opacity-100">
            {deleting ? (es ? 'Eliminando…' : 'Deleting…') : (es ? 'Eliminar mi cuenta para siempre' : 'Delete my account forever')}
          </button>
          <Msg area="delete" />
        </div>
      </SettingsPanel>
    </div>
  );
};

export default PrivacySettings;
