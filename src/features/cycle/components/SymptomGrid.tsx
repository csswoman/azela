import React, { useState } from 'react';
import { InfoTooltip } from '@/components/ui/InfoTooltip';
import {
  SYMPTOM_CATALOG,
  SYMPTOM_GROUPS,
  symptomLabel,
  type Severity,
  type SymptomKey,
  type SymptomScores,
} from '@/lib/pmos/symptomCatalog';
import {
  INTERFERENCE_OPTIONS,
  SYMPTOM_STATUS_OPTIONS,
  focusRemainingLabel,
  formatSymptomList,
  statusLabel,
  type FocusDurationWeeks,
  type PreviousDaySymptom,
  type SymptomChangeStatus,
  type SymptomDayDetail,
  type SymptomFocusConfig,
} from '@/lib/pmos/symptomTracking';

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
  es: { 0: 'Ninguno', 1: 'Leve', 2: 'Media', 3: 'Fuerte' },
  en: { 0: 'None', 1: 'Mild', 2: 'Moderate', 3: 'Strong' },
};

function nextSeverity(current: Severity | undefined): Severity {
  if (current === undefined || current === null || current === 0) return 1;
  if (current === 1) return 2;
  if (current === 2) return 3;
  return 0;
}

const DURATION_OPTIONS: { value: FocusDurationWeeks; es: string; en: string }[] = [
  { value: 2, es: '2 semanas', en: '2 weeks' },
  { value: 4, es: '4 semanas', en: '4 weeks' },
  { value: 8, es: '8 semanas', en: '8 weeks' },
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

  const focusKeys = focus?.keys ?? [];
  const focusSet = new Set<string>(focusKeys);
  const visibleCatalog = SYMPTOM_CATALOG.filter(
    ([key]) => configured.includes(key) || focusSet.has(key) || scores[key] != null,
  );
  const focusedVisible = visibleCatalog.filter(([key]) => focusSet.has(key));
  const otherVisible = visibleCatalog.filter(([key]) => !focusSet.has(key));
  const activePresentKeys = visibleCatalog
    .map(([key]) => key)
    .filter((key) => {
      const s = scores[key];
      return s != null && s > 0;
    });
  const remainingLabel = focus && todayIso ? focusRemainingLabel(focus, todayIso, lang) : null;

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

  return (
    <section className="flex flex-col gap-3.5" aria-labelledby="log-symptoms-title">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <h2 id="log-symptoms-title" className="text-lg font-semibold text-foreground tracking-[-0.015em]">
            {es ? 'Síntomas' : 'Symptoms'}
          </h2>
          <InfoTooltip label={es ? 'Información sobre síntomas' : 'About symptom tracking'}>
            <p>
              {es
                ? 'Marca solo lo que quieras registrar. Sin evaluar no significa que no tuviste el síntoma. Mejoró indica que sigue presente con menor intensidad. La escala describe tu percepción, no es una evaluación clínica.'
                : 'Rate only what you want to record. Unrated does not mean absent. Improved means it is still present at lower intensity. This scale describes your perception, not a clinical assessment.'}
            </p>
          </InfoTooltip>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {statusSlot}
          <button
            type="button"
            aria-expanded={picking}
            onClick={() => setPicking((v) => !v)}
            className={`inline-flex items-center gap-2 min-h-10 px-4 rounded-full border text-sm font-medium transition-colors cursor-pointer ${
              picking
                ? 'bg-foreground text-background border-foreground'
                : 'bg-card text-foreground border-border-separator hover:bg-muted'
            }`}
          >
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">tune</span>
            {es ? 'Elegir síntomas' : 'Choose symptoms'}
          </button>
        </div>
      </div>

      {/* Previous-day symptom follow-up */}
      {previousDaySymptoms.length > 0 && onFollowUpStatus && (
        <div className="rounded-2xl bg-muted border border-border p-4 flex flex-col gap-3">
          <p className="text-sm text-foreground">
            {es
              ? `Ayer registraste ${formatSymptomList(previousDaySymptoms.map((s) => s.label), lang)}.`
              : `Yesterday you logged ${formatSymptomList(previousDaySymptoms.map((s) => s.label), lang)}.`}
          </p>
          <div className="flex flex-col gap-3">
            {previousDaySymptoms.map((item) => {
              const currentStatus = details[item.key]?.status;
              const currentScore = scores[item.key];
              const effectiveStatus: SymptomChangeStatus | undefined =
                currentStatus ?? (currentScore === 0 ? 'resolved' : undefined);
              return (
                <div key={item.key} className="flex flex-col gap-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-sm font-semibold text-foreground">{item.label}</span>
                    {currentScore === undefined && (
                      <span className="text-xs text-text-tertiary">
                        {es ? 'Sin evaluar hoy' : 'Not rated today'}
                      </span>
                    )}
                  </div>
                  <div className="flex flex-wrap gap-2" role="group" aria-label={item.label}>
                    {SYMPTOM_STATUS_OPTIONS.map((opt) => {
                      const selected = effectiveStatus === opt.value;
                      return (
                        <button
                          key={opt.value}
                          type="button"
                          aria-pressed={selected}
                          onClick={() => onFollowUpStatus(item, opt.value)}
                          className={`min-h-10 px-3.5 rounded-full border text-xs font-semibold transition-colors cursor-pointer ${
                            selected
                              ? opt.value === 'resolved'
                                ? 'bg-verde-soft border-verde text-verde-ink'
                                : 'bg-rosa-soft border-[1.5px] border-rosa text-vino'
                              : 'bg-card border-border-separator text-foreground hover:bg-segmented'
                          }`}
                        >
                          {opt[lang]}
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
          <div className="pt-1">
            <button
              type="button"
              onClick={() => setPicking(true)}
              className="inline-flex items-center gap-1.5 min-h-10 text-xs font-semibold text-vino hover:underline cursor-pointer"
            >
              <span className="material-symbols-outlined text-[16px]" aria-hidden="true">add</span>
              {es ? 'Registrar otro síntoma' : 'Log another symptom'}
            </button>
          </div>
        </div>
      )}

      <p className="text-xs text-text-tertiary">
        {es
          ? 'Toca el síntoma para cambiar su intensidad. Usa el 0 para registrar ausencia. Dejarlo sin marcar significa sin evaluar.'
          : 'Tap a symptom to change its intensity. Use 0 to record absence. Leaving it blank means unrated.'}
      </p>

      {picking && (
        <div className="rounded-2xl bg-muted border border-border p-4 flex flex-col gap-4">
          {onFocusChange && (
            <div className="rounded-2xl bg-card border border-border p-3.5 flex flex-col gap-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs font-semibold uppercase tracking-wide text-text-tertiary">
                  {es ? 'Monitorizar próximas semanas' : 'Track for the next weeks'}
                </p>
                {remainingLabel && (
                  <span className="text-xs font-medium text-vino">{remainingLabel}</span>
                )}
              </div>
              <p className="text-xs text-text-tertiary">
                {es
                  ? 'Marca los síntomas con «Seguir» para verlos siempre primero.'
                  : 'Mark symptoms with “Follow” to always show them first.'}
              </p>
              <div className="flex flex-wrap gap-2" role="group" aria-label={es ? 'Duración del seguimiento' : 'Tracking duration'}>
                {DURATION_OPTIONS.map((opt) => {
                  const selected = (focus?.durationWeeks ?? 4) === opt.value;
                  return (
                    <button
                      key={String(opt.value)}
                      type="button"
                      aria-pressed={selected}
                      disabled={focusKeys.length === 0}
                      onClick={() => setFocusDuration(opt.value)}
                      className={`min-h-10 px-3.5 rounded-full border text-xs font-semibold transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
                        selected
                          ? 'bg-foreground text-background border-foreground'
                          : 'bg-muted text-foreground border-border-separator hover:bg-segmented'
                      }`}
                    >
                      {opt[lang]}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          <div className="grid gap-4 sm:grid-cols-2">
            {Object.entries(SYMPTOM_GROUPS).map(([group, title]) => (
              <fieldset key={group} className="flex flex-col gap-1">
                <legend className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-text-tertiary">
                  {title[lang]}
                </legend>
                {SYMPTOM_CATALOG.filter(([, g]) => g === group).map(([key, , nameEs, nameEn]) => {
                  const checked = configured.includes(key);
                  const isFocused = focusSet.has(key);
                  return (
                    <div
                      key={key}
                      className="flex min-h-10 items-center justify-between gap-2 rounded-xl px-2 py-1 hover:bg-card/70"
                    >
                      <label className="flex flex-1 min-w-0 cursor-pointer items-center gap-2.5 text-sm text-foreground">
                        <input
                          type="checkbox"
                          className="size-4 shrink-0 accent-primary"
                          checked={checked}
                          onChange={(e) =>
                            onConfiguredChange(
                              e.target.checked
                                ? [...new Set([...configured, key])]
                                : configured.filter((k) => k !== key),
                            )
                          }
                        />
                        <span className="truncate">{es ? nameEs : nameEn}</span>
                      </label>
                      {onFocusChange && (
                        <button
                          type="button"
                          aria-pressed={isFocused}
                          onClick={() => toggleFocusKey(key)}
                          className={`min-h-8 px-2.5 rounded-full text-xs font-semibold border transition-colors shrink-0 cursor-pointer ${
                            isFocused
                              ? 'bg-rosa-soft border-rosa text-vino'
                              : 'bg-card border-border-separator text-text-tertiary hover:text-foreground'
                          }`}
                        >
                          {isFocused ? (es ? 'Siguiendo' : 'Following') : (es ? 'Seguir' : 'Follow')}
                        </button>
                      )}
                    </div>
                  );
                })}
              </fieldset>
            ))}
          </div>
          <p className="text-xs text-text-tertiary">
            {es
              ? 'Ocultar un síntoma conserva su historial y lo que ya marcaste hoy.'
              : 'Hiding a symptom keeps its history and today’s existing rating.'}
          </p>
        </div>
      )}

      {visibleCatalog.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          {es ? 'Elige al menos un síntoma arriba para comenzar.' : 'Choose at least one symptom above to get started.'}
        </p>
      ) : (
        (() => {
          const renderChip = (key: SymptomKey) => {
            const score = scores[key];
            const rated = score != null;
            const present = score != null && score > 0;
            const absent = score === 0;
            const next = nextSeverity(score);
            const label = chipLabel(key);
            const detail = details[key];
            const statusText = detail?.status ? statusLabel(detail.status, lang) : null;
            const sevText = absent
              ? (statusText === statusLabel('resolved', lang) ? statusText : (es ? 'Ausente' : 'Absent'))
              : rated
                ? SEVERITY_LABEL[lang][score]
                : (es ? 'Sin evaluar' : 'Unrated');

            const chipTone = present
              ? detail?.status === 'improved'
                ? 'bg-durazno-soft border-durazno text-durazno-ink'
                : 'bg-rosa-soft border-rosa text-vino'
              : absent
                ? 'bg-verde-soft border-verde text-verde-ink'
                : 'bg-muted border-border-separator text-foreground';

            return (
              <div key={key} className={`inline-flex max-w-full items-stretch rounded-full border-[1.5px] overflow-hidden ${chipTone}`}>
                <button
                  type="button"
                  aria-pressed={rated}
                  aria-label={`${label}: ${sevText}${present && statusText ? ` · ${statusText}` : ''}`}
                  onClick={() => onScoreChange(key, next)}
                  className="min-w-0 min-h-11 sm:min-h-10 px-3 py-2 text-sm font-semibold inline-flex items-center gap-2 hover:bg-segmented/40 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring cursor-pointer"
                >
                  <span>{label}</span>
                  <span className={`text-xs ${!rated ? 'text-text-tertiary font-normal' : ''}`}>
                    {sevText}
                    {present && statusText ? ` · ${statusText}` : ''}
                  </span>
                </button>
                <button
                  type="button"
                  aria-label={rated ? `${es ? 'Quitar valoración de' : 'Clear rating for'} ${label}`
                    : `${es ? 'Marcar ausencia de' : 'Mark as absent:'} ${label}`}
                  title={rated ? (es ? 'Dejar sin evaluar' : 'Leave unrated') : (es ? 'No tuve este síntoma' : 'I did not have this symptom')}
                  onClick={() => onScoreChange(key, rated ? null : 0)}
                  className="min-h-11 sm:min-h-10 min-w-10 px-2 border-l border-current/15 hover:bg-card/60 inline-flex items-center justify-center focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring cursor-pointer"
                >
                  <span className="material-symbols-outlined text-[16px]" aria-hidden="true">{rated ? 'close' : 'exposure_zero'}</span>
                </button>
              </div>
            );
          };

          const renderRemaining = () => {
            if (otherVisible.length === 0) return null;
            if (otherVisible.length <= 5 && focusedVisible.length === 0) {
              return (
                <div className="flex flex-wrap gap-2.5" role="group" aria-labelledby="log-symptoms-title">
                  {otherVisible.map(([key]) => renderChip(key))}
                </div>
              );
            }
            return (
              <div className="flex flex-col gap-4" role="group" aria-label={es ? 'Otros síntomas' : 'Other symptoms'}>
                {Object.entries(SYMPTOM_GROUPS).map(([group, title]) => {
                  const items = otherVisible.filter(([, g]) => g === group);
                  if (items.length === 0) return null;
                  return (
                    <div key={group} className="flex flex-col gap-2">
                      <h3 className="text-xs font-semibold uppercase tracking-wide text-text-tertiary">
                        {title[lang]}
                      </h3>
                      <div className="flex flex-wrap gap-2.5">
                        {items.map(([key]) => renderChip(key))}
                      </div>
                    </div>
                  );
                })}
              </div>
            );
          };

          return (
            <div className="flex flex-col gap-4">
              {focusedVisible.length > 0 && (
                <div className="flex flex-col gap-2" role="group" aria-label={es ? 'Siguiendo ahora' : 'Tracking now'}>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="text-xs font-semibold uppercase tracking-wide text-vino">
                      {es ? 'Siguiendo ahora' : 'Tracking now'}
                    </h3>
                    {remainingLabel && (
                      <span className="text-xs text-text-tertiary">{remainingLabel}</span>
                    )}
                  </div>
                  <div className="flex flex-wrap gap-2.5">
                    {focusedVisible.map(([key]) => renderChip(key))}
                  </div>
                </div>
              )}

              {renderRemaining()}

              {/* Daily-life interference for active symptoms */}
              {onDetailChange && activePresentKeys.length > 0 && (
                <div className="rounded-2xl bg-muted border border-border p-4 flex flex-col gap-3">
                  <p className="text-xs font-semibold uppercase tracking-wide text-text-tertiary">
                    {es ? '¿Cuánto interfirió en tu día?' : 'How much did it affect your day?'}
                  </p>
                  <div className="flex flex-col gap-2.5">
                    {activePresentKeys.map((key) => {
                      const currentInterference = details[key]?.interference;
                      const label = chipLabel(key);
                      return (
                        <div key={key} className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                          <span className="text-sm font-medium text-foreground">{label}</span>
                          <div className="flex flex-wrap gap-1.5" role="group" aria-label={`${es ? 'Interferencia de' : 'Impact of'} ${label}`}>
                            {INTERFERENCE_OPTIONS.map((opt) => {
                              const selected = currentInterference === opt.value;
                              return (
                                <button
                                  key={opt.value}
                                  type="button"
                                  aria-pressed={selected}
                                  onClick={() =>
                                    onDetailChange(key, {
                                      interference: selected ? undefined : opt.value,
                                    })
                                  }
                                  className={`min-h-10 px-3 rounded-full border text-xs font-semibold transition-colors cursor-pointer ${
                                    selected
                                      ? 'bg-foreground text-background border-foreground'
                                      : 'bg-card border-border-separator text-foreground hover:bg-segmented'
                                  }`}
                                >
                                  {opt[lang]}
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          );
        })()
      )}
    </section>
  );
};
