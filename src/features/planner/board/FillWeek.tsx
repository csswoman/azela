'use client';

import React, { useState } from 'react';
import { Dialog } from '@/components/ui/Dialog';
import { Icon } from '@/components/ui/Icon';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import { primaryBtn, softPill } from '@/components/ui/classes';
import type { LibraryRecipe } from '@/types/recipes';
import type { Planner } from '../usePlanner';
import type { DayInfo } from './dayInfo';
import { OptionRow, SlotPhoto } from './look';

export type FillWay = 'ai' | 'recipes' | 'repeat' | 'menu';

const WAYS: { id: FillWay; icon: string; soft: string; ink: string; es: [string, string]; en: [string, string] }[] = [
  { id: 'ai', icon: 'auto_awesome', soft: 'bg-rosa-soft', ink: 'text-vino', es: ['Que la IA la arme', 'Con tus gustos y lo que tienes en casa.'], en: ['Let the AI build it', 'With your tastes and what you have at home.'] },
  { id: 'recipes', icon: 'menu_book', soft: 'bg-durazno-soft', ink: 'text-durazno-ink', es: ['Con mis recetas', 'Elige entre tus recetas, sin repetir.'], en: ['With my recipes', 'Picks from your recipes, without repeating.'] },
  { id: 'repeat', icon: 'history', soft: 'bg-lila-soft', ink: 'text-lila-ink', es: ['Repetir la semana pasada', 'Copia lo mismo a los espacios vacíos.'], en: ['Repeat last week', 'Copies the same into the empty slots.'] },
  { id: 'menu', icon: 'bookmark', soft: 'bg-verde-soft-alt', ink: 'text-verde-ink', es: ['Usar un menú guardado', 'Una semana que te gustó, otra vez.'], en: ['Use a saved menu', 'A week you liked, again.'] },
];

/** Ways to start an empty week, each with a few of her recipes as a taste of it. */
export const EmptyWeek: React.FC<{ p: Planner; isEs: boolean; onWay: (way: FillWay) => void }> = ({ p, isEs, onWay }) => {
  const t = p.t;
  const pictures = p.recipes.filter((r): r is LibraryRecipe & { imageUrl: string } => !!r.imageUrl);
  const fan = (way: number) => [0, 1, 2].map((i) => pictures[((way * 3 + i) * 17 + 5) % Math.max(1, pictures.length)]).filter(Boolean);
  return (
    <section aria-labelledby="empty-week" className="rounded-[32px] bg-rosa-soft px-4 py-6 sm:p-7">
      <h2 id="empty-week" className="text-[26px] font-semibold leading-tight tracking-[-0.03em] text-foreground text-balance">
        {p.days[6] < p.today ? t('Esta semana quedó sin plan', 'This week had no plan') : t('¿Cómo quieres armar esta semana?', 'How do you want to build this week?')}
      </h2>
      <p className="mt-1.5 max-w-[60ch] text-[15px] text-muted-foreground text-pretty">
        {t('Elige un punto de partida y después cambia lo que quieras. También puedes tocar cualquier día y empezar por una sola comida.', 'Pick a starting point and change whatever you like later. You can also tap any day and start with a single meal.')}
      </p>
      <div className="mt-5 grid gap-2.5 md:grid-cols-2">
        {WAYS.map((w, i) => {
          const [title, detail] = w[isEs ? 'es' : 'en'];
          return (
            <button key={w.id} type="button" disabled={p.busy} onClick={() => onWay(w.id)}
              className="grid grid-cols-[104px_minmax(0,1fr)] items-center gap-3.5 rounded-[26px] bg-card p-3 pr-4 text-left transition-colors hover:bg-segmented cursor-pointer disabled:opacity-60">
              <span aria-hidden className="flex justify-center">
                {pictures.length >= 3
                  ? fan(i).map((r, n) => <SlotPhoto key={n} src={r.imageUrl} slot="lunch" className={`size-[50px] rounded-full ring-[3px] ring-card ${n ? '-ml-5' : ''}`} />)
                  : <span className={`grid size-[50px] place-items-center rounded-full ${w.soft} ${w.ink}`}><Icon name={w.icon} size={22} /></span>}
              </span>
              <span>
                <span className="block font-semibold leading-tight text-foreground">{title}</span>
                <span className="mt-0.5 block text-sm leading-snug text-muted-foreground">{detail}</span>
              </span>
            </button>
          );
        })}
      </div>
    </section>
  );
};

