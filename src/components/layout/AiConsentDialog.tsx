'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useLanguage } from '@/i18n/LanguageContext';
import { Icon } from '@/components/ui/Icon';
import { AI_CONSENT_EVENT, answerAiConsent, getAiConsents } from '@/lib/ai/consent';
import {
  AI_CONSENT_SCOPES,
  AI_CONSENT_SCOPE_META,
  type AiConsentScope,
  type AiConsentState,
} from '@/lib/ai/consentKey';

const EMPTY_STATE: AiConsentState = {
  food: false,
  labs: false,
  media: false,
  chat: false,
  wellbeing: false,
};

/** Asks per query type before any AI feature sends the user's data to Google Gemini. */
export default function AiConsentDialog() {
  const { language } = useLanguage();
  const es = language === 'es';
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [requested, setRequested] = useState<AiConsentScope[]>(['chat']);
  const [selected, setSelected] = useState<AiConsentState>(EMPTY_STATE);

  useEffect(() => {
    const show = async (event: Event) => {
      const detail = (event as CustomEvent<{ scopes?: AiConsentScope[] }>).detail;
      const req = detail?.scopes?.length ? detail.scopes : (['chat'] as AiConsentScope[]);
      setRequested(req);
      const current = await getAiConsents().catch(() => EMPTY_STATE);
      const next: AiConsentState = { ...current };
      for (const s of req) next[s] = true;
      setSelected(next);
      setOpen(true);
    };
    window.addEventListener(AI_CONSENT_EVENT, show);
    return () => window.removeEventListener(AI_CONSENT_EVENT, show);
  }, []);

  if (!open) return null;

  const canAcceptRequested = requested.every((s) => selected[s]);

  const answer = async (accepted: boolean) => {
    setSaving(true);
    await answerAiConsent(accepted, accepted ? selected : undefined);
    setSaving(false);
    setOpen(false);
  };

  const toggle = (scope: AiConsentScope) => {
    setSelected((prev) => ({ ...prev, [scope]: !prev[scope] }));
  };

  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/50 backdrop-blur-sm p-4">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="ai-consent-title"
        className="w-full max-w-lg max-h-[90dvh] flex flex-col rounded-3xl border border-border bg-card p-5 sm:p-6 shadow-2xl"
      >
        <div className="flex items-start gap-3">
          <Icon name="shield_lock" size={34} weight="regular" className="text-primary shrink-0 mt-0.5" />
          <div>
            <h2 id="ai-consent-title" className="text-lg font-bold text-foreground">
              {es ? 'Elige qué puede leer la IA' : 'Choose what AI can access'}
            </h2>
            <p className="mt-1 text-xs sm:text-sm text-muted-foreground">
              {es
                ? 'Puedes autorizar solo el tipo de consulta que estás usando ahora y cambiarlo cuando quieras en Ajustes → Privacidad.'
                : 'You can allow only the query type you are using now and change it anytime in Settings → Privacy.'}
            </p>
          </div>
        </div>

        <div className="mt-4 overflow-y-auto flex-1 pr-1 flex flex-col gap-2">
          {AI_CONSENT_SCOPES.map((scope) => {
            const meta = AI_CONSENT_SCOPE_META[scope];
            const copy = es ? meta.es : meta.en;
            const isReq = requested.includes(scope);
            const checked = selected[scope];
            return (
              <label
                key={scope}
                className={`flex items-start gap-3 rounded-2xl border p-3 cursor-pointer transition-colors ${
                  checked ? 'border-rosa bg-rosa-soft/40' : 'border-border bg-muted/60 hover:bg-muted'
                }`}
              >
                <input
                  type="checkbox"
                  checked={checked}
                  onChange={() => toggle(scope)}
                  className="mt-1 size-4 shrink-0 accent-primary"
                />
                <Icon name={meta.icon} size={20} className="mt-0.5 shrink-0 text-primary" />
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-semibold text-foreground">{copy.title}</span>
                    {isReq && (
                      <span className="rounded-full bg-rosa-soft px-2 py-0.5 text-xs font-semibold text-vino">
                        {es ? 'Solicitado ahora' : 'Requested now'}
                      </span>
                    )}
                  </div>
                  <p className="mt-0.5 text-xs text-muted-foreground">{copy.desc}</p>
                </div>
              </label>
            );
          })}
        </div>

        <p className="mt-3 text-xs text-muted-foreground">
          {es
            ? 'Nunca se envían tu actividad sexual ni tus fotos de progreso.'
            : 'Your sexual activity and progress photos are never sent.'}{' '}
          <Link href="/privacy" target="_blank" className="font-semibold text-primary hover:underline">
            {es ? 'Política de privacidad' : 'Privacy policy'}
          </Link>
        </p>

        {!canAcceptRequested && (
          <p className="mt-2 text-xs font-medium text-destructive">
            {es
              ? 'Marca el permiso solicitado para continuar, o pulsa «No, gracias».'
              : 'Tick the requested permission to continue, or choose "No, thanks".'}
          </p>
        )}

        <div className="mt-4 flex flex-col-reverse sm:flex-row gap-2 sm:justify-end">
          <button
            type="button"
            disabled={saving}
            onClick={() => answer(false)}
            className="min-h-11 rounded-full border border-border px-5 py-2 text-sm font-semibold text-foreground hover:bg-secondary disabled:opacity-50"
          >
            {es ? 'No, gracias' : 'No, thanks'}
          </button>
          <button
            type="button"
            disabled={saving || !canAcceptRequested}
            onClick={() => answer(true)}
            className="min-h-11 rounded-full bg-primary px-5 py-2 text-sm font-bold text-primary-foreground hover:bg-primary/90 disabled:opacity-50"
          >
            {es ? 'Guardar permisos' : 'Save permissions'}
          </button>
        </div>
      </div>
    </div>
  );
}
