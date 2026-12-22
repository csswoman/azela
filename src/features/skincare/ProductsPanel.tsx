'use client';

import React, { useEffect, useId, useState } from 'react';
import { createPortal } from 'react-dom';
import { Icon } from '@/components/ui/Icon';
import { InfoTooltip } from '@/components/ui/InfoTooltip';
import { toISODate } from '@/lib/cycle/cycleEngine';
import { weekStartOf } from '@/lib/planner/week';
import { addManualShoppingItem } from '@/services/shoppingService';
import {
  buildRestockShoppingInput,
  CATEGORY_KEYS,
  dayOfUse,
  FREQUENCY_KEYS,
  PRODUCT_CATEGORIES,
  PRODUCT_FREQUENCIES,
  PRODUCT_ICONS,
  productExpiryState,
  productStatus,
  REMAINING_KEYS,
  REMAINING_LEVELS,
  SKIN_ZONES,
  ZONE_KEYS,
  type ProductCategory,
  type ProductFrequency,
  type RemainingAmount,
  type RoutineTime,
  type SkinProduct,
  type SkinZone,
} from '@/lib/skincare/skincare';
import type { useSkincare, ProductInput } from './useSkincare';

type Lang = 'es' | 'en';
const control = 'min-h-12 w-full min-w-0 rounded-xl border border-border bg-background px-3 py-2 text-base text-foreground focus-visible:outline-2 focus-visible:outline-primary';

const shortDate = (iso: string, es: boolean) =>
  new Date(`${iso}T12:00:00`).toLocaleDateString(es ? 'es-ES' : 'en-US', { day: 'numeric', month: 'short' }).replace('.', '');

function timesLabel(times: RoutineTime[], es: boolean) {
  const m = times.includes('morning'), e = times.includes('evening');
  if (m && e) return es ? 'Mañana y noche' : 'Morning & evening';
  if (m) return es ? 'Mañana' : 'Morning';
  if (e) return es ? 'Noche' : 'Evening';
  return es ? 'Fuera de rutina' : 'Not in a routine';
}

/* ----------------------------------------------------------------- Dialog */

const EMPTY: ProductInput = {
  title: '',
  details: '',
  category: 'treatment',
  concentration: '',
  routine_times: [],
  zones: [],
  entry_date: null,
  end_date: null,
  brand: '',
  opened_at: null,
  expires_at: null,
  frequency: '',
  remaining_amount: '',
  rating: null,
  custom_icon: '',
};