/** One place to fill the week, or a single day, in any of the four ways. */
export const FillWeekDialog: React.FC<{
  p: Planner; isEs: boolean;
  /** Fill only this day. */
  day?: DayInfo;
  initialWay?: FillWay; onMenus: () => void; onClose: () => void;
}> = ({ p, isEs, day, initialWay = 'ai', onMenus, onClose }) => {
  const t = p.t;
  const [way, setWay] = useState<FillWay>(initialWay);
  const [meals, setMeals] = useState(true);
  const [workouts, setWorkouts] = useState(true);
  const [reach, setReach] = useState<'empty' | 'all'>('empty');
  const ways = day ? WAYS.filter((w) => w.id === 'ai' || w.id === 'recipes') : WAYS;
  const scope = way === 'ai' ? { meals, workouts, onlyEmpty: reach === 'empty', day: day?.iso } : { meals: true, workouts: false, onlyEmpty: true, day: day?.iso };
  const n = p.fillTargets(scope).length;
  const counted = way === 'ai' || way === 'recipes';

  const go = () => {
    if (way === 'menu') return onMenus();
    onClose();
    if (way === 'ai') void p.fillWithAi(scope);
    else if (way === 'recipes') void p.fillWithRecipes(day?.iso);
    else void p.repeatLastWeek();
  };

  return (
    <Dialog title={day ? t(`Llenar el ${day.label}`, `Fill ${day.label}`) : t('Llenar mi semana', 'Fill my week')} onClose={onClose} size="md" bodyClassName="flex flex-col gap-5"
      footer={
        <button type="button" onClick={go} disabled={p.busy || (counted && n === 0)} className={`${primaryBtn} min-h-[52px] w-full`}>
          {way === 'menu' ? t('Elegir un menú', 'Choose a menu')
            : way === 'repeat' ? t('Copiar la semana pasada', 'Copy last week')
            : n === 0 ? (way === 'ai' && !meals && !workouts ? t('Elige qué llenar', 'Choose what to fill') : t('No hay espacios vacíos', 'There are no empty slots'))
            : t(`Llenar ${n} ${n === 1 ? 'espacio' : 'espacios'}`, `Fill ${n} ${n === 1 ? 'slot' : 'slots'}`)}
        </button>
      }>
      <div className="flex flex-col gap-2">
        {ways.map((w) => {
          const [title, detail] = w[isEs ? 'es' : 'en'];
          return <OptionRow key={w.id} icon={w.icon} soft={w.soft} ink={w.ink} title={title} detail={detail} selected={way === w.id} onClick={() => setWay(w.id)} />;
        })}
      </div>
      {way === 'ai' && (
        <section className="flex flex-col items-start gap-3">
          <h3 className="font-semibold text-foreground">{t('¿Qué lleno?', 'What should it fill?')}</h3>
          <div className="flex flex-wrap gap-2">
            <button type="button" aria-pressed={meals} onClick={() => setMeals(!meals)} className={softPill(meals)}><Icon name={meals ? 'check' : 'restaurant'} size={17} />{t('Comidas', 'Meals')}</button>
            <button type="button" aria-pressed={workouts} onClick={() => setWorkouts(!workouts)} className={softPill(workouts)}><Icon name={workouts ? 'check' : 'fitness_center'} size={17} />{t('Entrenos', 'Workouts')}</button>
          </div>
          <SegmentedControl<'empty' | 'all'> label={t('Alcance', 'Reach')} value={reach} onChange={setReach}
            options={[{ id: 'empty', label: t('Solo lo vacío', 'Only empty slots') }, { id: 'all', label: day ? t('Todo el día', 'The whole day') : t('Toda la semana', 'The whole week') }]} />
          {reach === 'all' && <p className="text-sm text-muted-foreground">{t('Reemplaza también lo que ya planeaste. Lo que ya hiciste no se toca.', 'It also replaces what you already planned. What you already did stays.')}</p>}
        </section>
      )}
    </Dialog>
  );
};
