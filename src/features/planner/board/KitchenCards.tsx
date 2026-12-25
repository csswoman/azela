'use client';

import Link from 'next/link';
import React, { useState } from 'react';
import { Dialog } from '@/components/ui/Dialog';
import { Icon } from '@/components/ui/Icon';
import { RoundPhoto } from '@/components/ui/RoundPhoto';
import { card, field, linkBtn, primaryBtn, softBtn } from '@/components/ui/classes';
import { computeWeeklyBudgetSummary, groupBatchCooking } from '@/lib/nutrition/realLife';
import { foodImageFor } from '@/lib/planner/foodImage';
import { isExpiredDate, isExpiringInWindow } from '@/lib/planner/pantry';
import { parseISODate } from '@/lib/planner/week';
import { saveGroceryPrice, saveHouseholdSettings, updatePantryItem, type PantryItem } from '@/services/plannerService';
import type { Planner } from '../usePlanner';
import { SlotPhoto } from './look';

type T = Planner['t'];

const Head: React.FC<{ id: string; title: string; detail: string; icon: string; soft: string; ink: string }> = ({ id, title, detail, icon, soft, ink }) => (
  <div className="flex items-start justify-between gap-3">
    <div className="min-w-0">
      <h2 id={id} className="text-xl font-semibold leading-tight tracking-[-0.02em] text-foreground">{title}</h2>
      <p className="mt-0.5 text-sm text-muted-foreground text-pretty tabular-nums">{detail}</p>
    </div>
    <span aria-hidden className={`grid size-11 shrink-0 place-items-center rounded-full ${soft} ${ink}`}><Icon name={icon} size={20} /></span>
  </div>
);

const expiryText = (date: string | null | undefined, today: string, t: T): string => {
  if (!date) return t('Sin fecha', 'No date');
  const n = Math.round((parseISODate(date).getTime() - parseISODate(today).getTime()) / 86400000);
  if (n < 0) return t('Ya venció', 'Expired');
  if (n === 0) return t('Caduca hoy', 'Expires today');
  if (n === 1) return t('Caduca mañana', 'Expires tomorrow');
  return t(`Caduca en ${n} días`, `Expires in ${n} days`);
};

const parseAmount = (raw: string): number | null | undefined => {
  if (!raw.trim()) return null;
  const n = Number(raw.replace(',', '.'));
  return Number.isFinite(n) && n >= 0 ? n : undefined;
};

const BudgetDialog: React.FC<{ p: Planner; onClose: () => void }> = ({ p, onClose }) => {
  const t = p.t;
  const { currency, weeklyBudget } = p.settings;
  const [draft, setDraft] = useState(weeklyBudget != null ? String(weeklyBudget) : '');
  const [problem, setProblem] = useState<string | null>(null);
  const sum = computeWeeklyBudgetSummary(p.grocery, p.prices, weeklyBudget);

  const saveBudget = async () => {
    const amount = parseAmount(draft);
    if (amount === undefined) return setProblem(t('Escribe un importe válido.', 'Enter a valid amount.'));
    setProblem(null);
    if (amount === weeklyBudget) return;
    try { p.setSettings(await saveHouseholdSettings({ weeklyBudget: amount })); } catch { setProblem(t('No se pudo guardar el presupuesto.', 'Could not save the budget.')); }
  };
  const savePrice = async (key: string, raw: string) => {
    const price = parseAmount(raw);
    if (price === undefined || price === (p.prices[key] ?? null)) return;
    const next = { ...p.prices };
    if (price == null) delete next[key]; else next[key] = price;
    p.setPrices(next);
    try { await saveGroceryPrice(key, price); setProblem(null); } catch { p.setPrices(p.prices); setProblem(t('No se pudo guardar el precio.', 'Could not save the price.')); }
  };

  return (
    <Dialog title={t('Presupuesto de la semana', 'Weekly budget')} onClose={onClose}
      footer={<button type="button" onClick={onClose} className={`${primaryBtn} w-full`}>{t('Listo', 'Done')}</button>}>
      <label className="flex flex-col gap-1.5 text-sm font-semibold text-foreground">
        {t(`Cuánto quieres gastar, en ${currency}`, `How much you want to spend, in ${currency}`)}
        <input inputMode="decimal" value={draft} onChange={(e) => setDraft(e.target.value)} onBlur={() => void saveBudget()} placeholder="0.00" className={`${field} font-normal tabular-nums`} />
      </label>
      <p className={`text-sm tabular-nums ${sum.overBudget ? 'font-semibold text-durazno-ink' : 'text-foreground'}`}>
        {t(`Llevas ${sum.total.toFixed(2)} ${currency} anotados`, `${sum.total.toFixed(2)} ${currency} noted so far`)}
        {sum.remaining != null && (sum.remaining >= 0 ? t(`, quedan ${sum.remaining.toFixed(2)}`, `, ${sum.remaining.toFixed(2)} left`) : t(`, ${Math.abs(sum.remaining).toFixed(2)} por encima`, `, ${Math.abs(sum.remaining).toFixed(2)} over`))}.
        {sum.missingPriceCount > 0 && ` ${t(`${sum.missingPriceCount} sin precio.`, `${sum.missingPriceCount} without a price.`)}`}
      </p>
      {problem && <p role="alert" className="text-sm text-destructive">{problem}</p>}
      {p.grocery.length === 0
        ? <p className="py-4 text-center text-sm text-muted-foreground">{t('Planea comidas y aquí podrás anotar cuánto cuesta cada cosa.', 'Plan meals and you can note what each thing costs here.')}</p>
        : (
          <ul className="flex flex-col gap-2">
            {p.grocery.map((item) => (
              <li key={item.key} className="flex items-center gap-3">
                <RoundPhoto src={foodImageFor(item.label)} icon="plant" className="size-11" iconSize={18} />
                <span className="min-w-0 flex-1 text-sm font-medium text-foreground">{item.label}</span>
                <input inputMode="decimal" defaultValue={p.prices[item.key] ?? ''} onBlur={(e) => void savePrice(item.key, e.target.value)} placeholder={currency}
                  aria-label={t(`Precio de ${item.label}`, `Price of ${item.label}`)} className={`${field} !w-28 shrink-0 text-right tabular-nums`} />
              </li>
            ))}
          </ul>
        )}
    </Dialog>
  );
};

