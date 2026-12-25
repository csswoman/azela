'use client';
import { useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { Icon } from '@/components/ui/Icon';
import { MoodFace } from '@/features/cycle/components/logVisuals';
import { Mood } from '@/types';
import { landingContent } from '@/features/landing/landingContent';
import { FEATURES, type FeatureId } from './features';
import { CycleBeads, EffortDial, EnergyLine, Plates, Shelf, SymptomDots, Tile, VisitGraph } from './graphics';
import { TODAY } from './sample';
import s from './landing.module.css';

const t = landingContent.es;

/* ------------------------------------------------------------- For you */

const MODELS = [['sport', 803], ['lilac', 745], ['mint', 803], ['rose', 784], ['coral', 851]] as const;
const START: FeatureId[][] = [['sintomas', 'comidas', 'consulta'], ['registro', 'sintomas', 'consulta'], ['ciclo', 'registro', 'movimiento'], ['comidas', 'movimiento', 'piel']];

export function ForYou() {
  const [who, setWho] = useState(0);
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
                const c = FEATURES.find((x) => x.id === id)!;
                return <a key={id} href={`#${id}`}><Icon name={c.icon} size={18} />{c.label}</a>;
              })}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

/* ------------------------------------------------------------ Features */

export function Features() {
  const [day, setDay] = useState(TODAY);
  const shared = { day, onDay: setDay };
  return (
    <section id="dashboard-preview" className={s.features} aria-labelledby="explorer-title">
      <div className={s.duo}>
        <h2 id="explorer-title">{t.explorer.title}</h2>
        <p>Recorre la línea de energía: el ciclo, los síntomas y el movimiento cambian con el día que elijas. Son datos de ejemplo.</p>
      </div>
      <div className={s.bento}>
        <Tile id="registro" tone="blush" title="Registro diario" body="Ánimo, energía y sueño en unos toques." href="/register"><EnergyLine {...shared} /></Tile>
        <Tile id="ciclo" tone="peach" title="Ciclo" body="Tu fase como contexto, no como regla." href="/dashboard"><CycleBeads {...shared} /></Tile>
        <div className={s.more}>
          <Tile id="sintomas" tone="lavender" title="Síntomas" body="Qué se repite, cuánto y en qué momento." href="/pmos"><SymptomDots {...shared} /></Tile>
          <Tile id="comidas" tone="leaf" title="Comidas" body="Recetas conocidas para toda la semana." href="/nutrition"><Plates /></Tile>
          <Tile id="piel" tone="cream" title="Piel" body="Tu rutina, frasco a frasco." href="/register"><Shelf /></Tile>
          <Tile id="movimiento" tone="sky" title="Movimiento" body="La sesión se ajusta a tu energía." href="/routines"><EffortDial day={day} /></Tile>
          <Tile id="consulta" tone="blush" title="Consulta" body="Tus análisis y tus preguntas, en un PDF que tú armas." href="/register"><VisitGraph /></Tile>
        </div>
      </div>
    </section>
  );
}

/* ----------------------------------------------------------- Over time */

const STEPS = [
  { title: 'Hoy', body: 'Anotas cómo te sientes. Un solo dato ya cuenta, y el registro diario funciona sin conexión.',
    photo: 'pmos', focus: '50% 24%', alt: 'Mujer de cabello rubio ondulado, sentada con las piernas cruzadas, mirando su teléfono.',
    detail: <span className={s.faces}>{[Mood.ROUGH, Mood.DOWN, Mood.OKAY, Mood.GOOD, Mood.GREAT].map((m) => <MoodFace key={m} mood={m} filled={m === Mood.GOOD} className={m === Mood.GOOD ? 'size-9' : 'size-6'} />)}</span> },
  { title: 'Esta semana', body: 'Las ideas de comida y movimiento se ajustan a la energía que vas anotando.',
    photo: 'habitos', focus: '50% 12%', alt: 'Mujer con chaqueta granate, una toalla al hombro y una botella de agua.',
    detail: <><i data-tone="verde"><Icon name="eco" size={19} /></i><span><b>Hoy, algo suave</b><small>15 min de movilidad</small></span></> },
  { title: 'En tu primer ciclo', body: 'Ves qué se repite en cada fase. Azela las compara cuando hay al menos tres días anotados en cada una.',
    photo: 'ciclo', focus: '50% 50%', alt: 'Mujer de cabello afro con sudadera rosa y una manta, abrazando sus rodillas con los ojos cerrados.',
    detail: <><i data-tone="durazno"><Icon name="nightlight" size={19} /></i><span><b>Más antojos</b><small>en tu fase lútea</small></span></> },
  { title: 'En tu consulta', body: 'Llevas un PDF con las partes que tú elijas y las preguntas que fuiste guardando.',
    photo: 'consulta', focus: '50% 24%', alt: 'Mujer con lentes y suéter granate, sentada en el suelo escribiendo en un cuaderno.',
    detail: <><i data-tone="rosa"><Icon name="description" size={19} /></i><span><b>Informe de 3 meses</b><small>PDF con 2 preguntas</small></span></> },
];

export function OverTime() {
  return (
    <section id="how-it-works" className={s.time} aria-labelledby="time-title">
      <div className={s.wrap}>
        <h2 id="time-title">Empieza con un dato.<br />El resto llega con los días.</h2>
        <ol className={s.timeline}>
          {STEPS.map((x) => (
            <li key={x.title}>
              <div className={s.moment}>
                <figure><Image src={`/landing/explorer/${x.photo}.webp`} alt={x.alt} fill style={{ objectPosition: x.focus }} /></figure>
                <div className={s.detail} aria-hidden="true">{x.detail}</div>
              </div>
              <h3>{x.title}</h3>
              <p>{x.body}</p>
            </li>
          ))}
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
