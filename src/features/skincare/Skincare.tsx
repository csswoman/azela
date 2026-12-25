'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useLanguage } from '@/i18n/LanguageContext';
import { useHabits } from '@/hooks/useHabits';
import { useHabitActivitySources } from '@/hooks/useHabitActivitySources';
import { AccountScope } from '@/components/AccountScope';
import HabitDialog from '@/components/habits/HabitDialog';
import { Icon } from '@/components/ui/Icon';
import { InfoTooltip } from '@/components/ui/InfoTooltip';
import { productLabel, type RoutineTime } from '@/lib/skincare/skincare';
import type { Habit } from '@/types';
import CareZones from './CareZones';
import ChangesTab from './ChangesTab';
import ProductDetail from './ProductDetail';
import ProductForm from './ProductForm';
import ProductsPanel from './ProductsPanel';
import RoutineShelf from './RoutineShelf';
import SkinNotesCard from './SkinNotesCard';
import TodayHabits from './TodayHabits';
import { useQuickHabitLog } from './useQuickHabitLog';
import { useRoutineLog } from './useRoutineLog';
import { useSkincare } from './useSkincare';
import { softBtn, useToast, type Lang } from './ui';

const TABS = [
  { id: 'today', icon: 'wb_sunny', es: 'Hoy', en: 'Today' },
  { id: 'products', icon: 'hand_soap', es: 'Productos', en: 'Products' },
  { id: 'changes', icon: 'compare', es: 'Cambios', en: 'Changes' },
] as const;
type Tab = (typeof TABS)[number]['id'];

/** Links from other views point at a tab or at a section inside it. */
const HASHES: Record<string, { tab: Tab; section?: string }> = {
  '#today': { tab: 'today' },
  '#habits': { tab: 'today', section: 'habits' },
  '#products': { tab: 'products' },
  '#changes': { tab: 'changes' },
  '#skin-photos': { tab: 'changes', section: 'skin-photos' },
};