const ExpiryDialog: React.FC<{ p: Planner; onClose: () => void }> = ({ p, onClose }) => {
  const t = p.t;
  const [problem, setProblem] = useState<string | null>(null);
  const change = async (item: PantryItem, value: string) => {
    const expiresAt = value || null;
    p.setPantry((list) => list.map((x) => (x.id === item.id ? { ...x, expiresAt } : x)));
    try { await updatePantryItem(item.id, { expiresAt }); setProblem(null); } catch {
      p.setPantry((list) => list.map((x) => (x.id === item.id ? { ...x, expiresAt: item.expiresAt } : x)));
      setProblem(t('No se pudo guardar la caducidad.', 'Could not save the expiry date.'));
    }
  };
  return (
    <Dialog title={t('Fechas de caducidad', 'Expiry dates')} onClose={onClose}
      footer={<button type="button" onClick={onClose} className={`${primaryBtn} w-full`}>{t('Listo', 'Done')}</button>}>
      {problem && <p role="alert" className="text-sm text-destructive">{problem}</p>}
      <ul className="flex flex-col gap-3">
        {p.pantry.map((item) => {
          const inStock = item.stockStatus !== 'out';
          const warn = inStock && (isExpiredDate(item.expiresAt, p.today) || isExpiringInWindow(item.expiresAt, p.today));
          return (
            <li key={item.id} className="flex flex-wrap items-center gap-3">
              <RoundPhoto src={foodImageFor(item.name)} icon="plant" className="size-12" />
              <span className="min-w-28 flex-1">
                <span className="block font-medium leading-tight text-foreground">{item.name}</span>
                <span className={`block text-sm ${warn ? 'font-medium text-durazno-ink' : 'text-muted-foreground'}`}>{inStock ? expiryText(item.expiresAt, p.today, t) : t('Agotado', 'Out of stock')}</span>
              </span>
              <input type="date" value={item.expiresAt ?? ''} onChange={(e) => void change(item, e.target.value)} aria-label={t(`Caducidad de ${item.name}`, `Expiry date of ${item.name}`)} className={`${field} !w-auto`} />
            </li>
          );
        })}
      </ul>
    </Dialog>
  );
};

