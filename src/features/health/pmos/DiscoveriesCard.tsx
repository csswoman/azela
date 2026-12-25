'use client';
import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { Dialog } from '@/components/ui/Dialog';
import { Icon } from '@/components/ui/Icon';
import { InfoTooltip } from '@/components/ui/InfoTooltip';
import { ProgressRing } from '@/components/ui/ProgressRing';
import { card, field, linkBtn, primaryBtn, roundBtn, softBtn } from '@/components/ui/classes';
import { useDisplayPrefs } from '@/hooks/useDisplayPrefs';
import type { PMOSOverviewData } from '@/hooks/usePMOSOverview';
import { useAppStore } from '@/stores/appStore';
import { insightSourceMeta, readDiscoveryStates, updateDiscoveryState, type DiscoveryState, type DiscoveryStateMap } from '@/lib/pmos/discoveryActions';
import type { Insight, InsightTone } from '@/lib/pmos/insights';
import { insightsFromOverview } from '@/lib/pmos/overviewInsights';
import { useDoctorQuestion } from './useDoctorQuestion';
import { CardHead, type Lang } from './ui';
import { TONES, type Tone } from './visuals';

export interface TodaySymptoms {
  /** null when nothing was rated today. */
  label: string | null;
  tone: 'ok' | 'mid' | 'high';
  points?: string;
}

const TONE: Record<InsightTone, { box: string; icon: string }> = {
  positive: { box: 'bg-verde-soft', icon: 'text-verde-ink' },
  neutral: { box: 'bg-secondary', icon: 'text-vino' },
  attention: { box: 'bg-durazno-soft', icon: 'text-durazno-ink' },
};
/** Minimum data before the first links can show (matches the thresholds in lib/pmos/insights). */
const NEED = { cycles: 3, glucose: 4, days: 21 };
const chip = (on: boolean) => `inline-flex items-center gap-1.5 min-h-11 px-3.5 rounded-full text-sm font-semibold transition-colors cursor-pointer ${on ? 'bg-foreground text-background' : 'bg-card text-foreground hover:bg-rosa-soft'}`;

/** Context, corrections and dismissal of one discovery. */
const MoreDialog: React.FC<{ lang: Lang; insight: Insight; state: DiscoveryState; onChange: (patch: Partial<DiscoveryState>) => void; onClose: () => void }> = ({ lang, insight, state, onChange, onClose }) => {
  const es = lang === 'es';
  const [note, setNote] = useState(state.contextNote ?? '');
  const meta = insightSourceMeta(insight.id, lang);
  return (
    <Dialog title={es ? 'Sobre este descubrimiento' : 'About this discovery'} onClose={onClose}
      footer={<button type="button" className={`${primaryBtn} w-full`} onClick={() => { onChange({ contextNote: note.trim() || undefined }); onClose(); }}>{es ? 'Guardar' : 'Save'}</button>}>
      <p className={`rounded-3xl p-4 text-sm leading-relaxed text-foreground ${TONE[insight.tone].box}`}>{insight[lang]}</p>
      <p className="text-sm text-muted-foreground text-pretty">{es ? 'Origen' : 'Source'}: {meta.source}. {meta.limit}</p>
      <label className="flex flex-col gap-1.5 text-sm font-semibold text-foreground">{es ? 'Contexto' : 'Context'}
        <input value={note} maxLength={280} onChange={(e) => setNote(e.target.value)} placeholder={es ? 'Ej. semana de viaje o estrés' : 'e.g. travel or stressful week'} className={field} />
      </label>
      <div className="flex flex-wrap gap-2">
        <Link href={insight.id.startsWith('cycle-') ? '/period-history' : '/log'} className={softBtn}><Icon name="edit" size={18} />{es ? 'Corregir mis registros' : 'Edit my records'}</Link>
        <Link href="/tracking" className={softBtn}><Icon name="monitoring" size={18} />{es ? 'Hacer un seguimiento' : 'Track it'}</Link>
        <button type="button" className={softBtn} onClick={() => { onChange({ dismissed: !state.dismissed }); onClose(); }}>
          <Icon name={state.dismissed ? 'undo' : 'close'} size={18} />{state.dismissed ? (es ? 'Restaurar' : 'Restore') : (es ? 'Descartar' : 'Dismiss')}
        </button>
      </div>
    </Dialog>
  );
};

