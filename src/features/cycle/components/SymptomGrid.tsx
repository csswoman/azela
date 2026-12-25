'use client';

import React, { useEffect, useId, useRef, useState } from 'react';
import { Dialog } from '@/components/ui/Dialog';
import { Icon } from '@/components/ui/Icon';
import { InfoTooltip } from '@/components/ui/InfoTooltip';
import { primaryBtn, softBtn } from '@/components/ui/classes';
import { toneVars } from '@/features/skincare/ui';
import { GROUP_TONE, SYMPTOM_ICON } from '@/lib/cycle/dailyLogView';
import {
  SYMPTOM_CATALOG,
  SYMPTOM_GROUPS,
  symptomLabel,
  type Severity,
  type SymptomGroup,
  type SymptomKey,
  type SymptomScores,
} from '@/lib/pmos/symptomCatalog';
import {
  INTERFERENCE_OPTIONS,
  SYMPTOM_STATUS_OPTIONS,
  focusRemainingLabel,
  statusLabel,
  type FocusDurationWeeks,
  type PreviousDaySymptom,
  type SymptomChangeStatus,
  type SymptomDayDetail,
  type SymptomFocusConfig,
} from '@/lib/pmos/symptomTracking';
import { cardTitle, Choice, focusRing, onSolid } from './logVisuals';

/**
 * Legacy quick-log symptom keys kept exported for Trends and PremenstrualPatternCard.
 */
export const SYMPTOMS: { key: string; es: string }[] = [
  { key: 'Mild Cramps', es: 'Cólicos' },
  { key: 'Pelvic Pain', es: 'Dolor pélvico' },
  { key: 'Bloating', es: 'Hinchazón' },
  { key: 'Sugar Cravings', es: 'Antojos de azúcar' },
  { key: 'Energy Crash After Meals', es: 'Bajón después de comer' },
  { key: 'Headache', es: 'Dolor de cabeza' },
  { key: 'Breast Tenderness', es: 'Sensibilidad en senos' },
  { key: 'Spotting', es: 'Manchado' },
  { key: 'Nausea / Stomach Upset', es: 'Náuseas o malestar estomacal' },
  { key: 'Back Pain', es: 'Dolor de espalda' },
  { key: 'Acne Flare', es: 'Brote de acné' },
  { key: 'Anxiety', es: 'Ansiedad' },
  { key: 'High Libido', es: 'Libido alta' },
  { key: 'Binge / Loss of Control', es: 'Atracón o pérdida de control' },
  { key: 'Emotional Eating', es: 'Comer por emociones' },
  { key: 'Skipped Meals', es: 'Me salté comidas' },
];

interface SymptomGridProps {
  scores: SymptomScores;
  onScoreChange: (key: SymptomKey, next: Severity | null) => void;
  configured: string[];
  onConfiguredChange: (next: string[]) => void;
  lang?: 'es' | 'en';
  statusSlot?: React.ReactNode;
  focus?: SymptomFocusConfig | null;
  onFocusChange?: (next: SymptomFocusConfig | null) => void;
  todayIso?: string;
  details?: Partial<Record<SymptomKey, SymptomDayDetail>>;
  onDetailChange?: (key: SymptomKey, patch: Partial<SymptomDayDetail> | null) => void;
  previousDaySymptoms?: PreviousDaySymptom[];
  onFollowUpStatus?: (item: PreviousDaySymptom, status: SymptomChangeStatus) => void;
}

const CHIP_SHORT_ES: Partial<Record<SymptomKey, string>> = {
  bloating: 'Hinchazón',
  hair_loss: 'Caída de cabello',
};

const SEVERITY_LABEL: Record<'es' | 'en', Record<Severity, string>> = {
  es: { 0: 'No tuve', 1: 'Leve', 2: 'Media', 3: 'Fuerte' },
  en: { 0: 'Did not have', 1: 'Mild', 2: 'Moderate', 3: 'Strong' },
};

