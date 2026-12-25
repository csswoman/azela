'use client';

import React, { useMemo, useState } from 'react';
import { Dialog } from '@/components/ui/Dialog';
import { Icon } from '@/components/ui/Icon';
import { RoundPhoto } from '@/components/ui/RoundPhoto';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import { field, primaryBtn } from '@/components/ui/classes';
import { FOOD_DATABASE, getFoodImageUrl, getFoodName } from '@/data/nutritionFoods';
import { foodImageFor } from '@/lib/planner/foodImage';
import { PANTRY_LOCATIONS, pantryNameKey, type PantryLocation } from '@/lib/planner/pantry';
import { COMMON_FOODS } from './foods';

export const LOCATION_META: Record<PantryLocation | 'unclassified', { es: string; en: string; icon: string }> = {
  fridge: { es: 'Refri', en: 'Fridge', icon: 'kitchen' },
  freezer: { es: 'Congelador', en: 'Freezer', icon: 'ac_unit' },
  pantry: { es: 'Despensa', en: 'Pantry', icon: 'inventory_2' },
  unclassified: { es: 'Sin clasificar', en: 'Unclassified', icon: 'help_outline' },
};

/** Tap the foods you have at home, then add them all at once. */
export const PickFoodsDialog: React.FC<{
  isEs: boolean;
  /** Names already in the kitchen: they are left out. */
  existing: string[];
  busy: boolean;
  onAdd: (names: string[], location: PantryLocation | null) => void;
  onClose: () => void;
}> = ({ isEs, existing, busy, onAdd, onClose }) => {
  const t = (es: string, en: string) => (isEs ? es : en);
  const [query, setQuery] = useState('');
  const [picked, setPicked] = useState<string[]>([]);
  const [location, setLocation] = useState<PantryLocation | 'auto'>('auto');
  const foods = useMemo(() => {
    const lang = isEs ? 'es' : 'en';
    const have = new Set(existing.map(pantryNameKey));
    const q = pantryNameKey(query);
    const all = new Map<string, { name: string; image: string | null }>();
    for (const f of COMMON_FOODS) all.set(pantryNameKey(f[lang]), { name: f[lang], image: foodImageFor(f[lang]) });
    if (q) {
      for (const f of FOOD_DATABASE) {
        const name = getFoodName(f, lang).replace(/\(.*?\)/g, '').trim();
        const key = pantryNameKey(name);
        if (!all.has(key) && (key.includes(q) || pantryNameKey(f.name).includes(q))) all.set(key, { name, image: getFoodImageUrl(f) });
      }
    }
    return [...all].filter(([key]) => !have.has(key) && (!q || key.includes(q))).map(([, f]) => f).slice(0, 60);
  }, [existing, isEs, query]);
  // Picked foods stay in view when a search would hide them.
  const shown = [...foods, ...picked.filter((name) => !foods.some((f) => f.name === name)).map((name) => ({ name, image: foodImageFor(name) }))];

  return (
    <Dialog
      title={t('Elige lo que tienes en casa', 'Pick what you have at home')}
      size="lg"
      onClose={onClose}
      toolbar={
        <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} className={field}
          placeholder={t('Buscar un alimento', 'Search for a food')} aria-label={t('Buscar un alimento', 'Search for a food')} />
      }
      footer={
        <div className="flex flex-wrap items-center justify-between gap-3">
          <SegmentedControl<PantryLocation | 'auto'> label={t('Dónde guardarlos', 'Where to keep them')} value={location} onChange={setLocation} className="max-sm:w-full"
            options={[{ id: 'auto' as const, label: t('Automático', 'Automatic') }, ...PANTRY_LOCATIONS.map((l) => ({ id: l, label: LOCATION_META[l][isEs ? 'es' : 'en'] }))]} />
          <button type="button" disabled={busy || picked.length === 0} onClick={() => onAdd(picked, location === 'auto' ? null : location)} className={`${primaryBtn} max-sm:w-full`}>
            {busy ? t('Guardando…', 'Saving…') : picked.length > 0 ? t(`Añadir ${picked.length}`, `Add ${picked.length}`) : t('Toca los alimentos', 'Tap the foods')}
          </button>
        </div>
      }
    >
      {shown.length === 0 ? (
        <p className="text-sm text-muted-foreground">{t('No hay alimentos con ese nombre. Ciérralo y escríbelo en «Busca o añade».', 'No foods with that name. Close this and type it in “Search or add”.')}</p>
      ) : (
        <ul className="grid grid-cols-[repeat(auto-fill,minmax(84px,1fr))] gap-x-0.5 gap-y-2">
          {shown.map((f) => {
            const on = picked.includes(f.name);
            return (
              <li key={f.name}>
                <button type="button" aria-pressed={on} onClick={() => setPicked((p) => (on ? p.filter((x) => x !== f.name) : [...p, f.name]))}
                  className="w-full flex flex-col items-center gap-1.5 rounded-[18px] px-0.5 py-1.5 text-center text-[13px] font-medium leading-tight text-foreground hover:bg-secondary transition-colors cursor-pointer">
                  <span className="relative">
                    <RoundPhoto src={f.image} className={`size-[60px] ${on ? 'ring-[3px] ring-rosa ring-offset-[3px] ring-offset-card' : ''}`} />
                    {on && <span className="absolute -right-1.5 -bottom-1.5 size-6 rounded-full grid place-items-center bg-primary text-primary-foreground"><Icon name="check" size={14} /></span>}
                  </span>
                  {f.name}
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </Dialog>
  );
};