/** What the logs show together, one finding at a time, or what is missing to start finding links. */
export const DiscoveriesCard: React.FC<{ lang: Lang; data: PMOSOverviewData; today: TodaySymptoms; onAddGlucose: () => void; className?: string }> = ({ lang, data, today, onAddGlucose, className = '' }) => {
  const es = lang === 'es';
  const userId = useAppStore((s) => s.user?.id ?? null);
  const { hideNumbers } = useDisplayPrefs();
  const insights = useMemo(() => insightsFromOverview(data, hideNumbers), [data, hideNumbers]);
  const { state: questions, ask } = useDoctorQuestion();
  const [states, setStates] = useState<DiscoveryStateMap>({});
  const [showDismissed, setShowDismissed] = useState(false);
  const [index, setIndex] = useState(0);
  const [moreOpen, setMoreOpen] = useState(false);
  useEffect(() => { setStates(readDiscoveryStates(userId)); }, [userId]);

  const dismissed = insights.filter((i) => states[i.id]?.dismissed);
  const visible = showDismissed ? dismissed : insights.filter((i) => !states[i.id]?.dismissed);
  const at = Math.min(index, Math.max(0, visible.length - 1));
  const insight = visible[at];
  const state = insight ? states[insight.id] ?? {} : {};
  const change = (id: string, patch: Partial<DiscoveryState>) => setStates(updateDiscoveryState(userId, id, patch));

  const logged = new Set(data.dailyLogs.map((d) => d.date)).size;
  const needs: { icon: string; tone: Tone; label: string; value: number; max: number }[] = [
    { icon: 'calendar_month', tone: 'rosa', label: es ? 'Ciclos registrados' : 'Logged cycles', value: Math.max(0, new Set(data.periodStarts).size - 1), max: NEED.cycles },
    { icon: 'glucose', tone: 'durazno', label: es ? 'Glucosa en ayunas' : 'Fasting glucose', value: data.fastingGlucose.length, max: NEED.glucose },
    { icon: 'edit_note', tone: 'lila', label: es ? 'Días con registro diario' : 'Days with a daily log', value: logged, max: NEED.days },
  ];
  const question = insight ? questions[insight.id] : undefined;

  return (
    <section aria-labelledby="pmos-discoveries" className={`${card} flex flex-col gap-4 ${className}`}>
      <CardHead id="pmos-discoveries" title={<>{insights.length ? (es ? 'Lo que he descubierto' : 'What I have discovered') : (es ? 'Tus primeros descubrimientos' : 'Your first discoveries')}
        <InfoTooltip label={es ? 'Ayuda sobre los descubrimientos' : 'About discoveries'}>{es ? 'Son patrones recurrentes, cambios recientes y coincidencias de tus propios registros. No prueban causa y efecto. Llévalas a tu consulta para decidir juntas.' : 'Recurring patterns, recent changes and overlaps from your own logs. They do not prove cause and effect. Bring them to your appointment to decide together.'}</InfoTooltip></>} />

      {insight ? (
        <>
          <article className={`flex flex-1 flex-col gap-3 rounded-3xl p-4 ${TONE[insight.tone].box}`}>
            <div className="flex items-center justify-between gap-2">
              <span className="rounded-full bg-card px-2.5 py-1 text-[13px] font-semibold text-foreground">{insightSourceMeta(insight.id, lang).category}</span>
              <Icon name={insight.icon} size={22} className={TONE[insight.tone].icon} />
            </div>
            <p aria-live="polite" className="text-[15px] leading-snug text-foreground text-pretty">{insight[lang]}</p>
            <p className="text-sm text-muted-foreground">{es ? 'Origen' : 'Source'}: {insightSourceMeta(insight.id, lang).source}, {logged} {es ? 'días registrados' : 'days logged'}</p>
            {state.contextNote && <p className="text-sm text-foreground"><b className="font-semibold">{es ? 'Contexto' : 'Context'}:</b> {state.contextNote}</p>}
            <div className="mt-auto flex flex-wrap gap-2">
              <button type="button" aria-pressed={!!state.saved} onClick={() => change(insight.id, { saved: !state.saved })} className={chip(!!state.saved)}><Icon name="bookmark" size={18} />{state.saved ? (es ? 'Guardada' : 'Saved') : (es ? 'Guardar' : 'Save')}</button>
              <button type="button" disabled={question === 'saved' || question === 'saving'} className={chip(question === 'saved')}
                onClick={() => void ask(insight.id, es ? `Sobre esta observación de mis registros: "${insight.es}" ¿Qué conviene revisar en consulta?` : `About this observation from my logs: "${insight.en}" What should we review at my visit?`)}>
                <Icon name={question === 'saved' ? 'check' : 'help_outline'} size={18} />{question === 'saved' ? (es ? 'En consulta' : 'Added to visit') : (es ? 'Llevar a consulta' : 'Take to visit')}
              </button>
              <button type="button" onClick={() => setMoreOpen(true)} className={chip(false)}>{es ? 'Más' : 'More'}</button>
            </div>
            {question === 'error' && <p role="alert" className="text-sm text-destructive">{es ? 'No se pudo guardar. Revisa tu conexión.' : 'Could not save. Check your connection.'}</p>}
          </article>
          {visible.length > 1 && (
            <div className="flex items-center justify-between gap-2">
              <button type="button" className={roundBtn} aria-label={es ? 'Descubrimiento anterior' : 'Previous discovery'} disabled={at === 0} onClick={() => setIndex(at - 1)}><Icon name="arrow_left" size={20} /></button>
              <span className="text-sm text-muted-foreground tabular-nums">{at + 1} {es ? 'de' : 'of'} {visible.length}</span>
              <button type="button" className={roundBtn} aria-label={es ? 'Descubrimiento siguiente' : 'Next discovery'} disabled={at === visible.length - 1} onClick={() => setIndex(at + 1)}><Icon name="arrow_right" size={20} /></button>
            </div>
          )}
        </>
      ) : insights.length ? (
        <p className="text-sm text-muted-foreground">{es ? 'Descartaste todos los descubrimientos de ahora.' : 'You dismissed all current discoveries.'}</p>
      ) : (
        <>
          <p className="text-sm text-muted-foreground text-pretty">{es ? 'Con estos registros la app empieza a buscar relaciones entre tu sueño, tu ciclo y tu glucosa.' : 'With these records the app starts looking for links between your sleep, your cycle and your glucose.'}</p>
          <ul className="grid grid-cols-3 gap-2">
            {needs.map((n) => {
              const done = n.value >= n.max;
              const tone = TONES[done ? 'verde' : n.tone];
              return (
                <li key={n.label} className="flex flex-col items-center gap-2 text-center text-sm font-semibold leading-tight text-foreground">
                  <ProgressRing value={n.value} goal={n.max} stroke={tone.stroke} className="size-16"><Icon name={done ? 'check' : n.icon} size={24} className={tone.ink} /></ProgressRing>
                  <span>{n.label}<span className="mt-0.5 block font-normal text-muted-foreground tabular-nums">{Math.min(n.value, n.max)} {es ? 'de' : 'of'} {n.max}</span></span>
                </li>
              );
            })}
          </ul>
        </>
      )}
      {dismissed.length > 0 && (
        <button type="button" className={`${linkBtn} self-start`} onClick={() => { setShowDismissed((v) => !v); setIndex(0); }}>
          {showDismissed ? (es ? 'Ver descubrimientos activos' : 'Show active discoveries') : (es ? `Ver descartados (${dismissed.length})` : `Show dismissed (${dismissed.length})`)}
        </button>
      )}

      <div className="mt-auto flex flex-col gap-2.5">
        <p className="text-[15px] font-semibold text-foreground">
          {today.label ? <>{es ? 'Síntomas de hoy' : "Today's symptoms"}: <span className={today.tone === 'high' ? 'text-vino' : today.tone === 'mid' ? 'text-durazno-ink' : 'text-verde-ink'}>{today.label.toLowerCase()}</span>{today.points && <span className="font-normal text-sm text-muted-foreground"> ({today.points})</span>}</>
            : (es ? 'Hoy aún no registras síntomas' : 'No symptoms logged today')}
        </p>
        <div className="flex flex-wrap gap-2">
          <Link href="/log?tab=symptoms" className={`${today.label ? softBtn : primaryBtn} flex-1`}>{today.label ? (es ? 'Cambiar registro' : 'Edit log') : (es ? 'Registrar hoy' : 'Log today')}</Link>
          <button type="button" onClick={onAddGlucose} className={`${softBtn} flex-1`}>{es ? 'Añadir glucosa' : 'Add glucose'}</button>
        </div>
      </div>
      {insight && moreOpen && <MoreDialog key={insight.id} lang={lang} insight={insight} state={state} onChange={(patch) => change(insight.id, patch)} onClose={() => setMoreOpen(false)} />}
    </section>
  );
};
