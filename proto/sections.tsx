'use client';
import { useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { Icon } from '@/components/ui/Icon';
import { MoodFace, DayRing } from '@/features/cycle/components/logVisuals';
import { Mood } from '@/types';
import { landingContent } from '@/features/landing/landingContent';
import { CHAPTERS, useActive, type ChapterId } from './features';
import s from './landing.module.css';

const t = landingContent.es;

/* ------------------------------------------------------------- For you */

const MODELS = [['sport', 803], ['lilac', 745], ['mint', 803], ['rose', 784], ['coral', 851]] as const;
const START: ChapterId[][] = [['sintomas', 'comidas', 'consulta'], ['registro', 'sintomas', 'consulta'], ['ciclo', 'registro', 'movimiento'], ['comidas', 'movimiento', 'piel']];

export function ForYou() {
  const [who, setWho] = useState(0);
  const { open } = useActive();
  const b = t.bodies;
  const profile = b.profiles[who];
  return (
    <section id="for-you" className={s.forYou} aria-labelledby="bodies-title">
      <div className={s.wrap}>
        <div className={s.duo}>
          <h2 id="bodies-title">{b.title}</h2>
          <p>{b.body}</p>
        </div>
        <div className={s.lineup}>
          {MODELS.map(([key, width]) => <Image key={key} src={`/landing/model-${key}.webp`} alt={b.alts[key]} width={width} height={1200} priority />)}
        </div>
        <div className={s.who}>
          <h3 id="who-title">{b.profilesLabel}</h3>
          <div role="group" aria-labelledby="who-title" className={s.whoPick}>
            {b.profiles.map((p, i) => (
              <button key={p.title} type="button" aria-pressed={i === who} onClick={() => setWho(i)}><Icon name={p.icon} size={20} />{p.title}</button>
            ))}
          </div>
          <div className={s.whoAnswer} aria-live="polite">
            <p>{profile.desc}</p>
            <div>
              <span>Empieza por</span>
              {START[who].map((id) => {
                const c = CHAPTERS.find((x) => x.id === id)!;
                return <a key={id} href="#dashboard-preview" onClick={() => open(id)}><Icon name={c.icon} size={18} />{c.label}</a>;
              })}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

/* ------------------------------------------------------- Features intro */

export function FeaturesIntro() {
  const { active, open } = useActive();
  const move = (e: React.KeyboardEvent) => {
    const step = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
    if (!step) return;
    e.preventDefault();
    const next = CHAPTERS[(CHAPTERS.findIndex((c) => c.id === active) + step + CHAPTERS.length) % CHAPTERS.length].id;
    open(next);
    document.getElementById(`tab-${next}`)?.focus();
  };
  const pick = (id: ChapterId) => (e: React.MouseEvent<HTMLButtonElement>) => {
    open(id);
    e.currentTarget.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'center' });
  };
  return (
    <div className={s.intro}>
      <h2 id="explorer-title">{t.explorer.title}</h2>
      <p>Elige una función y tócala. Son las piezas de la app con datos de ejemplo, y nada se guarda.</p>
      <div role="tablist" aria-labelledby="explorer-title" className={s.index} onKeyDown={move}>
        {CHAPTERS.map((c) => (
          <button key={c.id} type="button" role="tab" id={`tab-${c.id}`} aria-selected={c.id === active} aria-controls={`panel-${c.id}`} tabIndex={c.id === active ? 0 : -1} onClick={pick(c.id)}>
            <Icon name={c.icon} size={20} />{c.label}
          </button>
        ))}
      </div>
    </div>
  );
}

/* ----------------------------------------------------------- Over time */

const PETAL = 'M0 0C-26-34-68-70-68-118C-68-160-36-180 0-180C36-180 68-160 68-118C68-70 26-34 0 0Z';
const WEEK = [5, 7, 3, 6, 7, 4, 2];

export function OverTime() {
  return (
    <section id="how-it-works" className={s.time} aria-labelledby="time-title">
      <div className={s.wrap}>
        <h2 id="time-title">Empieza con un dato.<br />El resto se va dibujando.</h2>
        <ol className={`app-surface ${s.timeline}`}>
          <li>
            <div className={s.scene}>
              <div className="flex items-end gap-2.5 text-muted-foreground">
                <MoodFace mood={Mood.DOWN} className="size-9" /><MoodFace mood={Mood.GOOD} filled className="size-16" /><MoodFace mood={Mood.GREAT} className="size-9" />
              </div>
            </div>
            <h3>Hoy</h3>
            <p>Anotas cómo te sientes. Un solo dato ya cuenta, y el registro diario funciona sin conexión.</p>
          </li>
          <li>
            <div className={s.scene}>
              <div className="flex max-w-[190px] flex-wrap justify-center gap-2">
                {WEEK.map((v, i) => <span key={i} className="relative grid size-10 place-items-center text-sm font-semibold text-foreground"><DayRing value={v} total={7} selected={false} />{'LMXJVSD'[i]}</span>)}
              </div>
            </div>
            <h3>Esta semana</h3>
            <p>Cada día es un anillo que se cierra. Las ideas de comida y movimiento se ajustan a tu energía.</p>
          </li>
          <li>
            <div className={s.scene}>
              <svg viewBox="0 0 400 400" aria-hidden="true" className="h-full">
                {[['rosa', 0.6], ['verde', 0.9], ['vino', 0.95], ['durazno', 0.68]].map(([c, k], i) => (
                  <g key={c} transform={`translate(200 200) rotate(${i * 90}) translate(0 -14)`}>
                    <path d={PETAL} style={{ fill: `color-mix(in srgb, var(--${c}) 18%, var(--card))` }} />
                    <path d={PETAL} transform={`scale(${k})`} style={{ fill: `color-mix(in srgb, var(--${c}) 60%, var(--card))` }} />
                  </g>
                ))}
                <circle cx="200" cy="200" r="34" style={{ fill: 'var(--card)' }} />
              </svg>
            </div>
            <h3>En tu primer ciclo</h3>
            <p>Cada fase se vuelve un pétalo. Azela solo las compara cuando hay al menos tres días anotados en cada una.</p>
          </li>
          <li>
            <div className={s.scene}>
              <div className="grid h-[124px] w-[100px] content-start gap-2 rounded-md bg-white px-3 pt-7 [clip-path:polygon(0_0,calc(100%-24px)_0,100%_24px,100%_100%,0_100%)]">
                {['#E8517E', '#F08A5D', '#8E6BBF', '#7E9A45'].map((c, i) => <span key={c} className="flex items-center gap-2"><i className="size-3 shrink-0 rounded-full" style={{ background: c }} /><i className="h-2 rounded-full bg-[#EADDE2]" style={{ width: ['100%', '70%', '85%', '55%'][i] }} /></span>)}
              </div>
            </div>
            <h3>En tu consulta</h3>
            <p>Llevas un PDF con las partes que tú elijas y las preguntas que fuiste guardando.</p>
          </li>
        </ol>
      </div>
    </section>
  );
}

/* ------------------------------------------------------------- Privacy */

const SHARE = [
  { icon: 'favorite', label: 'Tarjeta de bienestar', hint: 'Dura 24 horas', sees: '«Hoy voy despacio. ¿Cenamos en casa?»' },
  { icon: 'water_drop', label: 'Periodos desde una fecha', hint: 'Tú eliges desde cuándo', sees: 'Periodos desde la fecha que elegiste' },
  { icon: 'calendar_month', label: 'Fechas íntimas elegidas', hint: 'Una por una', sees: '2 fechas elegidas' },
];
const KEEP = [
  { icon: 'wifi_off', title: 'Funciona sin conexión', body: 'Tu registro diario se guarda en el dispositivo y se sincroniza al volver.' },
  { icon: 'photo_camera', title: 'Fotos solo para ti', body: 'No generan enlaces públicos y nunca se comparten con tu pareja.' },
  { icon: 'download', title: 'Te lo llevas o lo borras', body: 'Exporta tus datos o elimina tu cuenta desde los ajustes.' },
];

export function Privacy() {
  const [on, setOn] = useState([false, false, false]);
  const some = on.some(Boolean);
  return (
    <section id="privacy" className={`${s.wrap} ${s.privacy}`} aria-labelledby="privacy-title">
      <div className={s.duo}>
        <h2 id="privacy-title">{t.privacy.title}</h2>
        <p>Si compartes con tu pareja, todo empieza apagado y puedes desvincular cuando quieras. <Link href="/privacy" className={s.textLink}>{t.privacy.link}<Icon name="arrow_forward" size={17} /></Link></p>
      </div>
      <div className={s.share}>
        <figure className={s.sharePhoto}><Image src="/landing/explorer/pareja.webp" alt={t.explorer.features.partner.alt} fill style={{ objectPosition: '50% 60%' }} /></figure>
        <div className={`app-surface ${s.shareYou}`}>
          <h3>Tú decides</h3>
          {SHARE.map((x, i) => (
            <button key={x.label} type="button" role="switch" aria-checked={on[i]} onClick={() => setOn((p) => p.map((v, k) => (k === i ? !v : v)))} className={s.switch}>
              <Icon name={x.icon} size={20} /><span><b>{x.label}</b><small>{x.hint}</small></span><i aria-hidden="true" />
            </button>
          ))}
        </div>
        <div className={`app-surface ${s.sharePartner}`} aria-live="polite">
          <h3>Lo que ve tu pareja</h3>
          {some ? <ul>{SHARE.map((x, i) => on[i] && <li key={x.label}><Icon name={x.icon} size={20} />{x.sees}</li>)}</ul>
            : <div className={s.nothing}><Icon name="visibility_off" size={34} /><p>Nada, hasta que actives algo.</p></div>}
          <p>Nunca ve síntomas, ánimo, notas, análisis, medicación ni fotos.</p>
        </div>
      </div>
      <ul className={s.keep}>
        {KEEP.map((k) => <li key={k.title}><span aria-hidden="true"><Icon name={k.icon} size={26} /></span><div><h3>{k.title}</h3><p>{k.body}</p></div></li>)}
      </ul>
    </section>
  );
}

/* --------------------------------------------------------------- Final */

export function Final() {
  return (
    <section id="final" className={s.final}>
      <Image src="/landing/final-yoga.webp" alt="" width={600} height={1349} className={s.finalLeft} />
      <Image src="/landing/final-stretch.webp" alt="" width={440} height={1137} className={s.finalRight} />
      <h2>{t.final.title}</h2>
      <p>{t.final.body}</p>
      <div className={s.actions}>
        <Link href="/register" className={s.primary}>{t.start}</Link>
        <Link href="/dashboard" className={s.secondary}>{t.explore}</Link>
      </div>
    </section>
  );
}