/** Shopping, kitchen and batch cooking for the week on screen. The full lists live in Nutrition. */
export const KitchenCards: React.FC<{ p: Planner; hideNumbers: boolean; weekStart: string; onUse: (food: string) => void; onBatches: () => void }> = ({ p, hideNumbers, weekStart, onUse, onBatches }) => {
  const t = p.t;
  const [open, setOpen] = useState<'budget' | 'expiry' | null>(null);
  const [saving, setSaving] = useState(false);
  const people = p.settings.defaultServings;
  const toBuy = p.grocery.filter((g) => !p.checked.has(g.key));
  const photos = toBuy.map((g) => ({ label: g.label, src: foodImageFor(g.label) })).filter((g) => g.src).slice(0, 5);
  const budget = computeWeeklyBudgetSummary(p.grocery, p.prices, p.settings.weeklyBudget);
  const dated = p.pantry.filter((x) => x.stockStatus !== 'out' && x.expiresAt).sort((a, b) => (a.expiresAt! < b.expiresAt! ? -1 : 1));
  const soon = [...dated.filter((x) => !isExpiredDate(x.expiresAt, p.today)), ...dated.filter((x) => isExpiredDate(x.expiresAt, p.today))].slice(0, 2);
  const groups = groupBatchCooking(p.meals);

  const setPeople = async (n: number) => {
    const before = p.settings;
    p.setSettings({ ...before, defaultServings: n });
    setSaving(true);
    try { p.setSettings(await saveHouseholdSettings({ defaultServings: n })); } catch {
      p.setSettings(before);
      p.setToast({ text: t('No se pudo guardar el número de personas.', 'Could not save the number of people.') });
    } finally { setSaving(false); }
  };
  const step = 'grid size-11 place-items-center rounded-full text-foreground transition-colors hover:bg-segmented cursor-pointer disabled:cursor-default disabled:opacity-35';

  return (
    <div className="grid items-start gap-4 md:grid-cols-2 xl:grid-cols-3">
      <section aria-labelledby="shop-card" className={`${card} flex flex-col gap-4`}>
        <Head id="shop-card" title={t('Compras de esta semana', 'Shopping for this week')} icon="shopping_cart" soft="bg-rosa-soft" ink="text-vino"
          detail={p.grocery.length === 0 ? t('Se llena sola con las comidas de tu semana', 'It fills itself with the meals of your week')
            : toBuy.length === 0 ? t('Lista completa', 'List complete') : t(`${toBuy.length} por comprar`, `${toBuy.length} left to buy`)} />
        {photos.length > 0 && (
          <div aria-hidden className="flex">
            {photos.map((g, i) => <RoundPhoto key={g.label} src={g.src} className={`size-12 ring-[3px] ring-card ${i ? '-ml-2.5' : ''}`} />)}
            {toBuy.length > photos.length && <span className="-ml-2.5 grid size-12 place-items-center rounded-full bg-secondary text-sm font-semibold text-foreground ring-[3px] ring-card">+{toBuy.length - photos.length}</span>}
          </div>
        )}
        <div className="flex items-center justify-between gap-3">
          <span className="text-[15px] text-foreground">{t('Cocino para', 'I cook for')}</span>
          <div className="flex items-center rounded-full bg-secondary p-0.5">
            <button type="button" disabled={saving || people <= 1} onClick={() => void setPeople(people - 1)} aria-label={t('Menos personas', 'Fewer people')} className={step}><Icon name="remove" size={16} /></button>
            <span aria-live="polite" className="min-w-[5.5rem] text-center text-[15px] font-semibold text-foreground tabular-nums">{people} {people === 1 ? t('persona', 'person') : t('personas', 'people')}</span>
            <button type="button" disabled={saving || people >= 20} onClick={() => void setPeople(people + 1)} aria-label={t('Más personas', 'More people')} className={step}><Icon name="add" size={16} /></button>
          </div>
        </div>
        {!hideNumbers && (
          <div className="flex items-center justify-between gap-3">
            <span className="text-[15px] text-foreground">
              {t('Presupuesto', 'Budget')}
              <span className={`block text-sm tabular-nums ${budget.overBudget ? 'font-medium text-durazno-ink' : 'text-muted-foreground'}`}>
                {p.settings.weeklyBudget == null ? t('Sin definir', 'Not set') : t(`${budget.total.toFixed(2)} de ${p.settings.weeklyBudget} ${p.settings.currency}`, `${budget.total.toFixed(2)} of ${p.settings.weeklyBudget} ${p.settings.currency}`)}
              </span>
            </span>
            <button type="button" onClick={() => setOpen('budget')} className={softBtn}>{p.settings.weeklyBudget == null ? t('Definir', 'Set') : t('Ver precios', 'See prices')}</button>
          </div>
        )}
        <Link href={`/nutrition?tab=shopping&week=${weekStart}`} className={linkBtn}>{t('Abrir la lista de compras', 'Open the shopping list')}<Icon name="chevron_right" size={15} /></Link>
      </section>

      <section aria-labelledby="kitchen-card" className={`${card} flex flex-col gap-4`}>
        <Head id="kitchen-card" title={t('Mi cocina', 'My kitchen')} icon="kitchen" soft="bg-durazno-soft" ink="text-durazno-ink"
          detail={t(`${p.pantryNames.length} ${p.pantryNames.length === 1 ? 'disponible' : 'disponibles'}`, `${p.pantryNames.length} available`)} />
        {soon.map((item) => {
          const expired = isExpiredDate(item.expiresAt, p.today);
          return (
            <div key={item.id} className="flex items-center gap-3">
              <RoundPhoto src={foodImageFor(item.name)} icon="plant" className="size-12" />
              <span className="min-w-0 flex-1 text-[15px] leading-tight text-foreground">
                {item.name}
                <span className={`block text-sm ${expired || isExpiringInWindow(item.expiresAt, p.today) ? 'font-medium text-durazno-ink' : 'text-muted-foreground'}`}>{expiryText(item.expiresAt, p.today, t)}</span>
              </span>
              {!expired && <button type="button" onClick={() => onUse(item.name)} aria-label={t(`Buscar recetas con ${item.name}`, `Find recipes with ${item.name}`)} className={softBtn}>{t('Usar', 'Use')}</button>}
            </div>
          );
        })}
        {soon.length === 0 && (
          <p className="text-sm text-muted-foreground text-pretty">
            {p.pantry.length === 0 ? t('Añade lo que tienes en casa y aquí verás qué conviene usar primero.', 'Add what you have at home and see here what to use first.')
              : t('Anota cuándo caduca lo que tienes y aquí verás qué conviene usar primero.', 'Note when your food expires and see here what to use first.')}
          </p>
        )}
        <div className="flex flex-wrap gap-x-5">
          {p.pantry.length > 0 && <button type="button" onClick={() => setOpen('expiry')} className={linkBtn}>{t('Fechas de caducidad', 'Expiry dates')}</button>}
          <Link href="/nutrition?tab=kitchen" className={linkBtn}>{t('Abrir mi cocina', 'Open my kitchen')}<Icon name="chevron_right" size={15} /></Link>
        </div>
      </section>

      <section aria-labelledby="batch-card" className={`${card} flex flex-col gap-4 md:col-span-2 xl:col-span-1`}>
        <Head id="batch-card" title={t('Lotes y sobras', 'Batches and leftovers')} icon="batch" soft="bg-verde-soft-alt" ink="text-verde-ink" detail={t('Cocina una vez, come varios días', 'Cook once, eat for days')} />
        {groups.length === 0 && <p className="text-sm text-muted-foreground text-pretty">{t('Agrupa las comidas que preparas juntas. Las sobras no se suman a la compra.', 'Group the meals you cook together. Leftovers are not added to your shopping.')}</p>}
        {groups.map((g) => (
          <div key={g.name} className="flex items-center gap-3">
            <span aria-hidden className="flex shrink-0">
              {g.meals.slice(0, 3).map((m, i) => <SlotPhoto key={m.id} src={p.imageOf(m)} slot={m.slot} iconSize={18} className={`size-12 rounded-full ring-[3px] ring-card ${i ? '-ml-5' : ''}`} />)}
            </span>
            <span className="min-w-0 text-[15px] leading-tight text-foreground">
              {g.name}
              <span className="block text-sm text-muted-foreground tabular-nums">
                {t(`${g.meals.length} ${g.meals.length === 1 ? 'comida' : 'comidas'}, ${g.totalServings} ${g.totalServings === 1 ? 'ración' : 'raciones'}`, `${g.meals.length} ${g.meals.length === 1 ? 'meal' : 'meals'}, ${g.totalServings} ${g.totalServings === 1 ? 'serving' : 'servings'}`)}
              </span>
            </span>
          </div>
        ))}
        <button type="button" disabled={p.meals.length === 0} onClick={onBatches} className={`${softBtn} self-start`}>{t('Organizar', 'Organize')}</button>
      </section>

      {open === 'budget' && <BudgetDialog p={p} onClose={() => setOpen(null)} />}
      {open === 'expiry' && <ExpiryDialog p={p} onClose={() => setOpen(null)} />}
    </div>
  );
};
