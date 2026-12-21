'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { Icon } from '@/components/ui/Icon';
import { useLanguage } from '@/i18n/LanguageContext';
import { useDisplayPrefs } from '@/hooks/useDisplayPrefs';
import { speciesNames, type Layout } from '@/lib/garden/state';
import { toISODate, parseISODate } from '@/lib/planner/week';
import { indices, palette, plants, shiftMonth } from '@/lib/garden/growth';
import { evaluateGardenRecognitions } from '@/lib/garden/recognitions';
import { readPhase7Extensions, savePhase7Extensions } from '@/lib/phase7/extensions';
import { readContinuityState } from '@/lib/pmos/visitContinuity';
import { readDiscoveryStates } from '@/lib/pmos/discoveryActions';
import { readDifficultDayState } from '@/lib/today/difficultDayMode';
import { Plant, Landscape } from './GardenArt';
import { useGarden } from './useGarden';
import s from './Garden.module.css';

export default function GardenView({ user }: { user: string }) {
  const es = useLanguage().language === 'es';
  const { hideNumbers } = useDisplayPrefs();
  const t = (a: string, b: string) => (es ? a : b);
  const [clock, setClock] = useState(() => new Date());
  const today = toISODate(clock);
  const current = today.slice(0, 7);
  const [past, setPast] = useState<string>();
  const month = past && past < current ? past : current;
  const live = month === current;
  const { result, returned, reflect, reflected, storageWarning, pending, layout, saveLayout, reload } =
    useGarden(user, month, today);
  const [selected, select] = useState(layout.order[0]);
  const focus = layout.order.includes(selected) ? selected : layout.order[0];
  const [editing, edit] = useState(false);
  const [paused, pause] = useState(false);
  const [showRecognitions, setShowRecognitions] = useState(() => readPhase7Extensions(user).gardenRecognitions);
  const continuity = readContinuityState(user);
  const recognitions = evaluateGardenRecognitions({
    learnings:
      Object.values(readDiscoveryStates(user)).filter((st) => st.saved).length +
      (reflected ? 1 : 0),
    visitPreps:
      Object.keys(continuity.questionMeta).length +
      Object.values(continuity.concernsByVisit).reduce((n, list) => n + list.length, 0),
    selfCareDays: result?.stages[5] ?? 0,
    restDays: result?.stages[2] ?? 0,
    difficultDayLogs: readDifficultDayState(user).active ? 1 : 0,
  });
  const plant = plants[focus];
  const hour = clock.getHours();
  const night = hour < 6 || hour >= 19;
  const labels = es
    ? ['Brote', 'Capullo', 'En flor', 'Plena floración', 'Ramo', 'Jardín maduro']
    : ['Sprout', 'Bud', 'In bloom', 'Full bloom', 'Bouquet', 'Mature garden'];
  const tones = es
    ? ['Crema', 'Coral', 'Rosa', 'Lila', 'Miel', 'Frambuesa', 'Malva', 'Nácar']
    : ['Cream', 'Coral', 'Pink', 'Lilac', 'Honey', 'Raspberry', 'Mauve', 'Pearl'];
  useEffect(() => {
    const timer = setInterval(() => setClock(new Date()), 60000);
    return () => clearInterval(timer);
  }, []);
  function save(patch: Partial<Layout>) {
    const next = { ...layout, ...patch };
    saveLayout(next);
  }
  function move(delta: number) {
    const order = [...layout.order];
    const a = order.indexOf(focus);
    const b = (a + delta + order.length) % order.length;
    [order[a], order[b]] = [order[b], order[a]];
    save({ order });
  }
  function toggle(i: number) {
    const order = layout.order.includes(i) ? layout.order.filter((v) => v !== i) : [...layout.order, i];
    if (!order.length) return;
    save({ order });
    select(order.includes(i) ? i : order.includes(focus) ? focus : order[0]);
  }
  const title = parseISODate(month + '-01').toLocaleDateString(es ? 'es' : 'en', {
    month: 'long',
    year: 'numeric',
  });
  const points = result?.unlocked ?? 0;
  const species = layout.flowers[focus];
  const color = layout.colors[focus];
  const stage = result?.stages[focus] ?? 0;
  const copy = t(
    'Cada día con un registro hace crecer tu jardín. Puedes descansar sin perder flores.',
    'Each day you log helps your garden grow. Take a break whenever you like. Your flowers stay.',
  );
  return (
    <div className="flex-1 h-full overflow-y-auto">
      <main className={s.page}>
        <header className={s.header}>
          <div>
            <h1>{t('Mi jardín botánico', 'My botanical garden')}</h1>
            <p>
              {returned && live
                ? t(
                    'Qué gusto verte de nuevo. Tus flores siguen aquí.',
                    'Welcome back. Your flowers are still here.',
                  )
                : copy}
            </p>
          </div>
          {live && (
            <button className={s.primary} onClick={() => edit(!editing)}>
              <Icon name={editing ? 'check' : 'tune'} size={18} />
              {editing ? t('Listo', 'Done') : t('Personalizar', 'Customize')}
            </button>
          )}
        </header>
        <div className={s.toolbar}>
          <button
            aria-label={t('Mes anterior', 'Previous month')}
            onClick={() => {
              setPast(shiftMonth(month, -1));
              edit(false);
            }}
          >
            <Icon name="chevron_left" />
          </button>
          <strong aria-live="polite">{title}</strong>
          <button
            aria-label={t('Mes siguiente', 'Next month')}
            disabled={live}
            onClick={() => setPast(shiftMonth(month, 1))}
          >
            <Icon name="chevron_right" />
          </button>
          {!live && <button onClick={() => setPast(undefined)}>{t('Hoy', 'Today')}</button>}
          <button className={s.pause} aria-pressed={paused} onClick={() => pause(!paused)}>
            {paused ? t('Animar', 'Animate') : t('Pausar', 'Pause')}
          </button>
        </div>
        {result?.partial && (
          <div role="status">
            {t(
              'Vista parcial. Se conserva el crecimiento guardado en este dispositivo.',
              'Partial view. Growth saved on this device is preserved.',
            )}{' '}
            <button onClick={reload}>{t('Reintentar', 'Retry')}</button>
          </div>
        )}
        {storageWarning && (
          <p role="alert">
            {t(
              'No se pudieron guardar los cambios del jardín en este dispositivo.',
              'Could not save garden changes on this device.',
            )}
          </p>
        )}
        <div className={s.columns}>
          <section
            className={s.scene}
            data-time={night ? 'night' : hour >= 16 ? 'sunset' : 'day'}
            data-paused={paused}
            data-theme-garden={layout.theme}
            data-season={Math.floor((Number(month.slice(5)) % 12) / 3)}
            aria-label={t('Mis plantas', 'My plants')}
            aria-busy={!result}
          >
            <Landscape night={night} decor={layout.decor && points >= 3} points={points} />
            {!result ? (
              <span className={s.loading} role="status">
                {t('Preparando tu jardín…', 'Preparing your garden…')}
              </span>
            ) : (
              [layout.order.slice(0, 4), layout.order.slice(4)]
                .filter((row) => row.length)
                .map((row) => (
                  <div key={row[0]} className={s.shelf}>
                    {row.map((i) => (
                      <button
                        key={i}
                        aria-pressed={focus === i}
                        onClick={() => select(i)}
                        aria-label={plants[i][es ? 0 : 1] + ', ' + labels[result.stages[i]]}
                      >
                        <Plant
                          kind={layout.flowers[i]}
                          color={layout.colors[i]}
                          stage={result.stages[i]}
                          active={result.active[i]}
                          pot={layout.pot}
                        />
                        <span>{plants[i][es ? 0 : 1]}</span>
                      </button>
                    ))}
                  </div>
                ))
            )}
          </section>
          {result && (
            <aside className={s.panel}>
              <div className={s.identity} aria-live="polite">
                <Plant
                  kind={species}
                  color={color}
                  stage={stage}
                  pot={layout.pot}
                  active={result.active[focus]}
                />
                <div>
                  <small>{speciesNames[species][es ? 0 : 1]}</small>
                  <h2>{plant[es ? 0 : 1]}</h2>
                  <strong>{labels[stage]}</strong>
                </div>
              </div>
              {editing ? (
                <>
                  <label>
                    {t('Especie', 'Species')}
                    <select
                      value={species}
                      onChange={(e) =>
                        save({
                          flowers: layout.flowers.map((v, i) => (i === focus ? Number(e.target.value) : v)),
                        })
                      }
                    >
                      {speciesNames.map((name, i) => (
                        <option key={i} value={i} disabled={i >= 8 && points < [12, 45, 120][i - 8]}>
                          {name[es ? 0 : 1]}
                        </option>
                      ))}
                    </select>
                  </label>
                  <h3>{t('Color de la flor', 'Flower color')}</h3>
                  <div className={s.swatches}>
                    {palette.map((tone, i) => (
                      <button
                        key={tone}
                        aria-pressed={color === i}
                        aria-label={tones[i]}
                        onClick={() => save({ colors: layout.colors.map((v, j) => (j === focus ? i : v)) })}
                      >
                        <i style={{ background: tone }} />
                      </button>
                    ))}
                  </div>
                  <h3>{t('Posición', 'Position')}</h3>
                  <div className={s.options}>
                    {[-1, 1].map((delta) => (
                      <button key={delta} disabled={layout.order.length === 1} onClick={() => move(delta)}>
                        {delta < 0 ? t('Antes', 'Earlier') : t('Después', 'Later')}
                      </button>
                    ))}
                  </div>
                  <h3>{t('Plantas visibles', 'Visible plants')}</h3>
                  <div className={s.options}>
                    {indices.map((i) => (
                      <button
                        key={i}
                        disabled={layout.order.length === 1 && i === focus}
                        aria-pressed={layout.order.includes(i)}
                        onClick={() => toggle(i)}
                      >
                        {plants[i][es ? 0 : 1]}
                      </button>
                    ))}
                  </div>
                  <h3>{t('Macetas', 'Pots')}</h3>
                  <div className={s.options}>
                    {(es
                      ? ['Arcilla', 'Jade', 'Ciruela', 'Porcelana']
                      : ['Clay', 'Jade', 'Plum', 'Porcelain']
                    ).map((name, i) => (
                      <button
                        key={name}
                        disabled={points < [0, 1, 7, 75][i]}
                        aria-pressed={layout.pot === i}
                        onClick={() => save({ pot: i })}
                      >
                        {name}
                      </button>
                    ))}
                  </div>
                  <button
                    disabled={points < 3}
                    aria-pressed={layout.decor && points >= 3}
                    onClick={() => save({ decor: !layout.decor })}
                  >
                    {t('Visitantes', 'Visitors')}
                  </button>
                  <h3>{t('Ambiente', 'Theme')}</h3>
                  <div className={s.options}>
                    {(es
                      ? ['Invernadero', 'Estacional', 'Bosque']
                      : ['Greenhouse', 'Seasonal', 'Woodland']
                    ).map((name, i) => (
                      <button
                        key={i}
                        disabled={points < [0, 30, 180][i]}
                        aria-pressed={layout.theme === i}
                        onClick={() => save({ theme: i })}
                      >
                        {name}
                      </button>
                    ))}
                  </div>
                </>
              ) : (
                <>
                  {live && result.active[focus] && (
                    <strong className={s.badge}>{t('Cuidada hoy', 'Tended today')}</strong>
                  )}
                  <p>{plant[es ? 5 : 6]}</p>
                  {live && (
                    <Link className={s.primary} href={plant[4]}>
                      {
                        (es
                          ? [
                              'Ver hábitos',
                              'Ver rutinas',
                              'Abrir diario',
                              'Abrir diario',
                              'Abrir diario',
                              'Ver cuidado personal',
                              'Ver seguimientos',
                              'Revisar mi semana',
                            ]
                          : [
                              'View habits',
                              'View routines',
                              'Open journal',
                              'Open journal',
                              'Open journal',
                              'View skincare',
                              'View tracking',
                              'Review my week',
                            ])[focus]
                      }{' '}
                      <Icon name="arrow_forward" size={18} />
                    </Link>
                  )}
                  {live && focus === 7 && (
                    <button disabled={reflected} onClick={reflect}>
                      {reflected
                        ? t('Semana revisada', 'Week reviewed')
                        : t('Ya reflexioné esta semana', 'I reflected this week')}
                    </button>
                  )}
                  <h3>{t('Mi colección', 'My collection')}</h3>
                  {[
                    [1, 'Jade', 'Jade'],
                    [3, 'Mariposas', 'Butterflies'],
                    [7, 'Ciruela', 'Plum'],
                    [12, 'Dalia', 'Dahlia'],
                    [21, 'Abejas', 'Bees'],
                    [30, 'Estacional', 'Seasonal'],
                    [45, 'Cosmos', 'Cosmos'],
                    [75, 'Porcelana', 'Porcelain'],
                    [90, 'Colibrí', 'Hummingbird'],
                    [120, 'Amapola', 'Poppy'],
                    [180, 'Bosque', 'Woodland'],
                  ].map(([goal, a, b]) => (
                    <div key={goal} className={s.reward}>
                      <span>{es ? a : b}</span>
                      <small>
                        {points >= Number(goal)
                          ? t('Disponible', 'Available')
                          : hideNumbers
                            ? t('Por descubrir', 'To discover')
                            : t('Cuidados', 'Care days') + ' ' + points + ' / ' + goal}
                      </small>
                    </div>
                  ))}
                  <p>
                    {hideNumbers
                      ? t('Cada planta suma un cuidado por día.', 'Each plant earns care once a day.')
                      : t(
                          'Cada planta suma un cuidado por día y florece al reunir 3. Con 7 alcanza la plena floración, con 21 forma un ramo y con 60 madura.',
                          'Each plant earns care once a day, blooms at 3 and reaches full bloom at 7, forms a bouquet at 21 and matures at 60.',
                        )}
                  </p>
                </>
              )}
            </aside>
          )}
        </div>
        <p className={s.note}>
          {t(
            pending
              ? 'Sincronización pendiente. Mantén tu sesión iniciada para conservar los cambios locales.'
              : 'El jardín se guarda en tu cuenta. Cada mes muestra el crecimiento acumulado con tu diseño actual.',
            pending
              ? 'Sync pending. Stay signed in to keep local changes.'
              : 'Your garden is saved to your account. Each month shows accumulated growth with your current layout.',
          )}
        </p>
        <section className="mt-6 rounded-card bg-card p-5 flex flex-col gap-3">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-semibold text-foreground">
                {t('Reconocimientos opcionales', 'Optional recognitions')}
              </h2>
              <p className="text-xs text-muted-foreground">
                {t(
                  'Sin penalizaciones, rachas ni comparaciones. Desactivarlo conserva tu jardín.',
                  'No penalties, streaks or comparisons. Turning this off keeps your garden.',
                )}
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={showRecognitions}
              onClick={() => {
                const next = savePhase7Extensions(user, { gardenRecognitions: !showRecognitions });
                setShowRecognitions(next.gardenRecognitions);
              }}
              className={`shrink-0 min-h-10 px-4 rounded-full text-sm font-semibold cursor-pointer transition-colors ${
                showRecognitions
                  ? 'bg-rosa-soft border-[1.5px] border-rosa text-vino'
                  : 'bg-muted text-foreground'
              }`}
            >
              {showRecognitions ? t('Visible', 'Shown') : t('Oculto', 'Hidden')}
            </button>
          </div>
          {showRecognitions && (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
              {recognitions.map((item) => (
                <div
                  key={item.id}
                  className={`rounded-2xl p-3.5 flex items-start gap-2.5 ${
                    item.earned ? 'bg-verde-soft' : 'bg-muted'
                  }`}
                >
                  <Icon
                    name={item.icon}
                    size={20}
                    className={item.earned ? 'text-verde-ink dark:text-verde shrink-0 mt-0.5' : 'text-muted-foreground shrink-0 mt-0.5'}
                  />
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-foreground">
                      {item.label[es ? 'es' : 'en']}
                    </p>
                    <p className="text-xs text-muted-foreground mt-0.5">
                      {item.description[es ? 'es' : 'en']}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </main>
    </div>
  );
}
