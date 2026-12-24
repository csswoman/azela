'use client';

import React, { useState } from 'react';
import { Dialog } from '@/components/ui/Dialog';
import { Icon } from '@/components/ui/Icon';
import { weekStartOf } from '@/lib/planner/week';
import { addManualShoppingItem } from '@/services/shoppingService';
import {
  buildRestockShoppingInput,
  PRODUCT_CATEGORIES,
  productLabel,
  productStatus,
  REMAINING_KEYS,
  REMAINING_LEVELS,
  SKIN_ZONES,
  type SkinProduct,
} from '@/lib/skincare/skincare';
import type { useSkincare } from './useSkincare';
import { frequencyLabel, statusText, timesLabel } from './productText';
import { Bottle, categoryVars, primaryBtn, shortDate, softBtn, Stars, tag, toneVars, type Lang, type Notify, type Tone } from './ui';

/** Everything about one product: how much is left, whether they like it, and what to do with it. */
export default function ProductDetail({ lang, today, product: p, skin, notify, onClose, onEdit }: {
  lang: Lang; today: string; product: SkinProduct; skin: ReturnType<typeof useSkincare>; notify: Notify; onClose: () => void; onEdit: () => void;
}) {
  const es = lang === 'es';
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const status = productStatus(p, today);
  const saveFailed = es ? 'No se pudo guardar. Comprueba tu conexión e inténtalo de nuevo.' : 'Could not save. Check your connection and try again.';

  const patch = async (change: Partial<SkinProduct>) => {
    setError('');
    const ok = await skin.patchProduct(p.id, change);
    if (!ok) setError(saveFailed);
    return ok;
  };
  const togglePause = async () => {
    const before = p.paused_at;
    if (!(await patch({ paused_at: before ? null : today }))) return;
    onClose();
    notify(`${productLabel(p)}: ${before ? (es ? 'reanudado' : 'resumed') : (es ? 'en pausa' : 'paused')}`, () => skin.patchProduct(p.id, { paused_at: before }));
  };
  const buyAgain = async () => {
    setBusy(true); setError('');
    const failed = es ? 'No se pudo añadir a Compras. Revisa tu conexión.' : 'Could not add to Shopping. Check your connection.';
    try {
      const { syncState } = await addManualShoppingItem(buildRestockShoppingInput(p, weekStartOf()));
      if (syncState === 'error') { setError(failed); return; }
      onClose();
      notify(syncState === 'pending'
        ? (es ? `«${p.title}» guardado en Compras (privado, pendiente de subir).` : `“${p.title}” saved to Shopping (private, pending sync).`)
        : (es ? `«${p.title}» añadido a Compras en Cuidado personal (privado).` : `“${p.title}” added to Shopping under Personal care (private).`));
    } catch { setError(failed); }
    finally { setBusy(false); }
  };
  const remove = async () => {
    setBusy(true); setError('');
    const ok = await skin.deleteProduct(p.id);
    setBusy(false);
    if (!ok) { setError(es ? 'No se pudo eliminar. Comprueba tu conexión e inténtalo de nuevo.' : 'Could not delete. Check your connection and try again.'); return; }
    onClose();
    notify(es ? `${productLabel(p)} eliminado` : `${productLabel(p)} deleted`);
  };

  const facts = [
    PRODUCT_CATEGORIES[p.category][lang],
    timesLabel(p.routine_times, lang),
    frequencyLabel(p.frequency, lang),
    p.zones.map((z) => SKIN_ZONES[z][lang]).join(', ') || (es ? 'Sin zona' : 'No area'),
    p.brand?.trim() ?? '',
  ].filter(Boolean);
  const dates = [
    p.entry_date && `${es ? 'uso desde el' : 'used since'} ${shortDate(p.entry_date, lang)}`,
    p.opened_at && `${es ? 'abierto el' : 'opened'} ${shortDate(p.opened_at, lang)}`,
    p.expires_at && `${p.expires_at < today ? (es ? 'caducó el' : 'expired') : (es ? 'caduca el' : 'expires')} ${shortDate(p.expires_at, lang)}`,
    p.paused_at && `${es ? 'en pausa desde el' : 'paused since'} ${shortDate(p.paused_at, lang)}`,
    p.end_date && `${es ? 'hasta el' : 'until'} ${shortDate(p.end_date, lang)}`,
  ].filter(Boolean).join(', ') || (es ? 'sin fecha de inicio' : 'no start date');

  const action = (icon: string, text: string, tone: Tone, run: () => void) => (
    <button type="button" disabled={busy} onClick={run} style={toneVars(tone)}
      className="flex flex-col items-center gap-1.5 rounded-2xl py-1.5 text-center text-xs font-medium leading-tight text-foreground cursor-pointer disabled:opacity-50 hover:bg-secondary transition-colors">
      <span className="grid size-12 place-items-center rounded-full bg-[var(--c1)] text-[var(--ct)]"><Icon name={icon} size={22} /></span>{text}
    </button>
  );

  return (
    <Dialog onClose={onClose} title={productLabel(p)} size="md" bodyClassName="flex flex-col gap-5">
      <div style={categoryVars(p.category)} className="grid grid-cols-[96px_minmax(0,1fr)] min-[420px]:grid-cols-[130px_minmax(0,1fr)] items-end gap-4 rounded-3xl bg-[var(--c1)] px-4 pt-4">
        <Bottle product={p} className="h-[150px] min-[420px]:h-[190px] mx-auto" />
        <div className="self-center pb-4">
          <p id="amount-left" className="mb-2 text-sm font-semibold text-foreground">{es ? '¿Cuánto queda?' : 'How much is left?'}</p>
          <div role="group" aria-labelledby="amount-left" className="grid grid-cols-2 gap-1.5">
            {REMAINING_KEYS.map((lvl) => {
              const on = p.remaining_amount === lvl;
              return (
                <button key={lvl} type="button" aria-pressed={on} onClick={() => void patch({ remaining_amount: on ? '' : lvl })}
                  className={`min-h-11 rounded-2xl px-1 text-sm cursor-pointer transition-colors ${on ? 'bg-foreground text-background font-semibold' : 'bg-card text-foreground font-medium hover:bg-segmented'}`}>{REMAINING_LEVELS[lvl][lang]}</button>
              );
            })}
          </div>
        </div>
      </div>

      <div className="flex flex-col gap-2">
        <div className="flex flex-wrap gap-1.5">
          <span className={`${tag} ${status === 'active' ? 'bg-verde-soft-alt text-verde-ink' : 'bg-durazno-soft text-durazno-ink'}`}>{statusText(p, today, lang)}</span>
          {facts.map((f) => <span key={f} className={`${tag} !whitespace-normal bg-secondary text-muted-foreground`}>{f}</span>)}
        </div>
        <p className="text-sm text-muted-foreground"><span className="inline-block first-letter:uppercase">{dates}.</span></p>
        {p.details && <p className="text-sm text-foreground whitespace-pre-wrap [overflow-wrap:anywhere]">{p.details}</p>}
      </div>

      <div>
        <p className="text-sm font-semibold text-foreground">{es ? '¿Te gusta?' : 'Do you like it?'}</p>
        <Stars lang={lang} value={p.rating ?? null} onChange={(v) => void patch({ rating: v })} />
      </div>

      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      {confirming ? (
        <div className="flex flex-wrap items-center gap-2 rounded-3xl bg-rosa-soft p-3.5">
          <p className="flex-[1_1_160px] text-sm font-medium text-foreground">{es ? '¿Eliminar este producto?' : 'Delete this product?'}</p>
          <button type="button" disabled={busy} onClick={() => void remove()} className={primaryBtn}>{busy ? (es ? 'Eliminando…' : 'Deleting…') : (es ? 'Eliminar' : 'Delete')}</button>
          <button type="button" onClick={() => setConfirming(false)} className={`${softBtn} !bg-card`}>{es ? 'Cancelar' : 'Cancel'}</button>
        </div>
      ) : (
        <div className="grid auto-cols-fr grid-flow-col gap-1.5">
          {action('add_shopping_cart', es ? 'Volver a comprar' : 'Buy again', 'verde', () => void buyAgain())}
          {status !== 'ended' && action(p.paused_at ? 'play_arrow' : 'pause', p.paused_at ? (es ? 'Reanudar' : 'Resume') : (es ? 'Pausar' : 'Pause'), 'durazno', () => void togglePause())}
          {action('edit', es ? 'Editar' : 'Edit', 'lila', onEdit)}
          {action('delete', es ? 'Eliminar' : 'Delete', 'rosa', () => setConfirming(true))}
        </div>
      )}
    </Dialog>
  );
}
