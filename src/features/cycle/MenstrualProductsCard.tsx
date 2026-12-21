'use client';
import React, { useEffect, useMemo, useState } from 'react';
import { Icon } from '@/components/ui/Icon';
import { useAppStore } from '@/stores/appStore';
import { toISODate } from '@/lib/cycle/cycleEngine';
import {
  COMFORT_LABELS,
  deleteMenstrualProductEntry,
  MENSTRUAL_PRODUCT_LABELS,
  MENSTRUAL_PRODUCT_TYPES,
  readMenstrualProductEntries,
  SATURATION_LABELS,
  saveMenstrualProductEntry,
  summarizeMenstrualProducts,
  type ComfortLevel,
  type MenstrualProductEntry,
  type MenstrualProductType,
  type SaturationLevel,
} from '@/lib/cycle/menstrualProducts';
import { readPhase7Extensions, savePhase7Extensions } from '@/lib/phase7/extensions';

const newId = () => `mp_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;

const chipClass = (active: boolean) =>
  `min-h-10 px-3.5 rounded-full text-sm border-[1.5px] transition-colors cursor-pointer ${
    active
      ? 'bg-rosa-soft border-rosa text-vino font-semibold'
      : 'bg-muted border-transparent text-foreground font-medium hover:bg-segmented'
  }`;

/**
 * Optional menstrual products log (Phase 7 · P3).
 * Never auto-converts product counts into milliliters.
 * Disabling the toggle hides the form/list while keeping all saved history intact.
 */
export const MenstrualProductsCard: React.FC<{ date?: string; lang: 'es' | 'en' }> = ({ date, lang }) => {
  const es = lang === 'es';
  const userId = useAppStore((s) => s.user?.id ?? null);
  const entryDate = date ?? toISODate(new Date());

  const [enabled, setEnabled] = useState(false);
  const [entries, setEntries] = useState<MenstrualProductEntry[]>([]);
  const [formOpen, setFormOpen] = useState(false);

  const [product, setProduct] = useState<MenstrualProductType>('pad');
  const [changes, setChanges] = useState('1');
  const [saturation, setSaturation] = useState<SaturationLevel | null>(null);
  const [leaks, setLeaks] = useState(false);
  const [comfort, setComfort] = useState<ComfortLevel | null>(null);
  const [measuredMl, setMeasuredMl] = useState('');
  const [note, setNote] = useState('');

  useEffect(() => {
    setEnabled(readPhase7Extensions(userId).menstrualProducts);
    setEntries(readMenstrualProductEntries(userId));
  }, [userId]);

  const summary = useMemo(() => summarizeMenstrualProducts(entries), [entries]);

  const toggleExtension = () => {
    const next = savePhase7Extensions(userId, { menstrualProducts: !enabled });
    setEnabled(next.menstrualProducts);
    if (!next.menstrualProducts) setFormOpen(false);
  };

  const handleSave = () => {
    const parsedChanges = Number(changes);
    const parsedMl = measuredMl.trim() === '' ? null : Number(measuredMl);
    const next = saveMenstrualProductEntry(userId, {
      id: newId(),
      date: entryDate,
      product,
      changes: Number.isFinite(parsedChanges) && parsedChanges >= 1 ? Math.round(parsedChanges) : null,
      saturation,
      leaks,
      comfort,
      measuredVolumeMl:
        parsedMl != null && Number.isFinite(parsedMl) && parsedMl > 0 ? Math.round(parsedMl * 10) / 10 : null,
      note: note.trim() || undefined,
      createdAt: new Date().toISOString(),
    });
    setEntries(next);
    setChanges('1');
    setSaturation(null);
    setLeaks(false);
    setComfort(null);
    setMeasuredMl('');
    setNote('');
    setFormOpen(false);
  };

  const handleDelete = (id: string) => {
    setEntries(deleteMenstrualProductEntry(userId, id));
  };

  return (
    <section className="bg-card rounded-card p-5 sm:p-6 flex flex-col gap-4">
      <div className="flex items-start justify-between gap-3">
        <div className="flex flex-col gap-1">
          <div className="flex items-center gap-2">
            <Icon name="water_drop" size={20} className="text-rosa" />
            <h3 className="text-base sm:text-[17px] font-semibold text-foreground tracking-tight">
              {es ? 'Productos menstruales' : 'Menstrual products'}
            </h3>
          </div>
          <p className="text-xs sm:text-sm text-muted-foreground">
            {es
              ? 'Opcional. Los productos no se convierten automáticamente en mililitros.'
              : 'Optional. Product counts are never automatically converted to milliliters.'}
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
              ? `Módulo desactivado. Tu historial (${entries.length}) se conserva intacto y el registro básico sigue igual.`
              : `Module off. Your history (${entries.length}) is preserved and basic logging is unchanged.`
            : es
              ? 'Actívalo si deseas anotar cambios, saturación, fugas, comodidad o volumen medido.'
              : 'Enable it if you want to log changes, saturation, leaks, comfort or measured volume.'}
        </p>
      ) : (
        <>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            <div className="rounded-2xl bg-muted p-3">
              <p className="text-xs text-muted-foreground">{es ? 'Registros' : 'Entries'}</p>
              <p className="text-lg font-semibold text-foreground tabular-nums">{summary.totalEntries}</p>
            </div>
            <div className="rounded-2xl bg-muted p-3">
              <p className="text-xs text-muted-foreground">{es ? 'Cambios' : 'Changes'}</p>
              <p className="text-lg font-semibold text-foreground tabular-nums">
                {summary.totalChanges ?? '—'}
              </p>
            </div>
            <div className="rounded-2xl bg-muted p-3">
              <p className="text-xs text-muted-foreground">{es ? 'Fugas' : 'Leaks'}</p>
              <p className="text-lg font-semibold text-foreground tabular-nums">{summary.leaksCount}</p>
            </div>
            <div className="rounded-2xl bg-muted p-3">
              <p className="text-xs text-muted-foreground">{es ? 'Volumen medido' : 'Measured volume'}</p>
              <p className="text-lg font-semibold text-foreground tabular-nums">
                {summary.totalMeasuredMl != null ? `${summary.totalMeasuredMl} mL` : '—'}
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
              {es ? 'Registrar producto' : 'Log product'}
            </button>
          ) : (
            <div className="rounded-2xl bg-muted p-4 flex flex-col gap-3">
              <div>
                <p className="text-xs font-semibold text-foreground mb-2">
                  {es ? 'Tipo de producto' : 'Product type'}
                </p>
                <div className="flex flex-wrap gap-2">
                  {MENSTRUAL_PRODUCT_TYPES.map((type) => (
                    <button
                      key={type}
                      type="button"
                      aria-pressed={product === type}
                      onClick={() => setProduct(type)}
                      className={chipClass(product === type)}
                    >
                      {MENSTRUAL_PRODUCT_LABELS[type][lang]}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="flex flex-col gap-1 text-xs font-semibold text-foreground">
                  {es ? 'Cambios' : 'Changes'}
                  <input
                    type="number"
                    min={1}
                    max={40}
                    value={changes}
                    onChange={(e) => setChanges(e.target.value)}
                    className="min-h-10 px-3 rounded-xl bg-card border border-border text-sm text-foreground"
                  />
                </label>
                <label className="flex flex-col gap-1 text-xs font-semibold text-foreground">
                  {es ? 'Volumen medido (mL, opcional)' : 'Measured volume (mL, optional)'}
                  <input
                    type="number"
                    min={0}
                    step="0.5"
                    placeholder={es ? 'Solo si lo mediste' : 'Only if measured'}
                    value={measuredMl}
                    onChange={(e) => setMeasuredMl(e.target.value)}
                    className="min-h-10 px-3 rounded-xl bg-card border border-border text-sm text-foreground"
                  />
                </label>
              </div>

              <div>
                <p className="text-xs font-semibold text-foreground mb-2">
                  {es ? 'Saturación' : 'Saturation'}
                </p>
                <div className="flex flex-wrap gap-2">
                  {(['light', 'medium', 'full', 'overflow'] as SaturationLevel[]).map((level) => (
                    <button
                      key={level}
                      type="button"
                      aria-pressed={saturation === level}
                      onClick={() => setSaturation(saturation === level ? null : level)}
                      className={chipClass(saturation === level)}
                    >
                      {SATURATION_LABELS[level][lang]}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <p className="text-xs font-semibold text-foreground mb-2">
                  {es ? 'Comodidad' : 'Comfort'}
                </p>
                <div className="flex flex-wrap gap-2">
                  {(['comfortable', 'neutral', 'uncomfortable'] as ComfortLevel[]).map((level) => (
                    <button
                      key={level}
                      type="button"
                      aria-pressed={comfort === level}
                      onClick={() => setComfort(comfort === level ? null : level)}
                      className={chipClass(comfort === level)}
                    >
                      {COMFORT_LABELS[level][lang]}
                    </button>
                  ))}
                </div>
              </div>

              <label className="flex items-center gap-2.5 min-h-10 text-sm text-foreground cursor-pointer">
                <input
                  type="checkbox"
                  checked={leaks}
                  onChange={(e) => setLeaks(e.target.checked)}
                  className="size-4 accent-primary"
                />
                {es ? 'Hubo fuga' : 'There was a leak'}
              </label>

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
                    <p className="font-semibold text-foreground">
                      {MENSTRUAL_PRODUCT_LABELS[item.product][lang]}
                      {item.changes != null ? ` · ${item.changes} ${es ? (item.changes === 1 ? 'cambio' : 'cambios') : (item.changes === 1 ? 'change' : 'changes')}` : ''}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {item.date}
                      {item.saturation ? ` · ${SATURATION_LABELS[item.saturation][lang]}` : ''}
                      {item.comfort ? ` · ${COMFORT_LABELS[item.comfort][lang]}` : ''}
                      {item.leaks ? (es ? ' · Fuga' : ' · Leak') : ''}
                      {item.measuredVolumeMl != null ? ` · ${item.measuredVolumeMl} mL` : ''}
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
