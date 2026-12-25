'use client';
import React, { useEffect, useMemo, useState } from 'react';
import { Icon } from '@/components/ui/Icon';
import { card, linkBtn, primaryBtn } from '@/components/ui/classes';
import { CheckPill } from './components/logVisuals';
import { ProductIcon } from './view/ProductIcon';
import { box, boxField, DeleteButton, fmtDay, optionPill, Options, sub, Tile, title, Toggle } from './view/shared';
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

/**
 * Optional menstrual products log (Phase 7 · P3).
 * Never auto-converts product counts into milliliters.
 * Disabling the toggle hides the form/list while keeping all saved history intact.
 */
export const MenstrualProductsCard: React.FC<{ date?: string; lang: 'es' | 'en'; className?: string }> = ({ date, lang, className = '' }) => {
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

  const name = es ? 'Productos menstruales' : 'Menstrual products';
  return (
    <section className={`${card} flex min-w-0 flex-col justify-center gap-4 ${className}`} aria-labelledby="products-title">
      <div className="flex items-center gap-3.5">
        <span className="grid size-[52px] shrink-0 place-items-center rounded-full bg-rosa-soft text-vino"><ProductIcon product="pads" className="size-8" /></span>
        <div className="min-w-0 flex-1">
          <h2 id="products-title" className={title}>{name}</h2>
          <p className={sub}>
            {!enabled && entries.length > 0
              ? (es ? `Desactivado. Tu historial (${entries.length}) se conserva intacto.` : `Off. Your history (${entries.length}) is preserved.`)
              : es ? 'Anota cambios, saturación, fugas o comodidad. No se convierten en mililitros.' : 'Log changes, saturation, leaks or comfort. They are never converted to milliliters.'}
          </p>
        </div>
        <Toggle on={enabled} onChange={toggleExtension} label={name} />
      </div>
      {enabled && (
        <>
          <dl className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            <Tile tone="rosa" icon="edit_note" value={summary.totalEntries}>{es ? 'Registros' : 'Entries'}</Tile>
            <Tile tone="verde" icon="sync" value={summary.totalChanges ?? '–'}>{es ? 'Cambios' : 'Changes'}</Tile>
            <Tile tone="durazno" icon="water_drop" value={summary.leaksCount}>{es ? 'Fugas' : 'Leaks'}</Tile>
            <Tile tone="lila" icon="science" value={summary.totalMeasuredMl != null ? `${summary.totalMeasuredMl} mL` : '–'}>{es ? 'Volumen medido' : 'Measured volume'}</Tile>
          </dl>
          {!formOpen ? (
            <button type="button" onClick={() => setFormOpen(true)} className={`${primaryBtn} self-start`}><Icon name="add" size={18} />{es ? 'Registrar producto' : 'Log product'}</button>
          ) : (
            <div className={`${box} flex flex-col gap-4`}>
              <Options label={es ? 'Tipo de producto' : 'Product type'}>
                {MENSTRUAL_PRODUCT_TYPES.map((type) => <button key={type} type="button" aria-pressed={product === type} onClick={() => setProduct(type)} className={optionPill(product === type, true)}>{MENSTRUAL_PRODUCT_LABELS[type][lang]}</button>)}
              </Options>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <label className="min-w-0 text-sm font-semibold text-foreground">{es ? 'Cambios' : 'Changes'}<input type="number" min={1} max={40} value={changes} onChange={(e) => setChanges(e.target.value)} className={boxField} /></label>
                <label className="min-w-0 text-sm font-semibold text-foreground">{es ? 'Volumen en mL, opcional' : 'Volume in mL, optional'}<input type="number" min={0} step="0.5" placeholder={es ? 'Solo si lo mediste' : 'Only if measured'} value={measuredMl} onChange={(e) => setMeasuredMl(e.target.value)} className={boxField} /></label>
              </div>
              <Options label={es ? 'Saturación' : 'Saturation'}>
                {(['light', 'medium', 'full', 'overflow'] as SaturationLevel[]).map((l) => <button key={l} type="button" aria-pressed={saturation === l} onClick={() => setSaturation(saturation === l ? null : l)} className={optionPill(saturation === l, true)}>{SATURATION_LABELS[l][lang]}</button>)}
              </Options>
              <Options label={es ? 'Comodidad' : 'Comfort'}>
                {(['comfortable', 'neutral', 'uncomfortable'] as ComfortLevel[]).map((l) => <button key={l} type="button" aria-pressed={comfort === l} onClick={() => setComfort(comfort === l ? null : l)} className={optionPill(comfort === l, true)}>{COMFORT_LABELS[l][lang]}</button>)}
              </Options>
              <div className="[&>button]:!bg-card aria-[pressed=true]:[&>button]:!bg-foreground"><CheckPill on={leaks} onChange={setLeaks}>{es ? 'Hubo fuga' : 'There was a leak'}</CheckPill></div>
              <label className="text-sm font-semibold text-foreground">{es ? 'Nota breve, opcional' : 'Short note, optional'}<input type="text" maxLength={300} value={note} onChange={(e) => setNote(e.target.value)} className={boxField} /></label>
              <div className="flex flex-wrap items-center gap-x-4">
                <button type="button" onClick={handleSave} className={primaryBtn}>{es ? 'Guardar' : 'Save'}</button>
                <button type="button" onClick={() => setFormOpen(false)} className={linkBtn}>{es ? 'Cancelar' : 'Cancel'}</button>
              </div>
            </div>
          )}
          {entries.length > 0 && (
            <ul className="flex flex-col gap-2">
              {entries.slice(0, 5).map((e) => (
                <li key={e.id} className="flex items-center gap-3 rounded-[20px] bg-secondary py-2 pl-3 pr-1.5">
                  <span className="grid size-10 shrink-0 place-items-center rounded-full bg-card text-vino"><ProductIcon product={e.product} className="size-6" /></span>
                  <div className="min-w-0 flex-1 text-[13px] text-muted-foreground [overflow-wrap:anywhere]">
                    <p className="text-[15px] font-semibold text-foreground">{MENSTRUAL_PRODUCT_LABELS[e.product][lang]}{e.changes != null && `, ${e.changes} ${es ? (e.changes === 1 ? 'cambio' : 'cambios') : e.changes === 1 ? 'change' : 'changes'}`}</p>
                    <p>{[fmtDay(e.date, lang), e.saturation && SATURATION_LABELS[e.saturation][lang].toLowerCase(), e.comfort && COMFORT_LABELS[e.comfort][lang].toLowerCase(), e.leaks && (es ? 'con fuga' : 'leak'), e.measuredVolumeMl != null && `${e.measuredVolumeMl} mL`].filter(Boolean).join(', ')}</p>
                    {e.note && <p>{e.note}</p>}
                  </div>
                  <DeleteButton label={`${es ? 'Eliminar registro' : 'Delete entry'}: ${MENSTRUAL_PRODUCT_LABELS[e.product][lang]}, ${fmtDay(e.date, lang)}`} onClick={() => handleDelete(e.id)} />
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </section>
  );
};
