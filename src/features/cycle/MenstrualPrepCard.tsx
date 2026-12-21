'use client';
import React, { useEffect, useMemo, useState } from 'react';
import { Icon } from '@/components/ui/Icon';
import { useAppStore } from '@/stores/appStore';
import type { CycleEstimate } from '@/lib/cycle/cycleEngine';
import {
  buildMenstrualPrepNotice,
  PREP_PRODUCT_LABELS,
  PREP_PRODUCTS,
  readMenstrualPrepConfig,
  saveMenstrualPrepConfig,
  type MenstrualPrepConfig,
  type PrepProduct,
} from '@/lib/cycle/menstrualPrep';
import { buildReliefLibrary, readPainReliefEpisodes, RELIEF_MEASURE_LABELS } from '@/lib/cycle/painRelief';

interface MenstrualPrepCardProps {
  estimate: CycleEstimate | null;
  daysToPeriod: number | null;
  paused?: boolean;
  hormonalSuppressed?: boolean;
  predictionsDisabled?: boolean;
  previousSymptoms?: string[];
  lang: 'es' | 'en';
}

/** Discrete, configurable in-PWA menstrual preparation notice. Omits exact dates when interval is uncertain. */
export const MenstrualPrepCard: React.FC<MenstrualPrepCardProps> = ({
  estimate,
  daysToPeriod,
  paused = false,
  hormonalSuppressed = false,
  predictionsDisabled = false,
  previousSymptoms = [],
  lang,
}) => {
  const es = lang === 'es';
  const userId = useAppStore((s) => s.user?.id ?? null);
  const [config, setConfig] = useState<MenstrualPrepConfig>(() => readMenstrualPrepConfig(userId));
  const [editing, setEditing] = useState(false);
  const [reliefLabels, setReliefLabels] = useState<string[]>([]);

  useEffect(() => {
    setConfig(readMenstrualPrepConfig(userId));
    const lib = buildReliefLibrary(readPainReliefEpisodes(userId));
    setReliefLabels(
      lib.byMeasure
        .filter((m) => m.helpfulCount > 0)
        .slice(0, 3)
        .map((m) => RELIEF_MEASURE_LABELS[m.measure][lang]),
    );
  }, [userId, lang]);

  const notice = useMemo(
    () =>
      buildMenstrualPrepNotice({
        config,
        estimate,
        daysToPeriod,
        paused,
        hormonalSuppressed,
        predictionsDisabled,
        previousSymptoms,
        reliefResources: reliefLabels,
        lang,
      }),
    [config, estimate, daysToPeriod, paused, hormonalSuppressed, predictionsDisabled, previousSymptoms, reliefLabels, lang],
  );

  const updateConfig = (patch: Partial<MenstrualPrepConfig>) => {
    const next = saveMenstrualPrepConfig(userId, { ...config, ...patch });
    setConfig(next);
  };

  const toggleProduct = (product: PrepProduct) => {
    const products = config.products.includes(product)
      ? config.products.filter((p) => p !== product)
      : [...config.products, product];
    updateConfig({ products });
  };

  if (paused || hormonalSuppressed) return null;

  return (
    <section className="bg-card rounded-card p-5 sm:p-6 flex flex-col gap-4">
      <div className="flex items-start justify-between gap-3">
        <div className="flex flex-col gap-1">
          <h3 className="text-foreground text-base sm:text-lg font-semibold tracking-tight flex items-center gap-2">
            <Icon name="inventory_2" size={20} className="text-rosa" />
            {es ? 'Preparación menstrual' : 'Menstrual preparation'}
          </h3>
          <p className="text-xs text-muted-foreground">
            {es
              ? 'Aviso discreto dentro de la app. Sin notificaciones externas.'
              : 'Discrete in-app notice. No external push notifications.'}
          </p>
        </div>
        <button
          type="button"
          onClick={() => setEditing((v) => !v)}
          className="min-h-10 px-3.5 rounded-full bg-secondary hover:bg-segmented text-xs font-semibold text-foreground transition-colors cursor-pointer shrink-0"
        >
          {editing ? (es ? 'Listo' : 'Done') : (es ? 'Configurar' : 'Configure')}
        </button>
      </div>

      {editing ? (
        <div className="flex flex-col gap-4 rounded-2xl bg-secondary p-4">
          <label className="flex items-center justify-between gap-3 cursor-pointer">
            <span className="text-sm font-medium text-foreground">
              {es ? 'Mostrar aviso de preparación' : 'Show preparation notice'}
            </span>
            <input
              type="checkbox"
              checked={config.enabled}
              onChange={(e) => updateConfig({ enabled: e.target.checked })}
              className="w-5 h-5 accent-rosa cursor-pointer"
            />
          </label>

          <div className="flex flex-col gap-2">
            <span className="text-xs font-semibold text-muted-foreground">
              {es ? 'Avisar con antelación (cuando el intervalo sea fiable)' : 'Notice lead time (when interval is reliable)'}
            </span>
            <div className="flex flex-wrap gap-2">
              {[2, 4, 7].map((days) => (
                <button
                  key={days}
                  type="button"
                  onClick={() => updateConfig({ daysBefore: days })}
                  className={`min-h-10 px-4 rounded-full text-xs sm:text-sm border transition-colors cursor-pointer ${
                    config.daysBefore === days
                      ? 'bg-rosa-soft border-rosa text-vino font-semibold'
                      : 'bg-card border-transparent text-foreground font-medium'
                  }`}
                >
                  {es ? `${days} días` : `${days} days`}
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-col gap-2">
            <span className="text-xs font-semibold text-muted-foreground">
              {es ? 'Productos que sueles usar' : 'Products you usually use'}
            </span>
            <div className="flex flex-wrap gap-2">
              {PREP_PRODUCTS.map((product) => (
                <button
                  key={product}
                  type="button"
                  onClick={() => toggleProduct(product)}
                  className={`min-h-10 px-3.5 rounded-full text-xs sm:text-sm border transition-colors cursor-pointer ${
                    config.products.includes(product)
                      ? 'bg-rosa-soft border-rosa text-vino font-semibold'
                      : 'bg-card border-transparent text-foreground font-medium'
                  }`}
                >
                  {PREP_PRODUCT_LABELS[product][lang]}
                </button>
              ))}
            </div>
          </div>

          <label className="flex flex-col gap-1.5">
            <span className="text-xs font-semibold text-muted-foreground">
              {es ? 'Compromisos próximos (opcional)' : 'Upcoming commitments (optional)'}
            </span>
            <input
              type="text"
              value={config.upcomingCommitments}
              onChange={(e) => updateConfig({ upcomingCommitments: e.target.value })}
              placeholder={es ? 'Ej.: viaje, examen, evento...' : 'E.g., trip, exam, event...'}
              className="min-h-10 rounded-2xl bg-card border border-border px-3.5 text-sm text-foreground outline-none focus:border-rosa"
            />
          </label>
        </div>
      ) : !config.enabled ? (
        <p className="text-sm text-muted-foreground">
          {es ? 'El aviso de preparación está desactivado.' : 'Preparation notice is turned off.'}
        </p>
      ) : !notice.show ? (
        <p className="text-sm text-muted-foreground">
          {predictionsDisabled
            ? (es ? 'Predicciones ocultas: puedes mantener tu lista lista en Configurar.' : 'Predictions hidden: you can keep your checklist ready under Configure.')
            : (es ? `Sin aviso activo por ahora. Se mostrará ${config.daysBefore} días antes cuando corresponda.` : `No active notice right now. It will show ${config.daysBefore} days ahead when relevant.`)}
        </p>
      ) : (
        <div className="flex flex-col gap-3 rounded-2xl bg-secondary p-4">
          <p className="text-sm text-foreground leading-relaxed">{notice.timingNote}</p>

          {notice.products.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-xs font-semibold text-muted-foreground mr-1">
                {es ? 'A mano:' : 'On hand:'}
              </span>
              {notice.products.map((p) => (
                <span key={p} className="px-3 py-1 rounded-full bg-card border border-border text-xs font-medium text-foreground">
                  {PREP_PRODUCT_LABELS[p][lang]}
                </span>
              ))}
            </div>
          )}

          {notice.reliefResources.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-xs font-semibold text-muted-foreground mr-1">
                {es ? 'Alivio que te sirvió:' : 'Relief that helped:'}
              </span>
              {notice.reliefResources.map((r) => (
                <span key={r} className="px-3 py-1 rounded-full bg-verde-soft text-verde-ink text-xs font-medium">
                  {r}
                </span>
              ))}
            </div>
          )}

          {notice.previousSymptoms.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-xs font-semibold text-muted-foreground mr-1">
                {es ? 'Antes ha ocurrido:' : 'Previously noted:'}
              </span>
              {notice.previousSymptoms.map((s) => (
                <span key={s} className="px-3 py-1 rounded-full bg-rosa-soft text-vino text-xs font-medium">
                  {s}
                </span>
              ))}
            </div>
          )}

          {notice.upcomingCommitments && (
            <p className="text-xs text-muted-foreground">
              <strong className="text-foreground">{es ? 'Compromisos:' : 'Commitments:'}</strong> {notice.upcomingCommitments}
            </p>
          )}
        </div>
      )}
    </section>
  );
};