function ProductDialog({ lang, product, onClose, onSave, onDelete }: {
  lang: Lang; product: SkinProduct | null; onClose: () => void;
  onSave: (input: ProductInput) => Promise<boolean>; onDelete: () => Promise<boolean>;
}) {
  const es = lang === 'es';
  const id = useId();
  const [form, setForm] = useState<ProductInput>(() => product
    ? {
      title: product.title,
      details: product.details,
      category: product.category,
      concentration: product.concentration,
      routine_times: product.routine_times,
      zones: product.zones,
      entry_date: product.entry_date,
      end_date: product.end_date,
      brand: product.brand ?? '',
      opened_at: product.opened_at ?? null,
      expires_at: product.expires_at ?? null,
      frequency: product.frequency ?? '',
      remaining_amount: product.remaining_amount ?? '',
      rating: product.rating ?? null,
      custom_icon: product.custom_icon ?? '',
    }
    : { ...EMPTY, entry_date: toISODate(new Date()) });
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const set = <K extends keyof ProductInput>(key: K, value: ProductInput[K]) => setForm((f) => ({ ...f, [key]: value }));
  const toggle = <T extends string>(list: T[], value: T) => (list.includes(value) ? list.filter((v) => v !== value) : [...list, value]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.title.trim()) return;
    setBusy(true); setFailed(false);
    const ok = await onSave({
      ...form,
      title: form.title.trim(),
      brand: (form.brand ?? '').trim(),
      concentration: form.concentration.trim(),
      details: form.details.trim(),
      frequency: (form.frequency ?? '').trim(),
      custom_icon: (form.custom_icon ?? '').trim(),
      end_date: form.entry_date ? form.end_date : null,
    });
    setBusy(false);
    if (ok) onClose(); else setFailed(true);
  };
  const remove = async () => {
    setBusy(true); setFailed(false);
    const ok = await onDelete();
    setBusy(false);
    if (ok) onClose(); else setFailed(true);
  };

  const chip = (on: boolean) => `inline-flex items-center gap-1.5 min-h-11 rounded-full border px-4 text-sm transition-colors ${on ? 'border-rosa bg-rosa-soft text-vino font-semibold' : 'border-border bg-card text-foreground hover:bg-muted'}`;

  const dialog = (
    <div className="fixed inset-0 z-[100] flex items-end sm:items-center justify-center bg-black/50 backdrop-blur-sm" onClick={onClose}>
      <div role="dialog" aria-modal="true" aria-labelledby={`${id}-title`} onClick={(e) => e.stopPropagation()}
        className="w-full max-w-lg max-h-[92dvh] flex flex-col overflow-hidden rounded-t-[28px] sm:rounded-[28px] border border-border bg-card">
        <div className="flex items-center justify-between gap-3 px-5 sm:px-7 pt-5 pb-3 border-b border-border shrink-0">
          <h2 id={`${id}-title`} className="text-xl font-semibold text-foreground">{product ? (es ? 'Editar producto' : 'Edit product') : (es ? 'Añadir producto' : 'Add product')}</h2>
          <button type="button" onClick={onClose} aria-label={es ? 'Cerrar' : 'Close'} className="size-11 -mr-2 rounded-full flex items-center justify-center text-muted-foreground hover:bg-muted cursor-pointer"><Icon name="close" size={20} /></button>
        </div>
        <form onSubmit={submit} className="flex flex-col flex-1 min-h-0">
          <fieldset disabled={busy} className="flex-1 overflow-y-auto scrollbar-hide px-5 sm:px-7 py-4 flex flex-col gap-4">
            <div className="grid grid-cols-1 min-[420px]:grid-cols-[minmax(0,1fr)_7rem] gap-3">
              <div>
                <label htmlFor={`${id}-name`} className="text-sm text-foreground">{es ? 'Nombre' : 'Name'}</label>
                <input id={`${id}-name`} required maxLength={120} autoFocus className={`${control} mt-1`} value={form.title} onChange={(e) => set('title', e.target.value)} placeholder={es ? 'ej., Niacinamida' : 'e.g., Niacinamide'} />
              </div>
              <div>
                <label htmlFor={`${id}-conc`} className="text-sm text-foreground">{es ? 'Concentración' : 'Strength'}</label>
                <input id={`${id}-conc`} maxLength={20} className={`${control} mt-1`} value={form.concentration} onChange={(e) => set('concentration', e.target.value)} placeholder="10 %" />
              </div>
            </div>
            <div className="grid grid-cols-1 min-[420px]:grid-cols-2 gap-3">
              <div>
                <label htmlFor={`${id}-brand`} className="text-sm text-foreground">{es ? 'Marca (opcional)' : 'Brand (optional)'}</label>
                <input id={`${id}-brand`} maxLength={80} className={`${control} mt-1`} value={form.brand ?? ''} onChange={(e) => set('brand', e.target.value)} placeholder={es ? 'ej., CeraVe' : 'e.g., CeraVe'} />
              </div>
              <div>
                <label htmlFor={`${id}-cat`} className="text-sm text-foreground">{es ? 'Tipo' : 'Type'}</label>
                <select id={`${id}-cat`} className={`${control} appearance-none mt-1`} value={form.category} onChange={(e) => set('category', e.target.value as ProductCategory)}>
                  {CATEGORY_KEYS.map((c) => <option key={c} value={c}>{PRODUCT_CATEGORIES[c][lang]}</option>)}
                </select>
              </div>
            </div>
            <fieldset>
              <legend className="text-sm text-foreground mb-2">{es ? 'Icono' : 'Icon'}</legend>
              <div className="flex flex-wrap gap-2">
                {PRODUCT_ICONS.map((iconName) => {
                  const active = (form.custom_icon || PRODUCT_CATEGORIES[form.category].icon) === iconName;
                  return (
                    <button
                      key={iconName}
                      type="button"
                      aria-pressed={active}
                      aria-label={iconName}
                      onClick={() => set('custom_icon', iconName)}
                      className={`size-11 rounded-2xl border flex items-center justify-center transition-colors cursor-pointer ${active ? 'border-rosa bg-rosa-soft text-vino' : 'border-border bg-muted text-muted-foreground hover:bg-segmented'}`}
                    >
                      <Icon name={iconName} size={20} />
                    </button>
                  );
                })}
              </div>
            </fieldset>
            <div className="grid grid-cols-1 min-[420px]:grid-cols-2 gap-3">
              <div>
                <label htmlFor={`${id}-freq`} className="text-sm text-foreground">{es ? 'Frecuencia' : 'Frequency'}</label>
                <select id={`${id}-freq`} className={`${control} appearance-none mt-1`} value={form.frequency ?? ''} onChange={(e) => set('frequency', e.target.value as ProductFrequency)}>
                  <option value="">{es ? 'Sin especificar' : 'Unspecified'}</option>
                  {FREQUENCY_KEYS.map((f) => <option key={f} value={f}>{PRODUCT_FREQUENCIES[f][lang]}</option>)}
                </select>
              </div>
              <div>
                <label className="text-sm text-foreground">{es ? 'Valoración' : 'Rating'}</label>
                <div className="flex items-center gap-1 mt-1 min-h-12">
                  {[1, 2, 3, 4, 5].map((n) => {
                    const active = (form.rating ?? 0) >= n;
                    return (
                      <button
                        key={n}
                        type="button"
                        aria-pressed={form.rating === n}
                        aria-label={`${n} / 5`}
                        onClick={() => set('rating', form.rating === n ? null : n)}
                        className={`size-10 rounded-full flex items-center justify-center transition-colors cursor-pointer ${active ? 'bg-rosa-soft text-vino' : 'bg-muted text-muted-foreground hover:bg-segmented'}`}
                      >
                        <Icon name="star" size={18} weight={active ? 'bold' : 'regular'} />
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
            <fieldset>
              <legend className="text-sm text-foreground mb-2">{es ? 'Cantidad restante' : 'Remaining amount'}</legend>
              <div className="flex flex-wrap gap-2">
                {REMAINING_KEYS.map((lvl) => {
                  const on = (form.remaining_amount ?? '') === lvl;
                  return (
                    <button
                      key={lvl}
                      type="button"
                      aria-pressed={on}
                      onClick={() => set('remaining_amount', (on ? '' : lvl) as RemainingAmount)}
                      className={chip(on)}
                    >
                      {REMAINING_LEVELS[lvl][lang]}
                    </button>
                  );
                })}
              </div>
            </fieldset>
            <fieldset>
              <legend className="text-sm text-foreground mb-2">{es ? 'Rutina' : 'Routine'}</legend>
              <div className="flex flex-wrap gap-2">
                {(['morning', 'evening'] as const).map((t) => {
                  const on = form.routine_times.includes(t);
                  return <button key={t} type="button" aria-pressed={on} onClick={() => set('routine_times', toggle(form.routine_times, t))} className={chip(on)}>
                    <Icon name={t === 'morning' ? 'wb_sunny' : 'nightlight'} size={16} />{t === 'morning' ? (es ? 'Mañana' : 'Morning') : (es ? 'Noche' : 'Evening')}
                  </button>;
                })}
              </div>
            </fieldset>
            <fieldset>
              <legend className="text-sm text-foreground mb-2">{es ? 'Zonas donde lo aplicas' : 'Where you apply it'}</legend>
              <div className="flex flex-wrap gap-2">
                {ZONE_KEYS.map((z) => {
                  const on = form.zones.includes(z);
                  return <button key={z} type="button" aria-pressed={on} onClick={() => set('zones', toggle<SkinZone>(form.zones, z))} className={chip(on)}>{SKIN_ZONES[z][lang]}</button>;
                })}
              </div>
            </fieldset>
            <div className="grid grid-cols-1 min-[420px]:grid-cols-2 gap-3">
              <div>
                <label htmlFor={`${id}-start`} className="text-sm text-foreground">{es ? 'Inicio de uso' : 'Started using'}</label>
                <input id={`${id}-start`} type="date" className={`${control} mt-1`} value={form.entry_date ?? ''} required={!!form.end_date} onChange={(e) => set('entry_date', e.target.value || null)} />
              </div>
              <div>
                <label htmlFor={`${id}-opened`} className="text-sm text-foreground">{es ? 'Fecha de apertura' : 'Opened date'}</label>
                <input id={`${id}-opened`} type="date" className={`${control} mt-1`} value={form.opened_at ?? ''} onChange={(e) => set('opened_at', e.target.value || null)} />
              </div>
            </div>
            <div className="grid grid-cols-1 min-[420px]:grid-cols-2 gap-3">
              <div>
                <label htmlFor={`${id}-exp`} className="text-sm text-foreground">{es ? 'Caducidad declarada' : 'Declared expiry'}</label>
                <input id={`${id}-exp`} type="date" className={`${control} mt-1`} value={form.expires_at ?? ''} onChange={(e) => set('expires_at', e.target.value || null)} />
              </div>
              <div>
                <label htmlFor={`${id}-end`} className="text-sm text-foreground">{es ? 'Hasta (opcional)' : 'Until (optional)'}</label>
                <input id={`${id}-end`} type="date" min={form.entry_date ?? undefined} disabled={!form.entry_date} className={`${control} mt-1`} value={form.end_date ?? ''} onChange={(e) => set('end_date', e.target.value || null)} />
              </div>
            </div>
            <p className="-mt-2 text-sm text-muted-foreground">{es ? 'La fecha de inicio cuenta los días de uso y la comparación antes y después. La apertura es independiente.' : 'The start date counts days of use for before/after comparisons. Opened date is tracked separately.'}</p>
            <div>
              <label htmlFor={`${id}-notes`} className="text-sm text-foreground">{es ? 'Observaciones (opcional)' : 'Notes (optional)'}</label>
              <textarea id={`${id}-notes`} rows={3} maxLength={2000} className={`${control} mt-1`} value={form.details} onChange={(e) => set('details', e.target.value)} />
            </div>
          </fieldset>
          <div className="shrink-0 border-t border-border bg-card px-5 sm:px-7 pt-3 pb-[max(1.25rem,env(safe-area-inset-bottom))] flex flex-col gap-2">
            {failed && <p role="alert" className="text-sm text-destructive">{es ? 'No se pudo guardar. Comprueba tu conexión e inténtalo de nuevo.' : 'Could not save. Check your connection and try again.'}</p>}
            <div className="flex flex-wrap items-center gap-3">
              {product && (confirmDelete ? (
                <div className="flex items-center gap-2 mr-auto">
                  <span className="text-sm text-foreground">{es ? '¿Eliminar?' : 'Delete?'}</span>
                  <button type="button" disabled={busy} onClick={() => void remove()} className="min-h-11 rounded-full bg-destructive px-4 text-sm font-semibold text-destructive-foreground">{es ? 'Sí, eliminar' : 'Yes, delete'}</button>
                  <button type="button" onClick={() => setConfirmDelete(false)} className="min-h-11 px-3 text-sm">{es ? 'No' : 'No'}</button>
                </div>
              ) : (
                <button type="button" onClick={() => setConfirmDelete(true)} className="mr-auto min-h-11 px-2 text-sm font-semibold text-destructive">{es ? 'Eliminar' : 'Delete'}</button>
              ))}
              <button type="button" onClick={onClose} className="ml-auto min-h-11 rounded-full border border-border px-5 text-sm font-semibold text-foreground hover:bg-muted cursor-pointer">{es ? 'Cancelar' : 'Cancel'}</button>
              <button type="submit" disabled={busy || !form.title.trim()} className="cta-bloom min-h-11 rounded-full px-5 text-sm font-bold disabled:opacity-50 cursor-pointer">{busy ? (es ? 'Guardando…' : 'Saving…') : (es ? 'Guardar' : 'Save')}</button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
  return typeof document !== 'undefined' ? createPortal(dialog, document.body) : dialog;
}

/* ------------------------------------------------------------------ Panel */

export default function ProductsPanel({ lang, skin }: { lang: Lang; skin: ReturnType<typeof useSkincare> }) {
  const es = lang === 'es';
  const today = toISODate(new Date());
  const [editing, setEditing] = useState<SkinProduct | 'new' | null>(null);
  const [confirmRowId, setConfirmRowId] = useState<string | null>(null);
  const [deletingRowId, setDeletingRowId] = useState<string | null>(null);
  const [categoryFilter, setCategoryFilter] = useState<ProductCategory | 'all'>('all');
  const [restockingId, setRestockingId] = useState<string | null>(null);
  const [restockFeedback, setRestockFeedback] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null);
  const order: Record<string, number> = { active: 0, upcoming: 1, paused: 2, ended: 3 };
  const sorted = [...skin.products].sort((a, b) => order[productStatus(a, today)] - order[productStatus(b, today)]);
  const usedCategories = CATEGORY_KEYS.filter((c) => sorted.some((p) => p.category === c));
  const list = categoryFilter === 'all' ? sorted : sorted.filter((p) => p.category === categoryFilter);

  const handleRestock = async (p: SkinProduct) => {
    setRestockingId(p.id);
    setRestockFeedback(null);
    try {
      const input = buildRestockShoppingInput(p, weekStartOf());
      const { syncState } = await addManualShoppingItem(input);
      if (syncState === 'error') {
        setRestockFeedback({
          kind: 'error',
          text: es ? 'No se pudo añadir a Compras. Revisa tu conexión.' : 'Could not add to Shopping. Check your connection.',
        });
      } else {
        setRestockFeedback({
          kind: 'ok',
          text: syncState === 'pending'
            ? (es ? `«${p.title}» guardado en Compras (privado, pendiente de subir).` : `“${p.title}” saved to Shopping (private, pending sync).`)
            : (es ? `«${p.title}» añadido a Compras en Cuidado personal (privado).` : `“${p.title}” added to Shopping under Personal care (private).`),
        });
      }
    } catch {
      setRestockFeedback({
        kind: 'error',
        text: es ? 'No se pudo añadir a Compras.' : 'Could not add to Shopping.',
      });
    } finally {
      setRestockingId(null);
    }
  };

  const status = (p: SkinProduct) => {
    const s = productStatus(p, today);
    if (s === 'paused') return es ? 'Pausado' : 'Paused';
    if (s === 'ended') return es ? 'Terminado' : 'Finished';
    if (s === 'upcoming') return `${es ? 'Desde el' : 'From'} ${shortDate(p.entry_date!, es)}`;
    const day = dayOfUse(p, today);
    return day ? `${es ? 'Día' : 'Day'} ${day}` : '';
  };
  const freqLabel = (freq: string | undefined) => {
    if (!freq) return '';
    return Object.hasOwn(PRODUCT_FREQUENCIES, freq)
      ? PRODUCT_FREQUENCIES[freq as Exclude<ProductFrequency, ''>][lang]
      : freq;
  };
  const meta = (p: SkinProduct) => [
    p.brand?.trim() || '',
    timesLabel(p.routine_times, es),
    freqLabel(p.frequency),
    p.zones.map((z) => SKIN_ZONES[z][lang]).join(', '),
    p.entry_date ? `${es ? 'uso desde' : 'used since'} ${shortDate(p.entry_date, es)}` : '',
    p.opened_at ? `${es ? 'abierto' : 'opened'} ${shortDate(p.opened_at, es)}` : '',
  ].filter(Boolean).join(' · ');

  return (
    <section className="rounded-[28px] bg-card border border-border p-5 sm:p-7 flex flex-col gap-4" aria-labelledby="skin-products-title">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <h3 id="skin-products-title" className="text-lg sm:text-xl font-semibold text-foreground tracking-tight">{es ? 'Tus productos' : 'Your products'}</h3>
          <InfoTooltip label={es ? 'Sobre tus productos' : 'About your products'}>
            <p>{es ? 'Registra desde cuándo usas cada producto. El contador de días te ayuda a darle tiempo antes de juzgarlo, y la fecha aparece en tus fotos y en la comparación antes y después.' : 'Record when you started each product. The day counter helps you give it time before judging, and the date shows up on your photos and in the before/after comparison.'}</p>
            <p>{es ? 'Los medicamentos recetados se registran en Medicación.' : 'Prescribed medication belongs in Medication.'}</p>
          </InfoTooltip>
        </div>
        <button type="button" onClick={() => setEditing('new')} className="cta-bloom inline-flex items-center gap-2 min-h-11 px-5 rounded-full text-sm font-bold">
          <Icon name="add" size={18} weight="bold" />{es ? 'Añadir producto' : 'Add product'}
        </button>
      </div>

      {usedCategories.length > 1 && (
        <div role="group" aria-label={es ? 'Filtrar por categoría' : 'Filter by category'} className="flex flex-wrap gap-2">
          {(['all', ...usedCategories] as const).map((catKey) => {
            const on = categoryFilter === catKey;
            return (
              <button
                key={catKey}
                type="button"
                aria-pressed={on}
                onClick={() => setCategoryFilter(catKey)}
                className={`min-h-10 px-4 rounded-full text-sm transition-colors cursor-pointer ${on ? 'bg-foreground text-background font-semibold' : 'bg-muted text-foreground hover:bg-segmented'}`}
              >
                {catKey === 'all' ? (es ? 'Todos' : 'All') : PRODUCT_CATEGORIES[catKey][lang]}
              </button>
            );
          })}
        </div>
      )}

      {restockFeedback && (
        <p role={restockFeedback.kind === 'error' ? 'alert' : 'status'} className={`rounded-2xl px-4 py-2.5 text-sm ${restockFeedback.kind === 'error' ? 'bg-rosa-soft text-vino' : 'bg-verde-soft text-verde-ink'}`}>
          {restockFeedback.text}
        </p>
      )}

      {skin.loading ? (
        <div className="flex flex-col gap-2.5">{[0, 1, 2].map((i) => <div key={i} className="h-[76px] rounded-3xl bg-muted animate-pulse" />)}</div>
      ) : list.length === 0 ? (
        <div className="rounded-3xl bg-muted px-5 py-6 text-sm text-muted-foreground flex flex-col items-start gap-3">
          <div>
            <p className="font-semibold text-foreground">{es ? 'Todavía no hay productos' : 'No products yet'}</p>
            <p className="mt-1">{es ? 'Añade tu limpiador, hidratante o protector solar para armar tu rutina y contar los días de uso.' : 'Add your cleanser, moisturizer or sunscreen to build your routine and count days of use.'}</p>
          </div>
          <button
            type="button"
            onClick={() => void skin.seedDefaultBasics(lang)}
            className="min-h-10 px-4 rounded-full bg-card border border-border text-sm font-semibold text-foreground hover:bg-segmented transition-colors cursor-pointer"
          >
            {es ? 'Añadir rutina básica (limpiador, hidratante, protector solar)' : 'Add basic routine (cleanser, moisturizer, sunscreen)'}
          </button>
        </div>
      ) : (
        <ul className="flex flex-col gap-2.5">
          {list.map((p) => {
            const cat = PRODUCT_CATEGORIES[p.category];
            const s = productStatus(p, today);
            const paused = s === 'paused';
            const expiry = productExpiryState(p.expires_at, today);
            const confirmingDelete = confirmRowId === p.id;
            const iconName = p.custom_icon || cat.icon;
            return (
              <li key={p.id} className={`flex flex-wrap items-center gap-3 sm:gap-4 rounded-3xl bg-muted p-3.5 sm:p-3 sm:pr-4 ${s === 'ended' ? 'opacity-70' : ''}`}>
                <span className={`size-11 sm:size-12 shrink-0 rounded-2xl flex items-center justify-center ${paused || s === 'ended' ? 'bg-segmented text-muted-foreground' : cat.tone}`}>
                  <Icon name={iconName} size={22} />
                </span>
                <button type="button" onClick={() => setEditing(p)} className="min-w-[150px] flex-1 text-left rounded-xl focus-visible:outline-2 focus-visible:outline-primary cursor-pointer"
                  aria-label={`${es ? 'Editar' : 'Edit'} ${p.title}`}>
                  <span className="flex flex-wrap items-center gap-2">
                    <span className="text-[15px] sm:text-base font-semibold text-foreground">{p.title}</span>
                    {p.concentration && <span className="rounded-full bg-card px-2.5 py-0.5 text-xs font-semibold text-vino">{p.concentration}</span>}
                    {p.remaining_amount && (
                      <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${p.remaining_amount === 'low' || p.remaining_amount === 'empty' ? 'bg-durazno-soft text-durazno-ink' : 'bg-card text-muted-foreground'}`}>
                        {REMAINING_LEVELS[p.remaining_amount][lang]}
                      </span>
                    )}
                    {expiry === 'expired' && (
                      <span className="rounded-full bg-rosa-soft px-2.5 py-0.5 text-xs font-semibold text-vino">
                        {es ? 'Caducado' : 'Expired'}
                      </span>
                    )}
                    {expiry === 'soon' && (
                      <span className="rounded-full bg-durazno-soft px-2.5 py-0.5 text-xs font-semibold text-durazno-ink">
                        {es ? `Caduca ${shortDate(p.expires_at!, es)}` : `Expires ${shortDate(p.expires_at!, es)}`}
                      </span>
                    )}
                    {p.rating != null && (
                      <span className="inline-flex items-center gap-0.5 rounded-full bg-card px-2 py-0.5 text-xs font-semibold text-foreground tabular-nums">
                        <Icon name="star" size={12} weight="bold" className="text-rosa" />
                        {p.rating}
                      </span>
                    )}
                  </span>
                  <span className="block text-sm text-muted-foreground">{meta(p)}</span>
                  {p.details && <span className="block text-xs text-muted-foreground line-clamp-1 mt-0.5">{p.details}</span>}
                </button>
                <div className="w-full sm:w-auto flex items-center justify-between sm:justify-end gap-2.5 pt-2 sm:pt-0 border-t border-border/50 sm:border-t-0">
                  <span className="shrink-0 text-sm font-semibold text-verde-ink tabular-nums">{status(p)}</span>
                  {confirmingDelete ? (
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        disabled={deletingRowId === p.id}
                        onClick={async () => {
                          setDeletingRowId(p.id);
                          await skin.deleteProduct(p.id);
                          setDeletingRowId(null);
                          setConfirmRowId(null);
                        }}
                        className="min-h-10 px-3.5 rounded-full bg-destructive text-destructive-foreground text-xs font-semibold cursor-pointer disabled:opacity-50"
                      >
                        {deletingRowId === p.id ? (es ? 'Eliminando…' : 'Deleting…') : (es ? 'Eliminar' : 'Delete')}
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmRowId(null)}
                        className="min-h-10 px-3 rounded-full bg-card text-xs font-semibold text-foreground hover:bg-segmented cursor-pointer"
                      >
                        {es ? 'Cancelar' : 'Cancel'}
                      </button>
                    </div>
                  ) : (
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        disabled={restockingId === p.id}
                        onClick={() => void handleRestock(p)}
                        title={es ? 'Volver a comprar (privado en Compras)' : 'Buy again (private in Shopping)'}
                        aria-label={es ? `Volver a comprar ${p.title}` : `Buy ${p.title} again`}
                        className="size-10 rounded-full bg-card flex items-center justify-center text-foreground hover:bg-segmented focus-visible:outline-2 focus-visible:outline-primary cursor-pointer disabled:opacity-50"
                      >
                        <Icon name="add_shopping_cart" size={18} />
                      </button>
                      {s !== 'ended' && (
                        <button type="button" onClick={() => void skin.patchProduct(p.id, { paused_at: paused ? null : today })}
                          aria-label={paused ? (es ? `Reanudar ${p.title}` : `Resume ${p.title}`) : (es ? `Pausar ${p.title}` : `Pause ${p.title}`)}
                          className="size-10 rounded-full bg-card flex items-center justify-center text-foreground hover:bg-segmented focus-visible:outline-2 focus-visible:outline-primary cursor-pointer">
                          <Icon name={paused ? 'play_arrow' : 'pause'} size={18} />
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setEditing(p)}
                        aria-label={`${es ? 'Editar' : 'Edit'} ${p.title}`}
                        className="size-10 rounded-full bg-card flex items-center justify-center text-foreground hover:bg-segmented focus-visible:outline-2 focus-visible:outline-primary cursor-pointer"
                      >
                        <Icon name="edit" size={18} />
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmRowId(p.id)}
                        aria-label={`${es ? 'Eliminar' : 'Delete'} ${p.title}`}
                        className="size-10 rounded-full bg-card flex items-center justify-center text-muted-foreground hover:text-destructive hover:bg-segmented focus-visible:outline-2 focus-visible:outline-primary cursor-pointer"
                      >
                        <Icon name="delete" size={18} />
                      </button>
                    </div>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}

      {skin.notes.length > 0 && (
        <details className="rounded-3xl bg-muted px-5 py-3">
          <summary className="min-h-11 flex items-center cursor-pointer text-sm font-semibold text-foreground">{es ? `Notas de rutina anteriores (${skin.notes.length})` : `Earlier routine notes (${skin.notes.length})`}</summary>
          <p className="text-sm text-muted-foreground">{es ? 'Las guardaste como texto. Puedes pasarlas a productos y luego borrarlas.' : 'You saved these as text. You can turn them into products and then delete them.'}</p>
          <ul className="mt-2 divide-y divide-border">
            {skin.notes.map((n) => (
              <li key={n.id} className="flex items-start gap-3 py-3">
                <div className="min-w-0 flex-1 text-sm">
                  <p className="font-semibold text-foreground">{n.title} <span className="font-normal text-muted-foreground">· {n.kind === 'morning' ? (es ? 'Mañana' : 'Morning') : (es ? 'Noche' : 'Evening')}</span></p>
                  {n.details && <p className="whitespace-pre-wrap break-words text-muted-foreground">{n.details}</p>}
                </div>
                <button type="button" onClick={() => void skin.deleteProduct(n.id)} aria-label={es ? `Borrar nota ${n.title}` : `Delete note ${n.title}`}
                  className="size-11 shrink-0 rounded-full flex items-center justify-center text-muted-foreground hover:bg-card hover:text-foreground"><Icon name="delete" size={18} /></button>
              </li>
            ))}
          </ul>
        </details>
      )}

      {editing && (
        <ProductDialog
          key={editing === 'new' ? 'new' : editing.id}
          lang={lang}
          product={editing === 'new' ? null : editing}
          onClose={() => setEditing(null)}
          onSave={(input) => skin.saveProduct(input, editing === 'new' ? undefined : editing.id)}
          onDelete={() => (editing === 'new' ? Promise.resolve(true) : skin.deleteProduct(editing.id))}
        />
      )}
    </section>
  );
}
