'use client';
import React, { useEffect, useMemo, useState } from 'react';
import { Icon } from '@/components/ui/Icon';
import { card, linkBtn } from '@/components/ui/classes';
import { ProductIcon } from './view/ProductIcon';
import { box, boxField, optionPill, Options, sub, title, Toggle } from './view/shared';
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
  className?: string;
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
  className = '',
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

  const status = !config.enabled
    ? (es ? 'El aviso de preparación está desactivado.' : 'The preparation notice is turned off.')
    : notice.show ? notice.timingNote
      : predictionsDisabled
        ? (es ? 'Tus estimaciones están ocultas. Puedes tener lista tu lista igualmente.' : 'Your estimates are hidden. You can still keep your list ready.')
        : es ? `Sin aviso por ahora. Se mostrará ${config.daysBefore} días antes cuando corresponda.` : `No notice right now. It will show ${config.daysBefore} days ahead when relevant.`;
  const extras = notice.show ? [
    { name: es ? 'Alivio que te sirvió' : 'Relief that helped', items: notice.reliefResources, cls: 'bg-verde-soft text-verde-ink' },
    { name: es ? 'Antes ha ocurrido' : 'Previously noted', items: notice.previousSymptoms, cls: 'bg-rosa-soft text-vino' },
  ].filter((x) => x.items.length > 0) : [];

  return (
    <section className={`${card} flex min-w-0 flex-col ${className}`} aria-labelledby="prep-title">
      <div className="flex items-baseline justify-between gap-3">
        <h2 id="prep-title" className={title}>{es ? 'Prepárate para tu regla' : 'Get ready for your period'}</h2>
        <span className="shrink-0 text-sm text-muted-foreground tabular-nums">{es ? `${config.products.length} a mano` : `${config.products.length} on hand`}</span>
      </div>
      <p className={`${sub} mt-1`}>{status}</p>
      <div role="group" aria-label={es ? 'Productos que sueles usar' : 'Products you usually use'} className="mt-3 grid flex-1 auto-rows-fr grid-cols-2 gap-2 sm:max-lg:grid-cols-3">
        {PREP_PRODUCTS.map((p) => {
          const on = config.products.includes(p);
          return (
            <button key={p} type="button" aria-pressed={on} onClick={() => toggleProduct(p)}
              className={`relative flex min-h-[100px] min-w-0 cursor-pointer flex-col justify-between gap-2 rounded-[20px] p-3.5 text-left text-sm font-semibold leading-tight text-foreground transition-colors focus-visible:outline-2 focus-visible:outline-primary ${on ? 'bg-verde-soft' : 'bg-secondary hover:bg-segmented'}`}>
              <ProductIcon product={p} className={`size-10 ${on ? 'text-verde-ink' : 'text-vino'}`} />
              <span aria-hidden="true" className={`absolute right-3 top-3 grid size-6 place-items-center rounded-full border-2 ${on ? 'border-verde-ink bg-verde-ink text-card' : 'border-text-tertiary'}`}>{on && <Icon name="check" size={14} weight="bold" />}</span>
              {PREP_PRODUCT_LABELS[p][lang]}
            </button>
          );
        })}
      </div>
      {extras.map((x) => (
        <div key={x.name} className="mt-3 flex flex-wrap items-center gap-1.5 text-sm">
          <span className="mr-1 text-muted-foreground">{x.name}</span>
          {x.items.map((i) => <span key={i} className={`rounded-full px-3 py-1.5 font-medium ${x.cls}`}>{i}</span>)}
        </div>
      ))}
      {config.upcomingCommitments.trim() && !editing && <p className="mt-3 flex items-start gap-2 text-sm text-foreground [overflow-wrap:anywhere]"><Icon name="event" size={18} className="mt-px text-muted-foreground" />{config.upcomingCommitments}</p>}
      <button type="button" aria-expanded={editing} onClick={() => setEditing((v) => !v)} className={`${linkBtn} mt-1 self-start`}>
        {editing ? (es ? 'Listo' : 'Done') : es ? 'Ajustar aviso y compromisos' : 'Adjust notice and commitments'}<Icon name={editing ? 'expand_less' : 'expand_more'} size={16} />
      </button>
      {editing && (
        <div className={`${box} flex flex-col gap-4`}>
          <Toggle on={config.enabled} onChange={(enabled) => updateConfig({ enabled })}>{es ? 'Avisarme dentro de la app' : 'Notify me inside the app'}</Toggle>
          <Options label={es ? 'Con cuánta antelación' : 'How far ahead'} hint={es ? 'cuando el intervalo sea fiable' : 'when the interval is reliable'}>
            {[2, 4, 7].map((d) => <button key={d} type="button" aria-pressed={config.daysBefore === d} onClick={() => updateConfig({ daysBefore: d })} className={optionPill(config.daysBefore === d, true)}>{d} {es ? 'días' : 'days'}</button>)}
          </Options>
          <label className="text-sm font-semibold text-foreground">{es ? 'Compromisos próximos, opcional' : 'Upcoming commitments, optional'}
            <input type="text" maxLength={240} value={config.upcomingCommitments} onChange={(e) => updateConfig({ upcomingCommitments: e.target.value })} placeholder={es ? 'Un viaje, un examen, un evento' : 'A trip, an exam, an event'} className={boxField} />
          </label>
          <p className="text-[13px] text-muted-foreground">{es ? 'Es un aviso discreto. No enviamos notificaciones fuera de la app.' : 'It is a discreet notice. No notifications are sent outside the app.'}</p>
        </div>
      )}
    </section>
  );
};