function SkincareContent({ lang, userId, onTab }: { lang: Lang; userId: string | null; onTab: () => void }) {
  const es = lang === 'es';
  const habits = useHabits();
  const { today } = habits;
  const derivedSources = useHabitActivitySources(userId, today);
  const skin = useSkincare(userId);
  const { notify, toast } = useToast(lang);
  const quick = useQuickHabitLog(habits, () => notify(es ? 'No se pudo guardar. Inténtalo de nuevo.' : 'Could not save. Try again.'));
  const shared = { lang, habits, quick, products: skin.products, notify };
  const routines = {
    morning: useRoutineLog({ ...shared, time: 'morning' }),
    evening: useRoutineLog({ ...shared, time: 'evening' }),
  };

  const [tab, setTab] = useState<Tab>('today');
  const [time, setTime] = useState<RoutineTime>(() => (new Date().getHours() >= 15 ? 'evening' : 'morning'));
  const [habitDialog, setHabitDialog] = useState<Habit | 'new' | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);
  const [form, setForm] = useState<{ id: string | null; time?: RoutineTime } | null>(null);
  const opened = skin.products.find((p) => p.id === openId) ?? null;
  const edited = form?.id ? skin.products.find((p) => p.id === form.id) ?? null : null;

  // Links such as /skincare?add=habit open the dialog straight away.
  useEffect(() => {
    if (!userId) return;
    const url = new URL(window.location.href);
    if (url.searchParams.get('add') !== 'habit') return;
    setHabitDialog('new');
    url.searchParams.delete('add');
    window.history.replaceState(window.history.state, '', url.pathname + url.search + url.hash);
  }, [userId]);

  useEffect(() => {
    const follow = () => {
      const target = HASHES[window.location.hash];
      if (!target) return;
      setTab(target.tab);
      const section = target.section;
      if (section) requestAnimationFrame(() => document.getElementById(section)?.scrollIntoView({ block: 'start' }));
    };
    follow();
    window.addEventListener('hashchange', follow);
    return () => window.removeEventListener('hashchange', follow);
  }, []);

  const goTab = (next: Tab) => {
    setTab(next);
    window.history.replaceState(window.history.state, '', `${window.location.pathname}${window.location.search}${next === 'today' ? '' : `#${next}`}`);
    onTab();
  };
  const onTabKey = (e: React.KeyboardEvent) => {
    const step = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
    if (!step) return;
    e.preventDefault();
    const next = TABS[(TABS.findIndex((t) => t.id === tab) + step + TABS.length) % TABS.length].id;
    goTab(next);
    document.getElementById(`skin-tab-${next}`)?.focus();
  };

  const heading = <h1 className="text-xl min-[390px]:text-2xl sm:text-3xl font-semibold tracking-tight text-foreground">{es ? 'Hábitos y piel' : 'Habits & skin'}</h1>;

  if (!userId) {
    return (
      <>
        {heading}
        <p className="text-sm text-muted-foreground">{es ? 'Inicia sesión para guardar tus hábitos, rutina, productos y fotos de piel.' : 'Sign in to save your habits, skin routine, products and photos.'}</p>
      </>
    );
  }

  const panel = (id: Tab, className: string) => ({
    role: 'tabpanel', id: `skin-panel-${id}`, 'aria-labelledby': `skin-tab-${id}`,
    className: tab === id ? `${className} tab-panel-in` : 'hidden',
  });

  return (
    <>
      <header className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 xl:grid-cols-[1fr_auto_1fr] xl:gap-6">
        <div className="flex min-w-0 items-center gap-1.5">
          {heading}
          <InfoTooltip label={es ? 'Sobre esta página' : 'About this page'}>
            <p>{es ? 'Organiza tus pasos de mañana y noche, registra desde cuándo usas cada producto y compara fotos de la misma zona. No diagnostica ni recomienda activos o dosis.' : 'Organise your morning and evening steps, record when you started each product and compare photos of the same area. It does not diagnose or recommend ingredients or doses.'}</p>
          </InfoTooltip>
        </div>
        <div role="tablist" aria-label={es ? 'Secciones de hábitos y piel' : 'Habits and skin sections'} onKeyDown={onTabKey}
          className="col-span-2 row-start-2 flex gap-1 rounded-full bg-card p-1.5 sm:justify-self-start xl:col-span-1 xl:col-start-2 xl:row-start-1">
          {TABS.map((t) => (
            <button key={t.id} type="button" role="tab" id={`skin-tab-${t.id}`} aria-selected={tab === t.id} aria-controls={`skin-panel-${t.id}`} tabIndex={tab === t.id ? 0 : -1} onClick={() => goTab(t.id)}
              className={`max-sm:flex-1 inline-flex items-center justify-center gap-2 min-h-11 px-3 sm:px-5 rounded-full text-sm font-semibold whitespace-nowrap transition-colors cursor-pointer ${tab === t.id ? 'bg-foreground text-background' : 'text-muted-foreground hover:text-foreground'}`}>
              <Icon name={t.icon} size={18} className="max-sm:hidden" />{t[lang]}
            </button>
          ))}
        </div>
        <span className="col-start-2 row-start-1 inline-flex min-h-10 items-center gap-2 justify-self-end rounded-full bg-card px-3 sm:px-4 text-sm font-semibold text-foreground whitespace-nowrap xl:col-start-3">
          <Icon name="lock" size={16} />{es ? 'Solo tú lo ves' : 'Only you see it'}
        </span>
      </header>

      {skin.error && (
        <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-3xl bg-rosa-soft px-5 py-3">
          <p className="text-sm text-vino">{es ? 'No se pudo cargar o guardar. Comprueba tu conexión e inténtalo de nuevo.' : 'Could not load or save. Check your connection and try again.'}</p>
          <button type="button" onClick={() => void skin.reload()} className={`${softBtn} !bg-card`}>{es ? 'Reintentar' : 'Retry'}</button>
        </div>
      )}

      {/* Panels stay mounted: notes keep autosaving and nothing is loaded twice when switching. */}
      <div {...panel('today', 'grid gap-4 sm:gap-5 xl:grid-cols-12')}>
        <div className="min-w-0 grid xl:col-span-8">
          <RoutineShelf lang={lang} time={time} onTime={setTime} routines={routines} habits={habits} skin={skin} notify={notify} onNewProduct={(t) => setForm({ id: null, time: t })} />
        </div>
        <div className="min-w-0 xl:col-span-4"><SkinNotesCard lang={lang} caredZones={skin.zones} /></div>
        <div className="min-w-0 xl:col-span-12">
          <TodayHabits lang={lang} habits={habits} quick={quick} routines={routines} derivedSources={derivedSources} onEdit={setHabitDialog} onAdd={() => setHabitDialog('new')} />
        </div>
      </div>
      <div {...panel('products', 'grid items-start gap-4 sm:gap-5 xl:grid-cols-12')}>
        <div className="min-w-0 xl:col-span-8"><ProductsPanel lang={lang} today={today} skin={skin} notify={notify} onOpen={(p) => setOpenId(p.id)} onNew={() => setForm({ id: null })} /></div>
        <div className="min-w-0 xl:col-span-4"><CareZones lang={lang} today={today} skin={skin} /></div>
      </div>
      <div {...panel('changes', 'block')}>
        <ChangesTab lang={lang} today={today} userId={userId} products={skin.products} notify={notify} />
      </div>

      {opened && !form && (
        <ProductDetail key={opened.id} lang={lang} today={today} product={opened} skin={skin} notify={notify} onClose={() => setOpenId(null)} onEdit={() => setForm({ id: opened.id })} />
      )}
      {form && (!form.id || edited) && (
        <ProductForm key={form.id ?? 'new'} lang={lang} today={today} product={edited} time={form.time}
          onClose={() => { setForm(null); setOpenId(null); }}
          onSave={async (input) => {
            const ok = await skin.saveProduct(input, form.id ?? undefined);
            if (ok) notify(`${productLabel(input)}${form.id ? (es ? ': cambios guardados' : ': changes saved') : (es ? ' añadido' : ' added')}`);
            return ok;
          }} />
      )}
      {habitDialog && (
        <HabitDialog
          lang={lang}
          habit={habitDialog === 'new' ? null : habitDialog}
          existingNames={habits.habits.map((h) => h.name)}
          onCreate={habits.addHabit}
          onUpdate={habits.updateHabit}
          onPause={habits.pauseHabit}
          onResume={habits.resumeHabit}
          onArchive={habits.archiveHabit}
          onAdd={habits.addCustomHabit}
          onClose={() => setHabitDialog(null)}
        />
      )}
      {toast}
    </>
  );
}

export default function Skincare() {
  const { language } = useLanguage();
  const lang: Lang = language === 'es' ? 'es' : 'en';
  const scroller = useRef<HTMLDivElement>(null);
  const toTop = useCallback(() => scroller.current?.scrollTo({ top: 0 }), []);
  return (
    <div ref={scroller} className="flex-1 overflow-y-auto h-full relative scrollbar-hide">
      <div className="w-full max-w-page mx-auto px-4 sm:px-6 lg:px-8 py-4 sm:py-8 flex flex-col gap-4 sm:gap-6 pb-32">
        <AccountScope>{(userId) => <SkincareContent lang={lang} userId={userId} onTab={toTop} />}</AccountScope>
      </div>
    </div>
  );
}
