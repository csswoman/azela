'use client';
import React, { useRef, useState } from 'react';
import { useLanguage } from '@/i18n/LanguageContext';
import { supabase } from '@/lib/supabase';
import { db } from '@/lib/offlineDb';
import { revokeAiConsent, updateAiConsents } from '@/lib/ai/consent';
import { AI_CONSENT_SCOPES, AI_CONSENT_SCOPE_META, type AiConsentScope, type AiConsentState } from '@/lib/ai/consentKey';
import { Icon } from '@/components/ui/Icon';
import { SettingsPanel, SwitchRow, btnMuted, btnPrimary, btnSoft, inputCls } from './components/SettingsComponents';
import { PIN_CHANGED_EVENT } from '@/components/layout/PinLock';
import { EXPORT_TABLES, buildExport } from '@/lib/privacy/export';
import { purgeOrMarkPending } from '@/lib/privacy/pendingCleanup';
import {
  DEFAULT_IDLE_MINUTES, IDLE_OPTIONS, PIN_PATTERN, clearPinRecord, createPinRecord, loadPinRecord, savePinRecord,
} from '@/lib/privacy/pin';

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

type Area = 'pin' | 'ai' | 'export' | 'delete';

interface PrivacySettingsProps {
  /** null while loading. Owned by the page so the menu can show "AI on". */
  aiConsents: AiConsentState | null;
  onAiConsentsChange: (next: AiConsentState) => void;
}

const EMPTY_AI_CONSENTS: AiConsentState = { food: false, labs: false, media: false, chat: false, wellbeing: false };

const PrivacySettings: React.FC<PrivacySettingsProps> = ({ aiConsents, onAiConsentsChange }) => {
  const { language } = useLanguage();
  const es = language === 'es';
  const [hasPin, setHasPin] = useState(() => loadPinRecord() !== null);
  const [pinFormOpen, setPinFormOpen] = useState(false);
  const [idle, setIdle] = useState<number>(() => loadPinRecord()?.idleMinutes ?? DEFAULT_IDLE_MINUTES);
  const [pin, setPin] = useState('');
  const [pin2, setPin2] = useState('');
  const [exporting, setExporting] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const accountDeleted = useRef(false);
  const [word, setWord] = useState('');
  const [msg, setMsg] = useState<{ area: Area; ok: boolean; text: string } | null>(null);
  const confirmWord = es ? 'ELIMINAR' : 'DELETE';

  const Msg = ({ area }: { area: Area }) =>
    msg?.area === area ? (
      <p role={msg.ok ? 'status' : 'alert'} className={`text-sm font-medium ${msg.ok ? 'text-leaf' : 'text-destructive'}`}>{msg.text}</p>
    ) : null;

  const [savingAi, setSavingAi] = useState(false);

  const activeAiCount = aiConsents ? AI_CONSENT_SCOPES.filter((s) => aiConsents[s]).length : 0;
  const anyAiActive = activeAiCount > 0;

  const toggleAiScope = async (scope: AiConsentScope, enabled: boolean) => {
    setSavingAi(true);
    setMsg(null);
    const ok = await updateAiConsents({ [scope]: enabled });
    if (ok) {
      onAiConsentsChange({ ...(aiConsents ?? EMPTY_AI_CONSENTS), [scope]: enabled });
      setMsg({ area: 'ai', ok: true, text: es ? 'Preferencia de IA actualizada.' : 'AI preference updated.' });
    } else {
      setMsg({ area: 'ai', ok: false, text: es ? 'No se pudo actualizar el permiso. Inténtalo de nuevo.' : 'Could not update the permission. Try again.' });
    }
    setSavingAi(false);
  };

  const withdrawAi = async () => {
    setSavingAi(true);
    const ok = await revokeAiConsent();
    if (ok) onAiConsentsChange(EMPTY_AI_CONSENTS);
    setMsg(ok
      ? { area: 'ai', ok: true, text: es ? 'Permisos de IA retirados.' : 'AI permissions withdrawn.' }
      : { area: 'ai', ok: false, text: es ? 'No se pudo retirar el permiso. Inténtalo de nuevo.' : 'Could not withdraw the permission. Try again.' });
    setSavingAi(false);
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

  const exportData = async () => {
    setExporting(true); setMsg(null);
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) throw new Error('no user');
      const results: Record<string, unknown[] | null> = {};
      // 4 workers pull from a shared index so at most 4 tables are fetched at once.
      let next = 0;
      await Promise.all(Array.from({ length: 4 }, async () => {
        while (next < EXPORT_TABLES.length) { const t = EXPORT_TABLES[next++]; results[t] = await fetchAll(t, user.id); }
      }));
      const out = buildExport({ id: user.id, email: user.email }, results);
      const [dailyLogs, habitLogs, symptoms, workouts, cycleSigns] = await Promise.all([
        db.dailyLogs.filter((row) => row.userId === user.id && (!row.synced || !!row.dirtyFields?.length)).toArray(),
        db.habitLogs.filter((row) => row.userId === user.id && !row.synced).toArray(),
        db.pcosEntries.filter((row) => row.userId === user.id && !row.synced).toArray(),
        db.workoutLogs.filter((row) => row.userId === user.id && !row.synced).toArray(),
        db.cycleSigns.filter((row) => row.userId === user.id && !row.synced).toArray(),
      ]);
      const pendingLocal = { dailyLogs, habitLogs, symptoms, workouts, cycleSigns };
      const url = URL.createObjectURL(new Blob([JSON.stringify({ ...out, pendingLocal }, null, 2)], { type: 'application/json' }));
      const a = document.createElement('a');
      a.href = url; a.download = `azela-data-${out.exportedAt.slice(0, 10)}.json`; a.click();
      URL.revokeObjectURL(url);
      if (out.skipped.length) setMsg({ area: 'export', ok: false, text: es
        ? `La descarga está incompleta. No se pudieron leer ${out.skipped.length} secciones; sus nombres están en el archivo.`
        : `The download is incomplete. ${out.skipped.length} sections could not be read; their names are in the file.` });
    } catch {
      setMsg({ area: 'export', ok: false, text: es ? 'No se pudieron descargar tus datos.' : 'Could not download your data.' });
    } finally { setExporting(false); }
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

  return (
    <div className="flex flex-col gap-5">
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
        </div>
      </SettingsPanel>

      <SettingsPanel
        icon="download"
        title={es ? 'Descargar mis datos' : 'Download my data'}
        description={es
          ? 'Un archivo JSON con tus registros de la cuenta y los cambios pendientes de este dispositivo. Las fotos de progreso no se incluyen, solo sus fechas y notas.'
          : 'A JSON file with your account records and pending changes on this device. Progress photos are not included, only their dates and notes.'}
      >
        <div className="flex flex-col gap-3">
          <button type="button" onClick={() => void exportData()} disabled={exporting} className={`${btnMuted} w-fit`}>
            <Icon name={exporting ? 'progress_activity' : 'download'} size={18} className={exporting ? 'animate-spin' : ''} />
            {exporting ? (es ? 'Preparando…' : 'Preparing…') : (es ? 'Descargar JSON' : 'Download JSON')}
          </button>
          <Msg area="export" />
        </div>
      </SettingsPanel>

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
