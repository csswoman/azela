'use client';

import { supabase } from '@/lib/supabase';
import {
  AI_CONSENT_SCOPES,
  buildConsentMetadataPatch,
  getAiConsentState,
  hasAnyAiConsent,
  missingAiConsentScopes,
  normalizeConsentScopes,
  type AiConsentScope,
  type AiConsentState,
} from './consentKey';

/**
 * Client side of the AI data notice. Every request that sends user data to Google Gemini
 * goes through aiFetch(), which asks for consent per query type / scope (stored in user_metadata).
 * The server checks the same granular scopes.
 */

export const AI_CONSENT_EVENT = 'cyclesync:ai-consent-request';
export const AI_CONSENT_CHANGED_EVENT = 'cyclesync:ai-consent-changed';

export class AiConsentDeclinedError extends Error {
  constructor() {
    let es = true;
    try { es = (window.localStorage.getItem('language') ?? 'es') === 'es'; } catch { /* storage blocked */ }
    super(es
      ? 'Para usar esta función necesitas aceptar el permiso correspondiente de IA.'
      : 'To use this feature you need to accept the corresponding AI permission.');
    this.name = 'AiConsentDeclinedError';
  }
}

/** Fired when consent is withdrawn (here or detected on another device) so open chats drop their history. */
export const AI_CONSENT_REVOKED_EVENT = 'cyclesync:ai-consent-revoked';

type PendingConsent = {
  scopes: AiConsentScope[];
  resolve: (ok: boolean) => void;
};

let waiting: PendingConsent[] = [];

function requestedUnion(): AiConsentScope[] {
  const set = new Set<AiConsentScope>();
  waiting.forEach((w) => w.scopes.forEach((s) => set.add(s)));
  return AI_CONSENT_SCOPES.filter((s) => set.has(s));
}

function dispatchConsentPrompt() {
  window.dispatchEvent(new CustomEvent<{ scopes: AiConsentScope[] }>(AI_CONSENT_EVENT, {
    detail: { scopes: requestedUnion() },
  }));
}

export async function getAiConsents(): Promise<AiConsentState> {
  const { data: { session } } = await supabase.auth.getSession();
  return getAiConsentState(session?.user.user_metadata);
}

export async function hasAiConsent(scope?: AiConsentScope | AiConsentScope[]): Promise<boolean> {
  const { data: { session } } = await supabase.auth.getSession();
  const meta = session?.user.user_metadata;
  if (!scope) return hasAnyAiConsent(meta);
  return missingAiConsentScopes(meta, scope).length === 0;
}

/** Resolves true once the user has consented to all required scopes, false if declined. */
export async function ensureAiConsent(scope: AiConsentScope | AiConsentScope[] = 'chat'): Promise<boolean> {
  const { data: { session } } = await supabase.auth.getSession();
  const missing = missingAiConsentScopes(session?.user.user_metadata, scope);
  if (missing.length === 0) return true;
  return new Promise<boolean>((resolve) => {
    waiting.push({ scopes: missing, resolve });
    dispatchConsentPrompt();
  });
}

/** Updates one or more granular AI consent scopes in user_metadata. */
export async function updateAiConsents(updates: Partial<Record<AiConsentScope, boolean>>): Promise<boolean> {
  const { data: { session } } = await supabase.auth.getSession();
  const prevMeta = session?.user.user_metadata;
  const prevState = getAiConsentState(prevMeta);
  const patch = buildConsentMetadataPatch(prevMeta, updates);
  const { error } = await supabase.auth.updateUser({ data: patch });
  if (error) return false;
  const nextState = getAiConsentState({ ...prevMeta, ...patch });
  window.dispatchEvent(new CustomEvent<AiConsentState>(AI_CONSENT_CHANGED_EVENT, { detail: nextState }));
  if ((prevState.chat && !nextState.chat) || (prevState.wellbeing && !nextState.wellbeing)) {
    window.dispatchEvent(new Event(AI_CONSENT_REVOKED_EVENT));
  }
  return true;
}

/** Called by the consent dialog. Saves the chosen scopes and wakes every waiting request. */
export async function answerAiConsent(
  accepted: boolean,
  selectedScopes?: Partial<Record<AiConsentScope, boolean>>,
): Promise<void> {
  const pending = waiting;
  waiting = [];
  if (!accepted) {
    pending.forEach((w) => w.resolve(false));
    return;
  }

  const { data: { session } } = await supabase.auth.getSession();
  const prevMeta = session?.user.user_metadata;
  const updates: Partial<Record<AiConsentScope, boolean>> = selectedScopes
    ? { ...selectedScopes }
    : Object.fromEntries(pending.flatMap((w) => w.scopes).map((s) => [s, true]));
  const patch = buildConsentMetadataPatch(prevMeta, updates);
  const { error } = await supabase.auth.updateUser({ data: patch });
  if (error) {
    pending.forEach((w) => w.resolve(false));
    return;
  }
  const nextState = getAiConsentState({ ...prevMeta, ...patch });
  window.dispatchEvent(new CustomEvent<AiConsentState>(AI_CONSENT_CHANGED_EVENT, { detail: nextState }));
  pending.forEach((w) => w.resolve(w.scopes.every((s) => nextState[s])));
}

/** Withdraws all AI consents: AI features will ask again before sending anything. */
export async function revokeAiConsent(): Promise<boolean> {
  const allOff: Partial<Record<AiConsentScope, boolean>> = {
    food: false,
    labs: false,
    media: false,
    chat: false,
    wellbeing: false,
  };
  const { data: { session } } = await supabase.auth.getSession();
  const patch = buildConsentMetadataPatch(session?.user.user_metadata, allOff);
  const { error } = await supabase.auth.updateUser({ data: patch });
  if (!error) {
    window.dispatchEvent(new CustomEvent<AiConsentState>(AI_CONSENT_CHANGED_EVENT, {
      detail: { food: false, labs: false, media: false, chat: false, wellbeing: false },
    }));
    window.dispatchEvent(new Event(AI_CONSENT_REVOKED_EVENT));
  }
  return !error;
}

/** fetch() for AI endpoints: asks for scope consent first and throws AiConsentDeclinedError if refused. */
export async function aiFetch(
  input: string,
  init?: RequestInit,
  scope: AiConsentScope | AiConsentScope[] = 'chat',
): Promise<Response> {
  if (!(await ensureAiConsent(scope))) throw new AiConsentDeclinedError();
  const res = await fetch(input, init);
  if (res.status === 403) {
    // Consent was withdrawn or missing on another device: ask again once.
    const data = await res.clone().json().catch(() => ({}));
    if (data?.code === 'ai_consent_required') {
      const serverScopes = Array.isArray(data?.missingScopes)
        ? normalizeConsentScopes(data.missingScopes)
        : typeof data?.scope === 'string'
          ? normalizeConsentScopes(data.scope as AiConsentScope)
          : normalizeConsentScopes(scope);
      window.dispatchEvent(new Event(AI_CONSENT_REVOKED_EVENT));
      await supabase.auth.refreshSession().catch(() => undefined);
      if (!(await ensureAiConsent(serverScopes.length ? serverScopes : scope))) throw new AiConsentDeclinedError();
      return fetch(input, init);
    }
  }
  return res;
}
