'use client';
import { useTodayCheckin } from '@/hooks/useTodayCheckin';
import { usePMOSMetrics } from '@/hooks/usePMOSMetrics';
import { resolveSleepSeconds, weightSeries } from '@/lib/health/dailyMeasurements';

import React, { useState, useEffect, useCallback, useRef } from 'react';
import { useLanguage } from '@/i18n/LanguageContext';
import Link from 'next/link';
import { useDisplayPrefs } from '@/hooks/useDisplayPrefs';
import { useGuest } from '@/hooks/useGuest';
import { Icon } from '@/components/ui/Icon';
import { Rings } from './TodayRings';
import { supabase } from '@/lib/supabase';

interface HealthSummary {
  connected: boolean;
  date: string;
  steps: number;
  distance_meters: number;
  active_minutes?: number;
  active_calories: number;
  total_calories: number;
  resting_heart_rate: number | null;
  avg_heart_rate: number | null;
  sleep_duration_seconds: number;
  weight_kg: number | null;
  source?: string | null;
  synced_at: string;
}

type EntryType = 'steps' | 'sleep' | 'activity';

const REFRESH_MS = 5 * 60 * 1000;
const STEPS_GOAL = 8000;
const SLEEP_GOAL_H = 8;
const ACTIVITY_GOAL_MIN = 30;

