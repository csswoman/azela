'use client';
import React, { useEffect, useMemo, useState } from 'react';
import { Icon } from '@/components/ui/Icon';
import { useAppStore } from '@/stores/appStore';
import { useDisplayPrefs } from '@/hooks/useDisplayPrefs';
import { toISODate } from '@/lib/cycle/cycleEngine';
import {
  deletePerimenopauseEntry,
  readPerimenopauseEntries,
  savePerimenopauseEntry,
  summarizePerimenopause,
  type PerimenopauseEntry,
} from '@/lib/cycle/perimenopause';
import { readPhase7Extensions, savePhase7Extensions } from '@/lib/phase7/extensions';

const newId = () => `pm_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;

/**
 * Optional perimenopause observation view (Phase 7 · P3).
 * Shows cycle variability, hot flashes, sleep and emotional wellbeing.
 * Includes explicit option to hide predictions and keeps content marked for professional review.
 */
export const PerimenopauseCard: React.FC<{
  cycleLengthsDays: number[];
  date?: string;
  lang: 'es' | 'en';
}> = ({ cycleLengthsDays, date, lang }) => {
  const es = lang === 'es';
  const userId = useAppStore((s) => s.user?.id ?? null);
  const { hidePredictions, update: updateDisplayPrefs } = useDisplayPrefs();
  const entryDate = date ?? toISODate(new Date());

  const [enabled, setEnabled] = useState(false);
  const [entries, setEntries] = useState<PerimenopauseEntry[]>([]);
  const [formOpen, setFormOpen] = useState(false);

  const [hotFlashes, setHotFlashes] = useState('');
  const [nightSweats, setNightSweats] = useState<boolean | null>(null);
  const [sleepQuality, setSleepQuality] = useState<number | null>(null);
  const [emotionalWellbeing, setEmotionalWellbeing] = useState<number | null>(null);
  const [note, setNote] = useState('');

  useEffect(() => {
    setEnabled(readPhase7Extensions(userId).perimenopause);
    setEntries(readPerimenopauseEntries(userId));
  }, [userId]);

  const summary = useMemo(
    () => summarizePerimenopause({ entries, cycleLengthsDays }),
    [entries, cycleLengthsDays],
  );

  const toggleExtension = () => {
    const next = savePhase7Extensions(userId, { perimenopause: !enabled });
    setEnabled(next.perimenopause);
    if (!next.perimenopause) setFormOpen(false);
  };

  const handleSave = () => {
    const parsedFlashes = hotFlashes.trim() === '' ? null : Number(hotFlashes);
    const next = savePerimenopauseEntry(userId, {
      id: newId(),
      date: entryDate,
      hotFlashes:
        parsedFlashes != null && Number.isFinite(parsedFlashes) && parsedFlashes >= 0
          ? Math.round(parsedFlashes)
          : null,
      nightSweats,
      sleepQuality,
      emotionalWellbeing,
      note: note.trim() || undefined,
      createdAt: new Date().toISOString(),
    });
    setEntries(next);
    setHotFlashes('');
    setNightSweats(null);
    setSleepQuality(null);
    setEmotionalWellbeing(null);
    setNote('');
    setFormOpen(false);
  };

  const handleDelete = (id: string) => {
    setEntries(deletePerimenopauseEntry(userId, id));
  };

  const scaleBtn = (active: boolean) =>
    `min-h-10 min-w-10 px-3 rounded-full text-sm border-[1.5px] transition-colors cursor-pointer ${
      active
        ? 'bg-rosa-soft border-rosa text-vino font-semibold'
        : 'bg-card border-border text-foreground font-medium'
    }`;

  return (
    <section className="bg-card rounded-card p-5 sm:p-6 flex flex-col gap-4">
      <div className="flex items-start justify-between gap-3">
        <div className="flex flex-col gap-1">
          <div className="flex items-center gap-2">
            <Icon name="thermostat" size={20} className="text-durazno-ink dark:text-durazno" />
            <h3 className="text-base sm:text-[17px] font-semibold text-foreground tracking-tight">
              {es ? 'Perimenopausia (vista opcional)' : 'Perimenopause (optional view)'}
            </h3>
          </div>
          <p className="text-xs sm:text-sm text-muted-foreground">
            {es
              ? 'Vista de observación: variabilidad, sofocos, sueño y bienestar emocional.'
              : 'Observation view: variability, hot flashes, sleep and emotional wellbeing.'}
          </p>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={enabled}
          onClick={toggleExtension}
          className={`shrink-0 min-h-10 px-4 rounded-full text-sm font-semibold transition-colors cursor-pointer ${
            enabled
              ? 'bg-rosa-soft border-[1.5px] border-rosa text-vino'
              : 'bg-muted text-foreground hover:bg-segmented'
          }`}
        >
          {enabled ? (es ? 'Activo' : 'On') : (es ? 'Activar' : 'Enable')}
        </button>
      </div>

      {!enabled ? (
        <p className="text-xs text-muted-foreground">
          {entries.length > 0
            ? es
              ? `Vista desactivada. Tu historial (${entries.length}) se conserva intacto y el registro básico sigue igual.`
              : `View off. Your history (${entries.length}) is preserved and basic logging is unchanged.`
            : es
              ? 'En fase de diseño con usuarias. Actívala si deseas registrar sofocos, sueño y bienestar.'
              : 'In beta design with users. Enable it if you want to log hot flashes, sleep and wellbeing.'}
        </p>
      ) : (
        <>
          <div className="rounded-2xl bg-durazno-soft p-3 text-xs text-durazno-ink dark:text-durazno">
            {es
              ? 'Contenido pendiente de revisión profesional antes de su publicación clínica. No diagnostica ni clasifica etapas.'
              : 'Content pending professional review before clinical publication. It does not diagnose or classify stages.'}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-muted px-3.5 py-2.5">
            <span className="text-xs sm:text-sm text-foreground">
              {es ? 'Ocultar predicciones de ciclo' : 'Hide cycle predictions'}
            </span>
            <button
              type="button"
              role="switch"
              aria-checked={hidePredictions}
              onClick={() => void updateDisplayPrefs({ hidePredictions: !hidePredictions })}
              className={`min-h-10 px-4 rounded-full text-xs sm:text-sm font-semibold cursor-pointer transition-colors ${
                hidePredictions
                  ? 'bg-rosa-soft border-[1.5px] border-rosa text-vino'
                  : 'bg-card border border-border text-foreground'
              }`}
            >
              {hidePredictions ? (es ? 'Ocultas' : 'Hidden') : (es ? 'Visibles' : 'Visible')}
            </button>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            <div className="rounded-2xl bg-muted p-3">
              <p className="text-xs text-muted-foreground">{es ? 'Variabilidad' : 'Variability'}</p>
              <p className="text-base font-semibold text-foreground tabular-nums">
                {summary.variability.spreadDays != null
                  ? `${summary.variability.minDays}–${summary.variability.maxDays} d`
                  : '—'}
              </p>
            </div>
            <div className="rounded-2xl bg-muted p-3">
              <p className="text-xs text-muted-foreground">{es ? 'Sofocos' : 'Hot flashes'}</p>
              <p className="text-base font-semibold text-foreground tabular-nums">
                {summary.hotFlashes.daysEvaluated > 0
                  ? `${summary.hotFlashes.daysWithEpisodes}/${summary.hotFlashes.daysEvaluated} ${es ? 'días' : 'days'}`
                  : '—'}
              </p>
            </div>
            <div className="rounded-2xl bg-muted p-3">
              <p className="text-xs text-muted-foreground">{es ? 'Sueño' : 'Sleep'}</p>
              <p className="text-base font-semibold text-foreground tabular-nums">
                {summary.sleepQuality.avg != null
                  ? `${summary.sleepQuality.avg}/5 (n=${summary.sleepQuality.n})`
                  : '—'}
              </p>
            </div>
            <div className="rounded-2xl bg-muted p-3">
              <p className="text-xs text-muted-foreground">{es ? 'Bienestar' : 'Wellbeing'}</p>
              <p className="text-base font-semibold text-foreground tabular-nums">
                {summary.emotionalWellbeing.avg != null
                  ? `${summary.emotionalWellbeing.avg}/5 (n=${summary.emotionalWellbeing.n})`
                  : '—'}
              </p>
            </div>
          </div>

          {!formOpen ? (
            <button
              type="button"
              onClick={() => setFormOpen(true)}
              className="self-start min-h-10 px-4 rounded-full bg-primary hover:bg-primary-hover text-primary-foreground text-sm font-semibold transition-colors cursor-pointer flex items-center gap-1.5"
            >
              <Icon name="add" size={18} />
              {es ? 'Añadir registro' : 'Add entry'}
            </button>
          ) : (
            <div className="rounded-2xl bg-muted p-4 flex flex-col gap-3">
              <label className="flex flex-col gap-1 text-xs font-semibold text-foreground">
                {es ? 'Sofocos hoy (0 = ninguno, vacío = omitir)' : 'Hot flashes today (0 = none, blank = skip)'}
                <input
                  type="number"
                  min={0}
                  max={50}
                  value={hotFlashes}
                  onChange={(e) => setHotFlashes(e.target.value)}
                  className="min-h-10 px-3 rounded-xl bg-card border border-border text-sm text-foreground"
                />
              </label>

              <div>
                <p className="text-xs font-semibold text-foreground mb-1.5">
                  {es ? 'Sudores nocturnos' : 'Night sweats'}
                </p>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    aria-pressed={nightSweats === true}
                    onClick={() => setNightSweats(nightSweats === true ? null : true)}
                    className={scaleBtn(nightSweats === true)}
                  >
                    {es ? 'Sí' : 'Yes'}
                  </button>
                  <button
                    type="button"
                    aria-pressed={nightSweats === false}
                    onClick={() => setNightSweats(nightSweats === false ? null : false)}
                    className={scaleBtn(nightSweats === false)}
                  >
                    {es ? 'No' : 'No'}
                  </button>
                </div>
              </div>

              <div>
                <p className="text-xs font-semibold text-foreground mb-1.5">
                  {es ? 'Calidad del sueño (1–5)' : 'Sleep quality (1–5)'}
                </p>
                <div className="flex flex-wrap gap-2">
                  {[1, 2, 3, 4, 5].map((n) => (
                    <button
                      key={n}
                      type="button"
                      aria-pressed={sleepQuality === n}
                      onClick={() => setSleepQuality(sleepQuality === n ? null : n)}
                      className={scaleBtn(sleepQuality === n)}
                    >
                      {n}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <p className="text-xs font-semibold text-foreground mb-1.5">
                  {es ? 'Bienestar emocional (1–5)' : 'Emotional wellbeing (1–5)'}
                </p>
                <div className="flex flex-wrap gap-2">
                  {[1, 2, 3, 4, 5].map((n) => (
                    <button
                      key={n}
                      type="button"
                      aria-pressed={emotionalWellbeing === n}
                      onClick={() => setEmotionalWellbeing(emotionalWellbeing === n ? null : n)}
                      className={scaleBtn(emotionalWellbeing === n)}
                    >
                      {n}
                    </button>
                  ))}
                </div>
              </div>

              <label className="flex flex-col gap-1 text-xs font-semibold text-foreground">
                {es ? 'Nota breve (opcional)' : 'Short note (optional)'}
                <input
                  type="text"
                  maxLength={300}
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  className="min-h-10 px-3 rounded-xl bg-card border border-border text-sm text-foreground"
                />
              </label>

              <div className="flex flex-wrap gap-2 pt-1">
                <button
                  type="button"
                  onClick={handleSave}
                  className="min-h-10 px-5 rounded-full bg-primary hover:bg-primary-hover text-primary-foreground text-sm font-semibold transition-colors cursor-pointer"
                >
                  {es ? 'Guardar' : 'Save'}
                </button>
                <button
                  type="button"
                  onClick={() => setFormOpen(false)}
                  className="min-h-10 px-4 rounded-full bg-card border border-border text-sm font-medium text-foreground cursor-pointer"
                >
                  {es ? 'Cancelar' : 'Cancel'}
                </button>
              </div>
            </div>
          )}

          {entries.length > 0 && (
            <ul className="flex flex-col gap-2">
              {entries.slice(0, 5).map((item) => (
                <li
                  key={item.id}
                  className="rounded-2xl bg-muted px-3.5 py-2.5 flex items-center justify-between gap-3 text-sm"
                >
                  <div className="min-w-0">
                    <p className="font-semibold text-foreground">{item.date}</p>
                    <p className="text-xs text-muted-foreground">
                      {item.hotFlashes != null ? `${es ? 'Sofocos' : 'Hot flashes'}: ${item.hotFlashes}` : (es ? 'Sofocos: omitido' : 'Hot flashes: skipped')}
                      {item.nightSweats != null ? ` · ${es ? 'Sudores' : 'Sweats'}: ${item.nightSweats ? (es ? 'Sí' : 'Yes') : 'No'}` : ''}
                      {item.sleepQuality != null ? ` · ${es ? 'Sueño' : 'Sleep'}: ${item.sleepQuality}/5` : ''}
                      {item.emotionalWellbeing != null ? ` · ${es ? 'Bienestar' : 'Wellbeing'}: ${item.emotionalWellbeing}/5` : ''}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleDelete(item.id)}
                    aria-label={es ? 'Eliminar registro' : 'Delete entry'}
                    className="size-10 shrink-0 rounded-full text-muted-foreground hover:text-destructive hover:bg-card flex items-center justify-center cursor-pointer"
                  >
                    <Icon name="delete" size={18} />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </section>
  );
};
