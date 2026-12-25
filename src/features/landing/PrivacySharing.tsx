'use client';

import { useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { Icon } from '@/components/ui/Icon';
import { landingContent } from './landingContent';
import s from './Sections.module.css';
import { stagger } from './useReveal';

/** Icons in the order of `privacy.share` and `privacy.keep`. */
const SHARE_ICONS = ['favorite', 'water_drop', 'calendar_month'];
const KEEP_ICONS = ['wifi_off', 'photo_camera', 'download'];

/** Partner permissions next to what the partner would see. All start off (PRODUCT.md: sharing is explicit). */
export function PrivacySharing({ language }: { language: 'es' | 'en' }) {
  const [on, setOn] = useState([false, false, false]);
  const t = landingContent[language].privacy;
  return (
    <section id="privacy" className={`${s.wrap} ${s.privacy}`} aria-labelledby="privacy-title">
      <div className={s.duo}>
        <h2 id="privacy-title" className={s.title} data-reveal>{t.title}</h2>
        <p data-reveal style={stagger(1)}>{t.body} <Link href="/privacy" className={s.textLink}>{t.link}<Icon name="arrow_forward" size={17} /></Link></p>
      </div>
      <div className={s.share} data-reveal>
        <figure className={s.sharePhoto}><Image src="/landing/explorer/pareja.webp" alt={t.alt} fill sizes="(max-width: 1000px) 100vw, 380px" style={{ objectFit: 'cover', objectPosition: '50% 60%' }} /></figure>
        <div className={`app-surface ${s.shareYou}`}>
          <h3>{t.you}</h3>
          {t.share.map((x, i) => (
            <button key={SHARE_ICONS[i]} type="button" role="switch" aria-checked={on[i]} onClick={() => setOn((p) => p.map((v, k) => (k === i ? !v : v)))} className={s.switch}>
              <Icon name={SHARE_ICONS[i]} size={20} /><span><b>{x.label}</b><small>{x.hint}</small></span><i aria-hidden="true" />
            </button>
          ))}
        </div>
        <div className={`app-surface ${s.sharePartner}`} aria-live="polite">
          <h3>{t.partner}</h3>
          {on.some(Boolean)
            ? <ul>{t.share.map((x, i) => on[i] && <li key={SHARE_ICONS[i]}><Icon name={SHARE_ICONS[i]} size={20} />{x.sees}</li>)}</ul>
            : <div className={s.nothing}><Icon name="visibility_off" size={34} /><p>{t.nothing}</p></div>}
          <p>{t.never}</p>
        </div>
      </div>
      <ul className={s.keep}>
        {t.keep.map((k, i) => <li key={KEEP_ICONS[i]} data-reveal style={stagger(i)}><span aria-hidden="true"><Icon name={KEEP_ICONS[i]} size={26} /></span><div><h3>{k.title}</h3><p>{k.body}</p></div></li>)}
      </ul>
    </section>
  );
}