function todayLocal(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/** Turns what she typed into the body the manual-entry API expects, or null when it is not valid. */
export function buildEntry(type: EntryType, raw: string): Record<string, unknown> | null {
  const text = raw.trim().toLowerCase();
  if (!text) return null;
  const date = todayLocal();
  if (type === 'steps') {
    const n = Number(text.replace(/[.,\s]/g, ''));
    return Number.isInteger(n) && n > 0 && n <= 200000 ? { type, date, steps: n } : null;
  }
  if (type === 'activity') {
    const n = Math.round(Number(text.replace(/[^\d]/g, '')));
    return n > 0 && n <= 1440
      ? { type, date, activity_type: 'Actividad', minutes: n, start: new Date().toISOString() }
      : null;
  }
  // Sleep: "7:30", "7h 30", "7,5" (hours) or a plain number above 24 (minutes).
  let minutes: number;
  const hm = text.match(/^(\d{1,2})\s*(?:h|:)\s*(\d{1,2})?\s*(?:m|min)?$/);
  if (hm) minutes = Number(hm[1]) * 60 + Number(hm[2] ?? 0);
  else {
    const n = Number(text.replace(',', '.'));
    if (!Number.isFinite(n)) return null;
    minutes = n > 24 ? n : n * 60;
  }
  minutes = Math.round(minutes);
  return minutes > 0 && minutes <= 24 * 60 ? { type, date, hours: Math.floor(minutes / 60), minutes: minutes % 60 } : null;
}

const COPY = {
  es: {
    steps: { unit: 'pasos', placeholder: '8000', hint: 'Pasos de hoy' },
    sleep: { unit: 'h', placeholder: '7:30', hint: 'Horas dormidas, ej. 7:30' },
    activity: { unit: 'min', placeholder: '30', hint: 'Minutos que sumas hoy' },
    saved: 'Guardado',
    invalid: 'Valor no válido',
    failed: 'No se pudo guardar',
    edit: 'Escribir',
    guestNote: 'Datos de ejemplo.',
    guestCta: 'Crear cuenta para registrar los tuyos',
    loadError: 'No pudimos cargar tus datos de salud.',
    offline: 'Sin conexión. Tus datos de salud se cargarán al volver.',
    retry: 'Reintentar',
    logManually: 'Registrar a mano',
    hcNoResponse: 'Health Connect no ha enviado datos hoy todavía.',
  },
  en: {
    steps: { unit: 'steps', placeholder: '8000', hint: "Today's steps" },
    sleep: { unit: 'h', placeholder: '7:30', hint: 'Hours slept, e.g. 7:30' },
    activity: { unit: 'min', placeholder: '30', hint: 'Minutes you add today' },
    saved: 'Saved',
    invalid: 'Invalid value',
    failed: 'Could not save',
    edit: 'Type',
    guestNote: 'Sample data.',
    guestCta: 'Create an account to log yours',
    loadError: 'We could not load your health data.',
    offline: 'Offline. Your health data will load when you reconnect.',
    retry: 'Retry',
    logManually: 'Log by hand',
    hcNoResponse: 'Health Connect has not sent data today yet.',
  },
};

/** `quiet`: renders as an open section (top rule, no card) for secondary placement. `bare`: no chrome at all, to sit inside another card or tab. */
/**
 * Bare-only slots for the dashboard: `footerStart` replaces the connect hint The sync button lives in the tab header and sends `health:refresh`.
 */
const HealthConnectWidget: React.FC<{ quiet?: boolean; bare?: boolean; footerStart?: React.ReactNode }> = ({ quiet = false, bare = false, footerStart }) => {
  const { t, language } = useLanguage();
  const { hideNumbers } = useDisplayPrefs();
  const { isGuest, promptSignup } = useGuest();
  const [summary, setSummary] = useState<HealthSummary | null>(null);
  const [tokenConfigured, setTokenConfigured] = useState<boolean | null>(null);
  const [syncing, setSyncing] = useState(false);
  /** Lets a user without a watch still log steps, sleep and activity by hand. */
  const { userId, log, save: saveCheckin } = useTodayCheckin();
  const { entries } = usePMOSMetrics();
  const [manual, setManual] = useState(false);
  /** Why the last load failed, so the widget can say so instead of showing empty metrics. */
  const [loadError, setLoadError] = useState<'offline' | 'failed' | null>(null);

  const fetchSummary = useCallback(async (opts?: { silent?: boolean }) => {
    const { data: { session } } = await supabase.auth.getSession().catch(() => ({ data: { session: null } }));
    if (!session) return;
    if (!opts?.silent) setSyncing(true);
    try {
      const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
      const res = await fetch(`/api/health/summary?tz=${encodeURIComponent(tz)}`, { cache: 'no-store' });
      const data = await res.json().catch(() => null);
      // 401/404 mean "not connected", which the empty metrics already show; other failures are worth saying.
      setLoadError(res.ok || res.status === 401 || res.status === 404 ? null : 'failed');
      setSummary(res.ok && data?.connected ? data : null);
    } catch {
      setLoadError(typeof navigator !== 'undefined' && !navigator.onLine ? 'offline' : 'failed');
      setSummary(null);
    } finally {
      if (!opts?.silent) setSyncing(false);
    }
  }, []);

  useEffect(() => {
    supabase.auth.getSession().then(({ data: { session } }) => {
      if (!session) return;
      void fetchSummary({ silent: true });
      fetch('/api/health/token')
        .then((r) => r.json())
        .then((d) => setTokenConfigured(!!d.configured))
        .catch(() => setTokenConfigured(null));
    }).catch(() => { });

    const refresh = () => {
      if (document.visibilityState === 'visible') void fetchSummary({ silent: true });
    };
    const reconnect = () => void fetchSummary({ silent: true });
    const manual = () => void fetchSummary();
    window.addEventListener('health:refresh', manual);
    const id = window.setInterval(refresh, REFRESH_MS);
    document.addEventListener('visibilitychange', refresh);
    window.addEventListener('online', reconnect);
    return () => {
      window.clearInterval(id);
      document.removeEventListener('visibilitychange', refresh);
      window.removeEventListener('online', reconnect);
      window.removeEventListener('health:refresh', manual);
    };
  }, [fetchSummary]);

  /** Saves a typed value for today. Returns an error message, or null when saved. */
  const saveEntry = useCallback(async (type: EntryType, raw: string): Promise<string | null> => {
    const copy = COPY[language === 'es' ? 'es' : 'en'];
    const body = buildEntry(type, raw);
    if (!body) return copy.invalid;
    try {
      if (type === 'sleep') {
        if (!userId) return copy.failed;
        await saveCheckin({ sleepHours: Number(body.hours) + Number(body.minutes) / 60 });
        return null;
      }
      const res = await fetch('/api/health/manual', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => null);
        return data?.error ? `${copy.failed}: ${data.error}` : copy.failed;
      }
      window.dispatchEvent(new Event('health:refresh'));
      return null;
    } catch (err) {
      return err instanceof Error ? `${copy.failed}: ${err.message}` : copy.failed;
    }
  }, [language, saveCheckin, userId]);

  const formatDistance = (meters: number) =>
    meters >= 1000 ? `${(meters / 1000).toFixed(1)} km` : `${Math.round(meters)} m`;

  const es = language === 'es';
  const fmtNumber = (n: number) => n.toLocaleString(es ? 'es' : 'en');

  // Guests see fixed sample numbers; saving needs an account.
  const stepsToday = isGuest ? 6480 : summary?.steps || 0;
  const sleepSeconds = isGuest ? 7 * 3600 + 20 * 60 : (resolveSleepSeconds(log.sleepHours, summary?.sleep_duration_seconds) ?? 0);
  const weightToday = weightSeries(entries.filter((entry) => entry.date === todayLocal()), summary ? [summary] : []).at(-1);
  const activityMinutes = isGuest ? 30 : summary?.active_minutes || 0;
  const activityKcal = !isGuest && !hideNumbers && !activityMinutes ? Math.round(summary?.active_calories || 0) : 0;

  const sleepParts: ValuePart[] = sleepSeconds
    ? [
        ...(sleepSeconds >= 3600 ? [{ n: String(Math.floor(sleepSeconds / 3600)), u: 'h' }] : []),
        { n: String(Math.floor((sleepSeconds % 3600) / 60)), u: 'min' },
      ]
    : [];

  const heartRate = summary?.resting_heart_rate ?? summary?.avg_heart_rate ?? null;
  const showSync = summary?.source === 'health_connect' && summary.synced_at;
  const guestCopy = COPY[es ? 'es' : 'en'];
  const noWatch = !isGuest && tokenConfigured === false && !stepsToday && !sleepSeconds && !activityMinutes;

  const goalLine = (progress: number | null, goal: string) =>
    progress === null ? (es ? `Meta: ${goal}` : `Goal: ${goal}`) : `${Math.round(progress * 100)} % ${es ? 'de' : 'of'} ${goal}`;

  const metrics = (legend: boolean) => (
    <>
      <MetricRow
            icon="directions_walk"
            label={t.fitbitSteps}
            parts={stepsToday ? [{ n: fmtNumber(stepsToday), u: es ? 'pasos' : 'steps' }] : []}
            progress={stepsToday ? stepsToday / STEPS_GOAL : null}
            goalText={goalLine(stepsToday ? stepsToday / STEPS_GOAL : null, `${fmtNumber(STEPS_GOAL)} ${es ? 'pasos' : 'steps'}`)}
            accent={{ text: 'text-leaf', fill: 'var(--leaf-fresh)' }}
            kind="steps"
            lang={es ? 'es' : 'en'}
            legend={legend}
            locked={isGuest}
            onLocked={promptSignup}
            onSave={(raw) => saveEntry('steps', raw)}
          />
          <MetricRow
            icon="bedtime"
            label={t.fitbitSleep}
            parts={sleepParts}
            progress={sleepSeconds ? sleepSeconds / (SLEEP_GOAL_H * 3600) : null}
            goalText={goalLine(sleepSeconds ? sleepSeconds / (SLEEP_GOAL_H * 3600) : null, `${SLEEP_GOAL_H} h`)}
            accent={{ text: 'text-blossom', fill: 'var(--petal)' }}
            kind="sleep"
            lang={es ? 'es' : 'en'}
            legend={legend}
            locked={isGuest}
            onLocked={promptSignup}
            onSave={(raw) => saveEntry('sleep', raw)}
          />
          <MetricRow
            icon="fitness_center"
            label={t.manualHealthActivity}
            parts={activityMinutes ? [{ n: String(activityMinutes), u: 'min' }] : activityKcal ? [{ n: String(activityKcal), u: 'kcal' }] : []}
            progress={activityMinutes ? activityMinutes / ACTIVITY_GOAL_MIN : null}
            goalText={goalLine(activityMinutes ? activityMinutes / ACTIVITY_GOAL_MIN : null, es ? `${ACTIVITY_GOAL_MIN} min al día` : `${ACTIVITY_GOAL_MIN} min a day`)}
            accent={{ text: 'text-coral', fill: 'var(--coral)' }}
            kind="activity"
            lang={es ? 'es' : 'en'}
            legend={legend}
            locked={isGuest}
            onLocked={promptSignup}
            onSave={(raw) => saveEntry('activity', raw)}
          />
    </>
  );
  return (
    <section
      className={
        bare
          ? 'flex flex-col gap-3'
          : quiet
          ? 'flex flex-col gap-5 pt-6 border-t border-border/60'
          : 'bg-card rounded-3xl border border-border/80 shadow-sm p-5 sm:p-6 flex flex-col gap-5'
      }
    >
      {/* Inside a tab the title is redundant, so the sync controls share the bottom row with the connect hint. */}
      <div className={`flex gap-3 justify-between ${bare ? 'order-last items-center -my-1' : 'items-start'}`}>
        {bare && (footerStart ?? (tokenConfigured === false && !noWatch ? (
          <Link href="/settings#watch" title={t.bodyConnectHint} className="inline-flex items-center gap-1.5 text-sm font-semibold text-blossom hover:underline min-h-9 min-w-0">
            <Icon name="watch" size={16} className="shrink-0" />
            <span className="truncate">{es ? 'Conecta tu reloj' : 'Connect your watch'}</span>
            <Icon name="arrow_forward" size={14} className="shrink-0" />
          </Link>
        ) : <span />))}
        <div className={`min-w-0 ${bare ? 'sr-only' : ''}`}>
          <h2 className="text-foreground text-lg sm:text-xl font-semibold tracking-tight leading-snug text-balance">{t.bodyTodayTitle}</h2>
          <p className="text-sm text-muted-foreground mt-0.5 text-pretty">
            {es ? 'Pasos, sueño y actividad de hoy' : "Today's steps, sleep and activity"}
          </p>
        </div>
        <div className={`flex items-center gap-2 shrink-0 ${bare ? 'ml-auto' : ''}`}>
          {showSync && (
            <span className="flex items-center gap-1.5 text-xs text-leaf font-medium bg-leaf/10 px-2.5 py-1 rounded-full tabular-nums">
              <span className="size-1.5 rounded-full bg-leaf animate-pulse" />
              Health Connect · {new Date(summary!.synced_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
            </span>
          )}
          {!bare && <button
            onClick={() => void fetchSummary()}
            type="button"
            disabled={syncing}
            aria-label={t.fitbitSync}
            title={t.fitbitSync}
            className="flex items-center justify-center size-8 rounded-lg text-muted-foreground hover:bg-secondary hover:text-foreground transition-colors disabled:opacity-50 cursor-pointer"
          >
            <Icon name="sync" size={18} className={syncing ? 'animate-spin' : ''} />
          </button>}
        </div>
      </div>

      {isGuest && !bare && (
        <div className="flex flex-wrap items-center gap-x-2 rounded-lg bg-secondary/60 px-3 text-xs text-foreground/80">
          <p>{guestCopy.guestNote}</p>
          <button
            type="button"
            onClick={promptSignup}
            className="font-semibold text-blossom hover:underline min-h-9 cursor-pointer"
          >
            {guestCopy.guestCta}
          </button>
        </div>
      )}
      {loadError && !isGuest && (
        <div role="status" className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-2xl bg-secondary/50 px-4 py-2 text-sm text-muted-foreground">
          <Icon name={loadError === 'offline' ? 'cloud_off' : 'error'} size={18} className="text-sun-ink shrink-0" />
          <p className="flex-1 min-w-0 text-pretty">{loadError === 'offline' ? guestCopy.offline : guestCopy.loadError}</p>
          {loadError === 'failed' && (
            <div className="flex items-center gap-3 shrink-0">
              <button
                type="button"
                onClick={() => void fetchSummary()}
                disabled={syncing}
                className="font-semibold text-blossom hover:underline min-h-10 cursor-pointer disabled:opacity-50"
              >
                {guestCopy.retry}
              </button>
              {!manual && (
                <button
                  type="button"
                  onClick={() => setManual(true)}
                  className="font-semibold text-foreground hover:underline min-h-10 cursor-pointer"
                >
                  {guestCopy.logManually}
                </button>
              )}
            </div>
          )}
        </div>
      )}
      {!isGuest && tokenConfigured === true && !loadError && !summary && !stepsToday && !sleepSeconds && !activityMinutes && !manual && (
        <div role="status" className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-2xl bg-secondary/50 px-4 py-2 text-sm text-muted-foreground">
          <Icon name="watch_off" size={18} className="text-muted-foreground shrink-0" />
          <p className="flex-1 min-w-0 text-pretty">{guestCopy.hcNoResponse}</p>
          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => void fetchSummary()}
              disabled={syncing}
              className="font-semibold text-blossom hover:underline min-h-10 cursor-pointer disabled:opacity-50"
            >
              {guestCopy.retry}
            </button>
            <button
              type="button"
              onClick={() => setManual(true)}
              className="font-semibold text-foreground hover:underline min-h-10 cursor-pointer"
            >
              {guestCopy.logManually}
            </button>
          </div>
        </div>
      )}

      {bare && noWatch && !manual ? (
        <div className="rounded-2xl border border-dashed border-blossom/40 bg-secondary/40 p-3 sm:p-3.5 flex items-center gap-3 min-w-0 motion-safe:group-data-[active=true]/panel:animate-rise">
          <span className="grid place-items-center size-10 shrink-0 rounded-full bg-blossom/15 text-blossom"><Icon name="watch" size={20} /></span>
          <div className="min-w-0 flex-1">
            <p className="text-sm font-semibold text-foreground">{es ? 'Conecta tu reloj' : 'Connect your watch'}</p>
            <p className="text-xs text-foreground/75 text-pretty">{es ? 'Pasos, sueño y actividad se llenan solos y ajustan tu plan.' : 'Steps, sleep and activity fill in on their own and tune your plan.'}</p>
          </div>
          <div className="flex flex-col items-end gap-0.5 shrink-0">
            <Link href="/settings#watch" className="inline-flex items-center gap-1 rounded-full bg-primary px-3 min-h-9 text-sm font-semibold text-primary-foreground">{es ? 'Conectar' : 'Connect'}</Link>
            <button type="button" onClick={() => setManual(true)} className="text-xs text-muted-foreground hover:text-foreground hover:underline min-h-6 cursor-pointer">{es ? 'Registrar a mano' : 'Log by hand'}</button>
          </div>
        </div>
      ) : bare ? (
        <div className="rounded-2xl border border-border/70 bg-secondary/40 p-4 sm:p-5 flex flex-col sm:flex-row items-center gap-3 sm:gap-5 min-w-0 motion-safe:group-data-[active=true]/panel:animate-rise">
          <Rings
            size={160} stroke={9} className="max-w-52 sm:max-w-28 sm:shrink-0"
            rings={[
              { value: stepsToday / STEPS_GOAL, color: 'var(--leaf-fresh)' },
              { value: sleepSeconds / (SLEEP_GOAL_H * 3600), color: 'var(--petal)' },
              { value: activityMinutes / ACTIVITY_GOAL_MIN, color: 'var(--coral)' },
            ]}
          >
            <p className="text-center leading-tight">
              <span className="block text-2xl sm:text-lg font-semibold tabular-nums text-foreground">{stepsToday ? fmtNumber(stepsToday) : '—'}</span>
              <span className="block text-xs text-foreground/75">{es ? 'pasos' : 'steps'}</span>
            </p>
          </Rings>
          <div className="w-full flex flex-col sm:flex-1 min-w-0">{metrics(true)}</div>
        </div>
      ) : (
        <div className="rounded-2xl border border-border/70 bg-secondary/40 divide-y divide-border/50 overflow-hidden min-w-0">{metrics(false)}</div>
      )}
      {((summary && (heartRate || (summary?.distance_meters ?? 0) > 0)) || (!hideNumbers && weightToday)) && (
        <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-sm text-muted-foreground">
          {heartRate ? (
            <span className="inline-flex items-center gap-1.5">
              <Icon name="favorite" size={16} className="text-blossom" />
              <span>{t.fitbitHeartRate} <b className="text-foreground tabular-nums font-semibold">{heartRate} bpm</b></span>
            </span>
          ) : null}
          {(summary?.distance_meters ?? 0) > 0 && (
            <span className="inline-flex items-center gap-1.5">
              <Icon name="route" size={16} className="text-leaf" />
              <span>{t.distanceLabel} <b className="text-foreground tabular-nums font-semibold">{formatDistance(summary?.distance_meters ?? 0)}</b></span>
            </span>
          )}
          {!hideNumbers && weightToday && (
            <span className="inline-flex items-center gap-1.5">
              <Icon name="monitor_weight" size={16} className="text-peach" />
              <span>{t.weightLabel} <b className="text-foreground tabular-nums font-semibold">{weightToday?.value.toFixed(1)} kg</b></span>
            </span>
          )}
        </div>
      )}

      {!bare && tokenConfigured === false && (
        <Link
          href="/settings#watch"
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-blossom hover:underline self-start min-h-10"
        >
          <Icon name="watch" size={16} />
          <span>{t.bodyConnectHint}</span>
          <Icon name="arrow_forward" size={14} />
        </Link>
      )}
    </section>
  );
};

interface ValuePart {
  n: string;
  u: string;
}

interface MetricCardProps {
  /** Compact legend line for the rings view: dot, name, value and percentage. */
  legend?: boolean;
  icon: string;
  label: string;
  /** Value split into number + unit so the unit can sit smaller next to it. Empty = no data yet. */
  parts: ValuePart[];
  /** Fraction of the daily goal (0 to 1+), or null without data. */
  progress: number | null;
  goalText: string;
  accent: { text: string; fill: string };
  kind: EntryType;
  lang: 'es' | 'en';
  /** Saves what was typed; resolves to an error message or null. */
  onSave: (raw: string) => Promise<string | null>;
  /** Guests see sample values and cannot edit: tapping asks them to sign up. */
  locked?: boolean;
  onLocked?: () => void;
}

function MetricRow({ icon, label, parts, progress, goalText, accent, kind, lang, onSave, locked, onLocked, legend }: MetricCardProps) {
  const copy = COPY[lang];
  const field = copy[kind];
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState('');
  const [saving, setSaving] = useState(false);
  const [status, setStatus] = useState<{ ok: boolean; text: string } | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const done = useRef(false);
  useEffect(() => {
    if (!status?.ok) return;
    const id = window.setTimeout(() => setStatus(null), 2500);
    return () => window.clearTimeout(id);
  }, [status]);
  const start = () => {
    if (locked) return onLocked?.();
    if (editing) return;
    done.current = false;
    setDraft('');
    setStatus(null);
    setEditing(true);
  };
  const cancel = () => {
    done.current = true;
    setEditing(false);
    setStatus(null);
  };
  const commit = async () => {
    if (done.current) return;
    if (!draft.trim()) return cancel();
    done.current = true;
    setSaving(true);
    const error = await onSave(draft);
    setSaving(false);
    if (error) {
      // Keep the draft open so she can fix it.
      done.current = false;
      setStatus({ ok: false, text: error });
      inputRef.current?.focus();
      return;
    }
    setEditing(false);
    setStatus({ ok: true, text: copy.saved });
  };
  const pct = progress === null ? 0 : Math.min(100, Math.round(progress * 100));
  const small = status ? (status.ok ? 'text-leaf font-medium' : 'text-destructive font-medium') : 'text-foreground/75';
  const smallText = status ? status.text : editing ? field.hint : label;
  if (legend) {
    const value = kind === 'steps' ? '' : parts.map((p) => `${p.n} ${p.u}`).join(' ');
    return (
      <div
        onClick={start}
        role={editing ? undefined : 'button'}
        tabIndex={editing ? undefined : 0}
        aria-label={editing ? undefined : `${copy.edit}: ${label}`}
        onKeyDown={(e) => {
          if (!editing && (e.key === 'Enter' || e.key === ' ')) {
            e.preventDefault();
            start();
          }
        }}
        className={`group flex items-center gap-2.5 px-2 min-h-10 sm:min-h-8 rounded-lg transition-colors ${editing ? 'bg-card' : 'hover:bg-secondary/60 select-none ' + (locked ? 'cursor-pointer' : 'cursor-text')}`}
      >
        <span aria-hidden className="size-3 rounded-full shrink-0" style={{ background: accent.fill }} />
        <span className="text-sm text-foreground shrink-0">{label}</span>
        {editing ? (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void commit();
            }}
            onClick={(e) => e.stopPropagation()}
            className="flex-1 min-w-0 flex items-baseline gap-1.5 border-b-2 border-primary/50 focus-within:border-primary transition-colors"
          >
            <input
              ref={inputRef}
              autoFocus
              type="text"
              inputMode={kind === 'sleep' ? 'text' : 'numeric'}
              enterKeyHint="done"
              aria-label={`${label}: ${field.hint}`}
              placeholder={field.placeholder}
              value={draft}
              disabled={saving}
              onChange={(e) => {
                setDraft(e.target.value);
                if (status) setStatus(null);
              }}
              onBlur={() => void commit()}
              onKeyDown={(e) => {
                if (e.key === 'Escape') {
                  e.preventDefault();
                  cancel();
                }
              }}
              className="w-full min-w-0 bg-transparent outline-none text-sm font-semibold tabular-nums text-foreground placeholder:text-muted-foreground/40 disabled:opacity-60"
            />
            <span className="text-xs text-foreground/75 shrink-0">{saving ? '…' : field.unit}</span>
          </form>
        ) : (
          <span role={status ? 'status' : undefined} title={status ? status.text : undefined} className={`flex-1 min-w-0 truncate text-sm ${status ? (status.ok ? 'text-leaf font-medium' : 'text-destructive font-medium') : 'text-foreground/75'}`}>
            {status ? status.text : value && `· ${value}`}
          </span>
        )}
        <span className="text-sm font-semibold tabular-nums text-foreground shrink-0">
          {progress !== null ? `${pct} %` : !locked && !editing ? <Icon name="edit" size={16} className="text-muted-foreground/50 group-hover:text-foreground/70 transition-colors" /> : null}
        </span>
      </div>
    );
  }
  return (
    <div
      onClick={start}
      role={editing ? undefined : 'button'}
      tabIndex={editing ? undefined : 0}
      aria-label={editing ? undefined : `${copy.edit}: ${label}`}
      onKeyDown={(e) => {
        if (!editing && (e.key === 'Enter' || e.key === ' ')) {
          e.preventDefault();
          start();
        }
      }}
      className={`group grid grid-cols-[minmax(0,9.5rem)_minmax(0,1fr)_2.75rem] sm:grid-cols-[minmax(0,12rem)_minmax(0,1fr)_3rem] items-center gap-3 px-3 py-2 min-h-14 transition-colors ${editing ? 'bg-card' : 'hover:bg-secondary/60 select-none ' + (locked ? 'cursor-pointer' : 'cursor-text')}`}
    >
      <div className="flex items-center gap-2.5 min-w-0">
        <Icon name={icon} size={20} weight="regular" className={`${accent.text} shrink-0`} />
        <div className="min-w-0">
          <p role={status ? 'status' : undefined} title={smallText} className={`text-xs truncate ${small}`}>{smallText}</p>
          {editing ? (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void commit();
              }}
              onClick={(e) => e.stopPropagation()}
              className="flex items-baseline gap-1.5 border-b-2 border-primary/50 focus-within:border-primary transition-colors"
            >
              <input
                ref={inputRef}
                autoFocus
                type="text"
                inputMode={kind === 'sleep' ? 'text' : 'numeric'}
                enterKeyHint="done"
                aria-label={`${label}: ${field.hint}`}
                placeholder={field.placeholder}
                value={draft}
                disabled={saving}
                onChange={(e) => {
                  setDraft(e.target.value);
                  if (status) setStatus(null);
                }}
                onBlur={() => void commit()}
                onKeyDown={(e) => {
                  if (e.key === 'Escape') {
                    e.preventDefault();
                    cancel();
                  }
                }}
                className="w-full min-w-0 bg-transparent outline-none text-lg font-semibold tracking-tight tabular-nums leading-tight text-foreground placeholder:text-muted-foreground/40 disabled:opacity-60"
              />
              <span className="text-xs font-medium text-foreground/75 shrink-0">{saving ? '…' : field.unit}</span>
            </form>
          ) : parts.length ? (
            <p className="flex items-baseline gap-x-1 text-foreground leading-tight truncate">
              {parts.map((part, i) => (
                <React.Fragment key={part.u}>
                  <span className={`text-lg font-semibold tracking-tight tabular-nums ${i ? 'ml-1' : ''}`}>{part.n}</span>
                  <span className="text-xs font-medium text-foreground/75">{part.u}</span>
                </React.Fragment>
              ))}
            </p>
          ) : (
            <p className="text-lg font-semibold leading-tight text-foreground/50" aria-label={lang === 'es' ? 'Sin datos' : 'No data'}>—</p>
          )}
        </div>
      </div>
      {progress === null ? (
        <p className="text-xs text-foreground/75 truncate" title={goalText}>{goalText}</p>
      ) : (
        <div
          role="progressbar"
          aria-label={label}
          aria-valuetext={goalText}
          aria-valuenow={pct}
          aria-valuemin={0}
          aria-valuemax={100}
          title={goalText}
          className="h-1.5 rounded-full bg-secondary overflow-hidden"
        >
          <div className="h-full rounded-full transition-[width] duration-700 ease-out" style={{ width: `${pct}%`, background: accent.fill }} />
        </div>
      )}
      <span className="text-sm font-medium tabular-nums text-foreground/85 text-right">
        {progress !== null ? `${pct} %` : !locked && !editing ? <Icon name="edit" size={16} className="inline text-muted-foreground/50 group-hover:text-foreground/70 transition-colors" /> : null}
      </span>
    </div>
  );
}
export default HealthConnectWidget;
