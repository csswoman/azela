'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { useLanguage } from '@/i18n/LanguageContext';
import { Icon } from '@/components/ui/Icon';
import { btnPrimary, btnSoft } from './components/SettingsComponents';

export default function HealthWebhookSettings() {
  const { t, language } = useLanguage();
  const es = language === 'es';
  const friendly = (status: number, fallback: string) =>
    status === 401
      ? es ? 'Inicia sesión para conectar tu reloj.' : 'Sign in to connect your watch.'
      : fallback;
  const [loading, setLoading] = useState(true);
  const [configured, setConfigured] = useState(false);
  const [webhookUrl, setWebhookUrl] = useState<string | null>(null);
  const [secretPrefix, setSecretPrefix] = useState<string | null>(null);
  const [generating, setGenerating] = useState(false);
  const [message, setMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/health/token');
      const data = await res.json();
      if (!res.ok) throw new Error(friendly(res.status, data.error || 'Error'));
      setConfigured(!!data.configured);
      setWebhookUrl(data.webhookUrl ?? null);
      setSecretPrefix(data.secretPrefix ?? null);
      const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
      if (data.configured && tz && data.timezone !== tz) {
        void fetch('/api/health/token', {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ timezone: tz }),
        }).catch(() => {});
      }
    } catch (e: any) {
      setMessage({ type: 'error', text: e.message });
    } finally {
      setLoading(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const handleGenerate = async () => {
    setGenerating(true);
    setMessage(null);
    try {
      const res = await fetch('/api/health/token', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ timezone: Intl.DateTimeFormat().resolvedOptions().timeZone }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(friendly(res.status, data.error || 'Error'));
      setWebhookUrl(data.webhookUrl);
      setConfigured(true);
      setSecretPrefix(data.secretPrefix ?? null);
      setMessage({ type: 'success', text: t.healthWebhookTokenCreated });
      await navigator.clipboard.writeText(data.webhookUrl).catch(() => {});
    } catch (e: any) {
      setMessage({ type: 'error', text: e.message });
    } finally {
      setGenerating(false);
    }
  };

  const copyUrl = async () => {
    if (!webhookUrl) return;
    try {
      await navigator.clipboard.writeText(webhookUrl);
      setMessage({ type: 'success', text: t.healthWebhookCopied });
    } catch {
      setMessage({ type: 'error', text: es ? 'No se pudo copiar. Selecciona la URL y cópiala a mano.' : 'Could not copy. Select the URL and copy it by hand.' });
    }
  };

  const steps = [t.healthWebhookStep1, t.healthWebhookStep2, t.healthWebhookStep3, t.healthWebhookStep4];

  return (
    <div className="flex flex-col gap-6">
      <div className="rounded-3xl bg-secondary p-4 sm:p-5 sm:pl-6 flex flex-wrap items-center gap-3 sm:gap-4">
        <span className={`flex items-center gap-3 font-bold flex-1 min-w-[10rem] ${configured ? 'text-verde-ink' : 'text-foreground'}`}>
          <Icon name={loading ? 'progress_activity' : configured ? 'check_circle' : 'link_off'} size={22} className={loading ? 'animate-spin' : configured ? '' : 'text-muted-foreground'} />
          {loading ? t.healthWebhookLoading : configured ? (es ? 'Conectado' : 'Connected') : (es ? 'Sin conectar' : 'Not connected')}
          {configured && secretPrefix && <span className="font-normal text-sm text-muted-foreground">· {t.healthWebhookSecretHint} {secretPrefix}</span>}
        </span>
        {!loading && (
          <button type="button" disabled={generating} onClick={handleGenerate} className={configured ? btnSoft : btnPrimary}>
            {generating ? (es ? 'Generando…' : 'Generating…') : configured ? t.healthWebhookRotate : t.healthWebhookGenerate}
          </button>
        )}
      </div>

      {message && (
        <p role={message.type === 'error' ? 'alert' : 'status'} className={`-mt-3 px-2 text-sm font-medium ${message.type === 'success' ? 'text-leaf' : 'text-destructive'}`}>
          {message.text}
        </p>
      )}

      {configured && webhookUrl && (
        <div className="flex flex-col gap-2.5">
          <span className="text-sm font-bold text-foreground">{t.healthWebhookUrlLabel}</span>
          <div className="flex flex-col sm:flex-row gap-2">
            <code className="flex-1 text-sm px-5 py-3.5 rounded-3xl bg-secondary break-all text-foreground select-all">
              {webhookUrl}
            </code>
            <button type="button" onClick={() => void copyUrl()} className={`${btnSoft} shrink-0`}>
              <Icon name="content_copy" size={18} />
              {t.healthWebhookCopy}
            </button>
          </div>
        </div>
      )}

      {configured && !loading && (
        <p className="-mt-2 px-2 text-sm text-muted-foreground">
          {webhookUrl
            ? (es ? 'Si creas una URL nueva, la anterior deja de funcionar.' : 'If you create a new URL, the old one stops working.')
            : (es
              ? 'Por seguridad, la URL completa solo se muestra al crearla. Si necesitas copiarla otra vez, crea una nueva (la anterior deja de funcionar) y pégala en HC Webhook.'
              : 'For security, the full URL is only shown when it is created. If you need to copy it again, create a new one (the old one stops working) and paste it in HC Webhook.')}
        </p>
      )}

      <ol className="list-none flex flex-col gap-4 sm:gap-5 pt-1">
        {steps.map((step, i) => (
          <li key={i} className="flex items-center gap-4 text-foreground">
            <span aria-hidden="true" className="size-10 shrink-0 rounded-full bg-foreground text-background font-bold flex items-center justify-center">{i + 1}</span>
            <span className="text-sm sm:text-base">{step}</span>
          </li>
        ))}
      </ol>
    </div>
  );
}