/** Diameter of the fill inside a bubble for each severity, in percent. */
const FILL: Record<Severity, number> = { 0: 0, 1: 54, 2: 77, 3: 100 };
const STATUS_ICON: Record<SymptomChangeStatus, string> = { resolved: 'check', improved: 'trend_better', same: 'arrow_forward', worsened: 'trend_worse' };
const GROUPS = Object.keys(SYMPTOM_GROUPS) as SymptomGroup[];
const groupOf = (key: SymptomKey) => SYMPTOM_CATALOG.find(([k]) => k === key)![1];

const DURATION_OPTIONS: { value: FocusDurationWeeks; es: string; en: string }[] = [
  { value: 2, es: '2 sem.', en: '2 wk' },
  { value: 4, es: '4 sem.', en: '4 wk' },
  { value: 8, es: '8 sem.', en: '8 wk' },
  { value: null, es: 'Sin límite', en: 'No limit' },
];

export const SymptomGrid: React.FC<SymptomGridProps> = ({
  scores,
  onScoreChange,
  configured,
  onConfiguredChange,
  lang = 'es',
  statusSlot,
  focus = null,
  onFocusChange,
  todayIso = '',
  details = {},
  onDetailChange,
  previousDaySymptoms = [],
  onFollowUpStatus,
}) => {
  const es = lang === 'es';
  const [picking, setPicking] = useState(false);
  const [open, setOpen] = useState<SymptomKey | null>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const panelId = useId();

  const focusKeys = focus?.keys ?? [];
  const focusSet = new Set<string>(focusKeys);
  const visibleCatalog = SYMPTOM_CATALOG.filter(
    ([key]) => configured.includes(key) || focusSet.has(key) || scores[key] != null,
  );
  const focusedVisible = visibleCatalog.filter(([key]) => focusSet.has(key));
  const otherVisible = visibleCatalog.filter(([key]) => !focusSet.has(key));
  const remainingLabel = focus && todayIso ? focusRemainingLabel(focus, todayIso, lang) : null;

  // The rating panel closes when its symptom is no longer on screen.
  const openKey = open && visibleCatalog.some(([key]) => key === open) ? open : null;
  useEffect(() => {
    if (openKey) panelRef.current?.scrollIntoView({ block: 'nearest', behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  }, [openKey]);

  const chipLabel = (key: SymptomKey) =>
    (es && CHIP_SHORT_ES[key]) || symptomLabel(key, lang);

  const toggleFocusKey = (key: SymptomKey) => {
    if (!onFocusChange) return;
    const exists = focusSet.has(key);
    const nextKeys = exists ? focusKeys.filter((k) => k !== key) : [...focusKeys, key];
    if (nextKeys.length === 0) {
      onFocusChange(null);
      return;
    }
    if (!exists && !configured.includes(key)) {
      onConfiguredChange([...configured, key]);
    }
    onFocusChange({
      keys: nextKeys,
      durationWeeks: focus?.durationWeeks ?? 4,
      startedAt: focus?.startedAt || todayIso || new Date().toISOString().slice(0, 10),
    });
  };

  const setFocusDuration = (durationWeeks: FocusDurationWeeks) => {
    if (!onFocusChange || !focus || focus.keys.length === 0) return;
    onFocusChange({
      ...focus,
      durationWeeks,
      startedAt: todayIso || focus.startedAt || new Date().toISOString().slice(0, 10),
    });
  };

  const bubble = (key: SymptomKey) => {
    const score = scores[key];
    const status = details[key]?.status;
    const label = chipLabel(key);
    const reading = score == null
      ? (es ? 'Sin evaluar' : 'Unrated')
      : `${SEVERITY_LABEL[lang][score]}${score > 0 && status ? `, ${statusLabel(status, lang).toLowerCase()}` : ''}`;
    return (
      <button key={key} type="button" aria-expanded={openKey === key} aria-controls={openKey === key ? panelId : undefined} aria-label={`${label}: ${reading}`}
        onClick={() => setOpen(openKey === key ? null : key)} style={toneVars(GROUP_TONE[groupOf(key)])}
        className={`flex cursor-pointer flex-col items-center gap-1.5 rounded-2xl pb-1.5 pt-1 text-center text-sm font-medium leading-[1.15] tracking-[-0.01em] text-foreground ${focusRing}`}>
        <span className={`relative isolate grid size-[62px] place-items-center rounded-full ${score === 0 ? 'text-muted-foreground shadow-[inset_0_0_0_2px_var(--border-separator)]' : 'bg-[var(--c1)]'} ${score != null && score >= 2 ? onSolid : score === 0 ? '' : 'text-[var(--ct)]'} ${openKey === key ? 'outline outline-[2.5px] outline-offset-[3px] outline-foreground' : ''}`}>
          <span aria-hidden="true" className="absolute inset-0 -z-10 m-auto rounded-full bg-[var(--c)] transition-[width,height] duration-200 motion-reduce:transition-none" style={{ width: `${FILL[score ?? 0]}%`, height: `${FILL[score ?? 0]}%` }} />
          <Icon name={score === 0 ? 'close' : SYMPTOM_ICON[key]} size={24} className={score === 1 ? onSolid : ''} />
        </span>
        <span>{label}<small className="mt-0.5 block text-[13px] font-normal text-muted-foreground">{reading}</small></span>
      </button>
    );
  };

  /** A group takes room in proportion to how many symptoms it has. */
  const cluster = (id: string, title: string, keys: SymptomKey[], minWidth: number) => keys.length > 0 && (
    <div key={id} role="group" aria-label={title} style={{ flex: `${keys.length} 1 ${Math.max(keys.length * 80, minWidth)}px`, maxWidth: `${Math.max(keys.length * 132, minWidth)}px` }}>
      <h3 className="mb-2.5 pl-1 text-[13px] text-muted-foreground">{title}</h3>
      <div className="grid grid-cols-[repeat(auto-fit,minmax(76px,1fr))] gap-y-2">{keys.map(bubble)}</div>
    </div>
  );

  const openScore = openKey ? scores[openKey] : undefined;

  return (
    <section className="flex flex-col gap-4" aria-labelledby="log-symptoms-title">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1">
          <h2 id="log-symptoms-title" className={cardTitle}>{es ? 'Síntomas' : 'Symptoms'}</h2>
          <InfoTooltip label={es ? 'Información sobre síntomas' : 'About symptom tracking'}>
            <p>
              {es
                ? 'Marca solo lo que quieras registrar. «Sin evaluar» no significa que no tuviste el síntoma: para eso está «No tuve».'
                : 'Rate only what you want to record. “Unrated” does not mean absent: use “Did not have” for that.'}
            </p>
            <p>
              {es
                ? '«Mejoró» indica que sigue presente con menor intensidad. La escala describe tu percepción, no es una evaluación clínica.'
                : '“Improved” means it is still present at lower intensity. This scale describes your perception, not a clinical assessment.'}
            </p>
          </InfoTooltip>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {statusSlot}
          <button type="button" aria-haspopup="dialog" onClick={() => setPicking(true)} className={softBtn}>
            <Icon name="tune" size={18} />{es ? 'Elegir síntomas' : 'Choose symptoms'}
          </button>
        </div>
      </div>

      {previousDaySymptoms.length > 0 && onFollowUpStatus && (
        <div className="flex flex-col gap-3 rounded-3xl bg-secondary p-4">
          <p className="text-sm text-muted-foreground">
            {previousDaySymptoms.length > 1
              ? (es ? 'El día anterior los registraste. ¿Cómo van ahora?' : 'You logged these the day before. How are they now?')
              : (es ? 'El día anterior lo registraste. ¿Cómo va ahora?' : 'You logged this the day before. How is it now?')}
          </p>
          {previousDaySymptoms.map((item) => {
            const effective: SymptomChangeStatus | undefined = details[item.key]?.status ?? (scores[item.key] === 0 ? 'resolved' : undefined);
            return (
              <div key={item.key} className="flex flex-col gap-1.5" style={toneVars(GROUP_TONE[groupOf(item.key)])}>
                <p className="text-[15px] font-semibold text-foreground">{item.label} <span className="text-sm font-normal text-muted-foreground">{es ? 'antes' : 'before:'} {SEVERITY_LABEL[lang][item.previousSeverity].toLowerCase()}</span></p>
                <div className="grid grid-cols-4 gap-1.5" role="group" aria-label={item.label}>
                  {SYMPTOM_STATUS_OPTIONS.map((opt) => {
                    const on = effective === opt.value;
                    return (
                      <button key={opt.value} type="button" aria-pressed={on} onClick={() => onFollowUpStatus(item, opt.value)}
                        className={`flex min-h-[58px] min-w-0 cursor-pointer flex-col items-center justify-center gap-1 rounded-2xl text-xs tracking-[-0.02em] sm:text-[13px] transition-colors ${focusRing} ${on ? 'bg-foreground font-semibold text-background' : 'bg-card font-medium text-foreground hover:bg-segmented'}`}>
                        <Icon name={STATUS_ICON[opt.value]} size={20} className={on ? '' : 'text-[var(--ct)]'} />{opt[lang]}
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {visibleCatalog.length === 0 ? (
        <p className="text-sm text-muted-foreground">{es ? 'Elige al menos un síntoma para comenzar.' : 'Choose at least one symptom to get started.'}</p>
      ) : (
        <div className="flex flex-wrap gap-x-2 gap-y-4">
          {cluster('focus', `${es ? 'Siguiendo ahora' : 'Tracking now'}${remainingLabel ? `, ${remainingLabel.toLowerCase()}` : ''}`, focusedVisible.map(([key]) => key), 240)}
          {GROUPS.map((g) => cluster(g, g === 'body' ? (es ? 'Dolor y más' : 'Pain & more') : SYMPTOM_GROUPS[g][lang], otherVisible.filter(([, group]) => group === g).map(([key]) => key), g === 'body' ? 80 : 150))}
        </div>
      )}

      {openKey ? (
        <div ref={panelRef} id={panelId} style={toneVars(GROUP_TONE[groupOf(openKey)])} className="flex scroll-mb-24 flex-col gap-3.5 rounded-3xl bg-[var(--c1)] p-4">
          <div className="flex items-center justify-between gap-3">
            <h3 className="text-base font-semibold text-foreground">{chipLabel(openKey)}</h3>
            <button type="button" onClick={() => { if (openScore != null) onScoreChange(openKey, null); setOpen(null); }}
              className={`-my-2 min-h-11 cursor-pointer text-sm font-semibold text-vino underline-offset-4 hover:underline ${focusRing}`}>
              {openScore != null ? (es ? 'Dejar sin evaluar' : 'Leave unrated') : (es ? 'Cerrar' : 'Close')}
            </button>
          </div>
          <div className="grid grid-cols-4 gap-1" role="group" aria-label={es ? 'Intensidad' : 'Intensity'}>
            {([0, 1, 2, 3] as const).map((n) => (
              <button key={n} type="button" aria-pressed={openScore === n} onClick={() => onScoreChange(openKey, n)}
                className={`flex cursor-pointer flex-col items-center gap-1.5 rounded-2xl px-1 py-2 text-sm leading-tight transition-colors ${focusRing} ${openScore === n ? 'bg-foreground font-semibold text-background' : 'font-medium text-foreground hover:bg-card/60'}`}>
                <span className="grid size-11 place-items-center rounded-full bg-card"><span className="rounded-full bg-[var(--c)]" style={{ width: `${FILL[n]}%`, height: `${FILL[n]}%` }} /></span>
                {SEVERITY_LABEL[lang][n]}
              </button>
            ))}
          </div>
          {onDetailChange && openScore != null && openScore > 0 && (
            <div className="flex flex-col gap-2">
              <p className="text-sm font-semibold text-foreground">{es ? '¿Cuánto interfirió en tu día?' : 'How much did it affect your day?'}</p>
              <Choice label={`${es ? 'Interferencia de' : 'Impact of'} ${chipLabel(openKey)}`} className="bg-card" value={details[openKey]?.interference}
                options={INTERFERENCE_OPTIONS.map((o) => ({ id: o.value, label: o[lang] }))}
                onChange={(v) => onDetailChange(openKey, { interference: details[openKey]?.interference === v ? undefined : v })} />
            </div>
          )}
        </div>
      ) : visibleCatalog.length > 0 && (
        <p className="text-sm text-muted-foreground">
          {es ? 'Toca un síntoma para decir cuánto lo sentiste. La burbuja se llena según la intensidad.' : 'Tap a symptom to say how strong it was. The bubble fills up with its intensity.'}
        </p>
      )}

      {picking && (
        <Dialog onClose={() => setPicking(false)} size="lg" title={es ? 'Elige tus síntomas' : 'Choose your symptoms'}
          description={es ? 'Ocultar un síntoma conserva su historial y lo que ya marcaste hoy.' : 'Hiding a symptom keeps its history and today’s existing rating.'}
          footer={<button type="button" onClick={() => setPicking(false)} className={`${primaryBtn} w-full sm:w-auto`}>{es ? 'Listo' : 'Done'}</button>}
          bodyClassName="flex flex-col gap-6">
          {onFocusChange && (
            <div className="flex flex-col gap-2.5">
              <div>
                <h3 className="text-base font-semibold text-foreground">{es ? 'Seguir de cerca' : 'Follow closely'}</h3>
                <p className="mt-0.5 text-sm text-muted-foreground">
                  {es ? 'Los síntomas con «Seguir» aparecen siempre primero durante este tiempo.' : 'Symptoms marked “Follow” always show first for this long.'}
                  {remainingLabel && ` ${remainingLabel}.`}
                </p>
              </div>
              <div role="group" aria-label={es ? 'Duración del seguimiento' : 'Tracking duration'} className="grid max-w-lg grid-cols-4 gap-0.5 rounded-full bg-segmented p-1">
                {DURATION_OPTIONS.map((opt) => {
                  const on = (focus?.durationWeeks === undefined ? 4 : focus.durationWeeks) === opt.value;
                  return (
                    <button key={String(opt.value)} type="button" aria-pressed={on} disabled={focusKeys.length === 0} onClick={() => setFocusDuration(opt.value)}
                      className={`min-h-10 cursor-pointer rounded-full px-1.5 text-sm transition-colors disabled:cursor-default disabled:opacity-50 ${focusRing} ${on ? 'bg-foreground font-semibold text-background' : 'font-medium text-foreground'}`}>
                      {opt[lang]}
                    </button>
                  );
                })}
              </div>
            </div>
          )}
          <div className="grid gap-x-8 gap-y-6 sm:grid-cols-2">
            {GROUPS.map((group) => (
              <fieldset key={group} className="m-0 min-w-0 border-0 p-0" style={toneVars(GROUP_TONE[group])}>
                <legend className="mb-1 p-0 text-sm text-muted-foreground">{SYMPTOM_GROUPS[group][lang]}</legend>
                {SYMPTOM_CATALOG.filter(([, g]) => g === group).map(([key]) => {
                  const checked = configured.includes(key);
                  const followed = focusSet.has(key);
                  return (
                    <div key={key} className="flex items-center gap-2">
                      <button type="button" role="checkbox" aria-checked={checked}
                        onClick={() => onConfiguredChange(checked ? configured.filter((k) => k !== key) : [...new Set([...configured, key])])}
                        className={`flex min-h-11 min-w-0 flex-1 cursor-pointer items-center gap-3 rounded-2xl text-left text-[15px] font-medium leading-tight text-foreground ${focusRing}`}>
                        <span className={`grid size-[26px] shrink-0 place-items-center rounded-[9px] ${checked ? `bg-[var(--c)] ${onSolid}` : 'border-2 border-muted-foreground/60'}`}>{checked && <Icon name="check" size={16} weight="bold" />}</span>
                        {symptomLabel(key, lang)}
                      </button>
                      {onFocusChange && (
                        <button type="button" aria-pressed={followed} aria-label={`${es ? 'Seguir' : 'Follow'} ${symptomLabel(key, lang)}`} onClick={() => toggleFocusKey(key)}
                          className={`min-h-10 shrink-0 cursor-pointer rounded-full px-3 text-sm transition-colors ${focusRing} ${followed ? 'bg-[var(--c1)] font-semibold text-[var(--ct)]' : 'font-medium text-muted-foreground hover:text-foreground'}`}>
                          {followed ? (es ? 'Siguiendo' : 'Following') : (es ? 'Seguir' : 'Follow')}
                        </button>
                      )}
                    </div>
                  );
                })}
              </fieldset>
            ))}
          </div>
        </Dialog>
      )}
    </section>
  );
};
