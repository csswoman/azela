'use client';

import React, { useId, useRef, useState } from 'react';
import { Dialog } from '@/components/ui/Dialog';
import { Icon } from '@/components/ui/Icon';
import {
  CATEGORY_KEYS,
  FREQUENCY_KEYS,
  PRODUCT_CATEGORIES,
  PRODUCT_FREQUENCIES,
  PRODUCT_ICONS,
  REMAINING_KEYS,
  REMAINING_LEVELS,
  SKIN_ZONES,
  ZONE_KEYS,
  type ProductFrequency,
  type RoutineTime,
  type SkinProduct,
} from '@/lib/skincare/skincare';
import type { ProductInput } from './useSkincare';
import { Bottle, categoryVars, chip, field, primaryBtn, softBtn, Stars, toneVars, type Lang } from './ui';

const EMPTY: ProductInput = {
  title: '', details: '', category: 'treatment', concentration: '', routine_times: [], zones: [], entry_date: null, end_date: null,
  brand: '', opened_at: null, expires_at: null, frequency: '', remaining_amount: '', rating: null, custom_icon: '',
};

const ICON_NAMES: Record<(typeof PRODUCT_ICONS)[number], { es: string; en: string }> = {
  hand_soap: { es: 'Jabón', en: 'Soap' }, water_drop: { es: 'Gota', en: 'Drop' }, science: { es: 'Matraz', en: 'Flask' },
  drop_half: { es: 'Media gota', en: 'Half drop' }, wb_sunny: { es: 'Sol', en: 'Sun' }, nightlight: { es: 'Luna', en: 'Moon' },
  spa: { es: 'Loto', en: 'Lotus' }, clean_hands: { es: 'Mano', en: 'Hand' }, sanitizer: { es: 'Espray', en: 'Spray' }, sparkle: { es: 'Brillo', en: 'Sparkle' },
};

const toInput = (p: SkinProduct): ProductInput => ({
  title: p.title, details: p.details, category: p.category, concentration: p.concentration, routine_times: p.routine_times, zones: p.zones,
  entry_date: p.entry_date, end_date: p.end_date, brand: p.brand ?? '', opened_at: p.opened_at ?? null, expires_at: p.expires_at ?? null,
  frequency: p.frequency ?? '', remaining_amount: p.remaining_amount ?? '', rating: p.rating ?? null, custom_icon: p.custom_icon ?? '',
});
const toggle = <T extends string>(list: T[], value: T) => (list.includes(value) ? list.filter((v) => v !== value) : [...list, value]);

const Row = ({ children, legend }: { children: React.ReactNode; legend: string }) => (
  <fieldset className="min-w-0"><legend className="mb-2 text-sm font-semibold text-foreground">{legend}</legend>{children}</fieldset>
);

