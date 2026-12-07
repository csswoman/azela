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

export const SymptomGrid: React.FC<SymptomGridProps> = ({
  scores,
  onScoreChange,
  configured,
  onConfiguredChange,
  lang = 'es',
  statusSlot,
}) => {
  const es = lang === 'es';
  const [picking, setPicking] = useState(false);

  const visibleCatalog = SYMPTOM_CATALOG.filter(
    ([key]) => configured.includes(key) || scores[key] != null,
  );

  const chipLabel = (key: SymptomKey) =>
    (es && CHIP_SHORT_ES[key]) || symptomLabel(key, lang);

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
                ? 'Marca solo lo que quieras registrar. Sin registrar no significa que no tuviste el síntoma. La escala describe tu percepción, no es una evaluación clínica.'
                : 'Rate only what you want to record. Unrecorded does not mean absent. This scale describes your perception, not a clinical assessment.'}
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

      <p className="text-xs text-text-tertiary">
        {es
          ? 'Toca el síntoma para cambiar la intensidad. Usa el 0 para registrar que no lo tuviste. Puedes quitar una valoración para dejarla en blanco.'
          : 'Tap a symptom to change its intensity. Use 0 to record its absence. Clear a rating to leave it blank.'}
      </p>

      {picking && (
        <div className="rounded-2xl bg-muted border border-border p-4 flex flex-col gap-4">
          <div className="grid gap-4 sm:grid-cols-2">
            {Object.entries(SYMPTOM_GROUPS).map(([group, title]) => (
              <fieldset key={group} className="flex flex-col gap-1">
                <legend className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-text-tertiary">
                  {title[lang]}
                </legend>
                {SYMPTOM_CATALOG.filter(([, g]) => g === group).map(([key, , nameEs, nameEn]) => {
                  const checked = configured.includes(key);
                  return (
                    <label
                      key={key}
                      className="flex min-h-10 cursor-pointer items-center gap-2.5 rounded-xl px-2 py-1 text-sm text-foreground hover:bg-card/70"
                    >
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
                      <span>{es ? nameEs : nameEn}</span>
                    </label>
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
            const next = nextSeverity(score);
            const label = chipLabel(key);
            const sevText = rated ? SEVERITY_LABEL[lang][score] : null;

            return (
              <div key={key} className={`inline-flex max-w-full items-stretch rounded-full border-[1.5px] overflow-hidden ${
                present ? 'bg-rosa-soft border-rosa text-vino' : 'bg-muted border-border-separator text-foreground'
              }`}>
                <button type="button" aria-pressed={rated}
                  aria-label={`${label}${sevText ? `: ${sevText}` : ''}`}
                  onClick={() => onScoreChange(key, next)}
                  className="min-w-0 min-h-11 sm:min-h-10 px-3 py-2 text-sm font-semibold inline-flex items-center gap-2 hover:bg-segmented/60 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring">
                  <span>{label}</span>
                  {sevText && <span className="text-xs">{sevText}</span>}
                </button>
                <button type="button"
                  aria-label={rated ? `${es ? 'Quitar valoración de' : 'Clear rating for'} ${label}`
                    : `${es ? 'Marcar ausencia de' : 'Mark as absent:'} ${label}`}
                  title={rated ? (es ? 'Quitar valoración' : 'Clear rating') : (es ? 'No tuve este síntoma' : 'I did not have this symptom')}
                  onClick={() => onScoreChange(key, rated ? null : 0)}
                  className="min-h-11 sm:min-h-10 min-w-10 px-2 border-l border-current/15 hover:bg-card inline-flex items-center justify-center focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring">
                  <span className="material-symbols-outlined text-[16px]" aria-hidden="true">{rated ? 'close' : 'exposure_zero'}</span>
                </button>
              </div>
            );
          };

          if (visibleCatalog.length <= 5) {
            return (
              <div className="flex flex-wrap gap-2.5" role="group" aria-labelledby="log-symptoms-title">
                {visibleCatalog.map(([key]) => renderChip(key))}
              </div>
            );
          }

          return (
            <div className="flex flex-col gap-4" role="group" aria-labelledby="log-symptoms-title">
              {Object.entries(SYMPTOM_GROUPS).map(([group, title]) => {
                const items = visibleCatalog.filter(([, g]) => g === group);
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
        })()
      )}
    </section>
  );
};