export default function ProductForm({ lang, today, product, time, onClose, onSave }: {
  lang: Lang; today: string; product: SkinProduct | null; time?: RoutineTime; onClose: () => void; onSave: (input: ProductInput) => Promise<boolean>;
}) {
  const es = lang === 'es';
  const id = useId();
  const nameRef = useRef<HTMLInputElement>(null);
  const [form, setForm] = useState<ProductInput>(() => (product ? toInput(product) : { ...EMPTY, entry_date: today, routine_times: time ? [time] : [] }));
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const set = <K extends keyof ProductInput>(key: K, value: ProductInput[K]) => setForm((f) => ({ ...f, [key]: value }));

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.title.trim() || busy) return;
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

  const label = 'mb-2 block text-sm font-semibold text-foreground';
  const pair = 'grid grid-cols-1 min-[420px]:grid-cols-2 gap-x-3 gap-y-4';

  return (
    <Dialog
      onClose={onClose}
      size="md"
      initialFocusRef={product ? undefined : nameRef}
      title={product ? (es ? 'Editar producto' : 'Edit product') : (es ? 'Añadir producto' : 'Add product')}
      footer={(
        <div className="flex flex-col gap-2">
          {failed && <p role="alert" className="text-sm text-destructive">{es ? 'No se pudo guardar. Comprueba tu conexión e inténtalo de nuevo.' : 'Could not save. Check your connection and try again.'}</p>}
          <div className="flex gap-2.5">
            <button type="button" onClick={onClose} className={`${softBtn} flex-1`}>{es ? 'Cancelar' : 'Cancel'}</button>
            <button type="submit" form={`${id}-form`} disabled={busy || !form.title.trim()} className={`${primaryBtn} flex-1`}>
              {busy ? (es ? 'Guardando…' : 'Saving…') : product ? (es ? 'Guardar cambios' : 'Save changes') : (es ? 'Añadir producto' : 'Add product')}
            </button>
          </div>
        </div>
      )}
    >
      <form id={`${id}-form`} onSubmit={submit}>
        <fieldset disabled={busy} className="flex min-w-0 flex-col gap-5">
          <Row legend={es ? '¿Qué es?' : 'What is it?'}>
            <div className="grid grid-cols-3 min-[420px]:grid-cols-4 gap-2">
              {CATEGORY_KEYS.map((c) => {
                const on = form.category === c;
                return (
                  <button key={c} type="button" aria-pressed={on} onClick={() => setForm((f) => ({ ...f, category: c, custom_icon: '' }))} style={categoryVars(c)}
                    className={`flex flex-col items-center gap-1.5 rounded-2xl bg-[var(--c1)] px-1 py-2.5 text-xs leading-tight text-foreground cursor-pointer ${on ? 'font-semibold ring-[2.5px] ring-inset ring-[var(--c)]' : 'font-medium'}`}>
                    <Bottle product={{ category: c, custom_icon: on ? form.custom_icon : '', remaining_amount: on ? form.remaining_amount : '' }} className="h-16" />
                    {PRODUCT_CATEGORIES[c][lang]}
                  </button>
                );
              })}
            </div>
          </Row>

          <div className="grid grid-cols-[minmax(0,1fr)_7.5rem] gap-3">
            <div>
              <label htmlFor={`${id}-name`} className={label}>{es ? 'Nombre' : 'Name'}</label>
              <input id={`${id}-name`} ref={nameRef} required maxLength={120} autoComplete="off" className={field} value={form.title} onChange={(e) => set('title', e.target.value)} placeholder={es ? 'ej., Niacinamida' : 'e.g., Niacinamide'} />
            </div>
            <div>
              <label htmlFor={`${id}-conc`} className={label}>{es ? 'Concentración' : 'Strength'}</label>
              <input id={`${id}-conc`} maxLength={20} className={field} value={form.concentration} onChange={(e) => set('concentration', e.target.value)} placeholder="10 %" />
            </div>
          </div>

          <Row legend={es ? '¿Cuándo lo usas?' : 'When do you use it?'}>
            <div className="grid grid-cols-2 gap-2.5">
              {(['morning', 'evening'] as const).map((t) => {
                const on = form.routine_times.includes(t);
                return (
                  <button key={t} type="button" aria-pressed={on} onClick={() => set('routine_times', toggle(form.routine_times, t))} style={toneVars(t === 'morning' ? 'durazno' : 'lila')}
                    className={`flex min-h-[76px] items-center gap-3 rounded-3xl px-3.5 text-sm font-semibold text-foreground cursor-pointer transition-colors ${on ? 'bg-[var(--c1)] ring-[2.5px] ring-inset ring-[var(--c)]' : 'bg-secondary hover:bg-segmented'}`}>
                    <span className="grid size-11 shrink-0 place-items-center rounded-full bg-[var(--c1)] text-[var(--ct)]"><Icon name={t === 'morning' ? 'wb_sunny' : 'nightlight'} size={22} /></span>
                    {t === 'morning' ? (es ? 'Mañana' : 'Morning') : (es ? 'Noche' : 'Evening')}
                  </button>
                );
              })}
            </div>
          </Row>

          <Row legend={es ? '¿Dónde lo aplicas?' : 'Where do you apply it?'}>
            <div className="flex flex-wrap gap-1.5">
              {ZONE_KEYS.map((z) => <button key={z} type="button" aria-pressed={form.zones.includes(z)} onClick={() => set('zones', toggle(form.zones, z))} className={chip(form.zones.includes(z))}>{SKIN_ZONES[z][lang]}</button>)}
            </div>
          </Row>

          <div className={`${pair} items-end`}>
            <div>
              <label htmlFor={`${id}-start`} className={label}>{es ? 'Lo uso desde' : 'Using it since'}</label>
              <input id={`${id}-start`} type="date" className={field} value={form.entry_date ?? ''} required={!!form.end_date} onChange={(e) => set('entry_date', e.target.value || null)} />
            </div>
            <p className="text-sm text-muted-foreground min-[420px]:pb-1">{es ? 'Con esta fecha se cuentan los días de uso y el antes y después.' : 'This date counts days of use and the before and after.'}</p>
          </div>

          <details open={!!product} className="group">
            <summary className="flex min-h-12 cursor-pointer list-none items-center gap-3 rounded-2xl text-sm font-semibold text-foreground [&::-webkit-details-marker]:hidden">
              <Icon name="description" size={20} />
              <span className="flex-1">{es ? 'Más detalles' : 'More details'}<span className="block font-normal text-muted-foreground">{es ? 'Marca, cuánto queda, caducidad y notas' : 'Brand, amount left, expiry and notes'}</span></span>
              <Icon name="expand_more" size={20} className="transition-transform group-open:rotate-180" />
            </summary>
            <div className="flex flex-col gap-5 pt-3">
              <div className={pair}>
                <div>
                  <label htmlFor={`${id}-brand`} className={label}>{es ? 'Marca' : 'Brand'}</label>
                  <input id={`${id}-brand`} maxLength={80} className={field} value={form.brand ?? ''} onChange={(e) => set('brand', e.target.value)} placeholder={es ? 'ej., CeraVe' : 'e.g., CeraVe'} />
                </div>
                <div>
                  <label htmlFor={`${id}-freq`} className={label}>{es ? 'Frecuencia' : 'Frequency'}</label>
                  <select id={`${id}-freq`} className={field} value={form.frequency ?? ''} onChange={(e) => set('frequency', e.target.value as ProductFrequency)}>
                    <option value="">{es ? 'Sin especificar' : 'Unspecified'}</option>
                    {FREQUENCY_KEYS.map((f) => <option key={f} value={f}>{PRODUCT_FREQUENCIES[f][lang]}</option>)}
                  </select>
                </div>
              </div>
              <Row legend={es ? 'Cantidad restante' : 'Amount left'}>
                <div className="flex flex-wrap gap-1.5">
                  {REMAINING_KEYS.map((lvl) => {
                    const on = form.remaining_amount === lvl;
                    return <button key={lvl} type="button" aria-pressed={on} onClick={() => set('remaining_amount', on ? '' : lvl)} className={chip(on)}>{REMAINING_LEVELS[lvl][lang]}</button>;
                  })}
                </div>
              </Row>
              <Row legend={es ? 'Valoración' : 'Rating'}><Stars lang={lang} value={form.rating ?? null} onChange={(v) => set('rating', v)} /></Row>
              <Row legend={es ? 'Icono de la etiqueta' : 'Label icon'}>
                <div className="flex flex-wrap gap-1.5">
                  {PRODUCT_ICONS.map((name) => {
                    const on = (form.custom_icon || PRODUCT_CATEGORIES[form.category].icon) === name;
                    return (
                      <button key={name} type="button" aria-pressed={on} aria-label={ICON_NAMES[name][lang]} title={ICON_NAMES[name][lang]} onClick={() => set('custom_icon', name)}
                        className={`grid size-11 place-items-center rounded-full cursor-pointer transition-colors ${on ? 'bg-foreground text-background' : 'bg-secondary text-foreground hover:bg-segmented'}`}>
                        <Icon name={name} size={20} />
                      </button>
                    );
                  })}
                </div>
              </Row>
              <div className={pair}>
                <div>
                  <label htmlFor={`${id}-opened`} className={label}>{es ? 'Fecha de apertura' : 'Opened on'}</label>
                  <input id={`${id}-opened`} type="date" className={field} value={form.opened_at ?? ''} onChange={(e) => set('opened_at', e.target.value || null)} />
                </div>
                <div>
                  <label htmlFor={`${id}-exp`} className={label}>{es ? 'Caducidad' : 'Expiry'}</label>
                  <input id={`${id}-exp`} type="date" className={field} value={form.expires_at ?? ''} onChange={(e) => set('expires_at', e.target.value || null)} />
                </div>
                <div>
                  <label htmlFor={`${id}-end`} className={label}>{es ? 'Hasta (opcional)' : 'Until (optional)'}</label>
                  <input id={`${id}-end`} type="date" min={form.entry_date ?? undefined} disabled={!form.entry_date} className={field} value={form.end_date ?? ''} onChange={(e) => set('end_date', e.target.value || null)} />
                </div>
              </div>
              <div>
                <label htmlFor={`${id}-notes`} className={label}>{es ? 'Observaciones' : 'Notes'}</label>
                <textarea id={`${id}-notes`} rows={3} maxLength={2000} className={field} value={form.details} onChange={(e) => set('details', e.target.value)} />
              </div>
            </div>
          </details>
        </fieldset>
      </form>
    </Dialog>
  );
}
