'use client';

import { useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { Icon } from '@/components/ui/Icon';
import { landingContent } from './landingContent';
import s from './PrivacyBento.module.css';
import { stagger } from './useReveal';

/** Accent and skeleton width per report section in the mini PDF; unselected rows collapse. */
const SECTION_STYLE = [
  { icon: 'monitor_heart', tone: 'rose', width: '78%' },
  { icon: 'medication', tone: 'leaf', width: '62%' },
  { icon: 'science', tone: 'peach', width: '70%' },
  { icon: 'history', tone: 'lilac', width: '54%' },
];

export function PrivacyBento({ language }: { language: 'es' | 'en' }) {
  const es = language === 'es';
  const t = landingContent[language];
  // Partner permissions all start off (PRODUCT.md: sharing is explicit and directional).
  const [permissions, setPermissions] = useState([false, false, false]);
  const [sections, setSections] = useState([true, true, false, false]);

  const permissionLabels = es
    ? ['Tarjeta de bienestar (24 h)', 'Periodos desde una fecha', 'Fechas íntimas elegidas']
    : ['Wellbeing card (24 h)', 'Periods from a date', 'Chosen intimate dates'];

  const sectionLabels = es
    ? ['Ciclo y síntomas', 'Medicación', 'Resultados de laboratorio', 'Historial médico']
    : ['Cycle & symptoms', 'Medication', 'Lab results', 'Medical history'];

  const activeSectionsCount = sections.filter(Boolean).length;

  const togglePermission = (index: number) =>
    setPermissions((prev) => prev.map((v, i) => (i === index ? !v : v)));

  const toggleSection = (index: number) =>
    setSections((prev) => prev.map((v, i) => (i === index ? !v : v)));

  return (
    <section id="privacy" className={s.section} aria-labelledby="privacy-title">
      <div className={s.header}>
        <h2 id="privacy-title" data-reveal>{t.privacy.title}</h2>
        <Link href="/privacy" className={s.link} data-reveal style={stagger(1)}>
          {t.privacy.link}<Icon name="arrow_forward" size={16} />
        </Link>
      </div>

      <div className={s.track}>
        <div className={s.rowTop}>
        <div className={s.photoOne} aria-hidden="true" data-reveal="left">
          <Image src="/landing/privacy-coffee.webp" alt="" fill sizes="(max-width: 900px) 0px, 360px" className={s.photoImg} />
        </div>

        <article className={s.shareCard} data-reveal="scale" style={stagger(1)}>
          <div className={s.shareHeader}>
            <h3>{es ? 'Comparte con intención' : 'Share with intention'}</h3>
            <p>
              {es
                ? 'Si compartes con tu pareja, todo empieza apagado. Síntomas y fotos nunca se comparten.'
                : 'If you share with your partner, everything starts off. Symptoms and photos are never shared.'}
            </p>
          </div>
          <div className={s.toggleList} role="group" aria-label={es ? 'Permisos de ejemplo' : 'Example permissions'}>
            {permissionLabels.map((label, i) => (
              <button
                key={label}
                type="button"
                role="switch"
                aria-checked={permissions[i]}
                className={s.toggleRow}
                onClick={() => togglePermission(i)}
              >
                <span>{label}</span>
                <span className={s.switchTrack} data-on={permissions[i]}>
                  <span className={s.switchThumb} />
                </span>
              </button>
            ))}
          </div>
        </article>

        <article className={s.offlineCard} data-reveal="scale" style={stagger(2)}>
          <div>
            <div className={s.offlineTop}>
              <span className={s.offlineIcon} aria-hidden="true"><Icon name="wifi_off" size={20} /></span>
              <span className={s.offlineBadge}>{es ? 'Sin red' : 'No signal'}</span>
            </div>
            <h3>{es ? 'Registros sin conexión' : 'Offline logging'}</h3>
            <p>
              {es
                ? 'Sigue registrando sin red. Se sincroniza al volver.'
                : 'Keep logging without a signal. Syncs when you are back.'}
            </p>
          </div>
          <ul className={s.offlineRows}>
            <li>
              <span className={s.rowIcon} aria-hidden="true"><Icon name="bolt" size={16} /></span>
              <span className={s.rowText}>
                <strong>{es ? 'Energía 7/10' : 'Energy 7/10'}</strong>
                <span>{es ? 'Jue 15' : 'Thu 15'}</span>
              </span>
              <span className={s.status} data-state="pending"><span className={s.dot} aria-hidden="true" />{es ? 'En el dispositivo' : 'On device'}</span>
            </li>
            <li>
              <span className={s.rowIcon} aria-hidden="true"><Icon name="mood" size={16} /></span>
              <span className={s.rowText}>
                <strong>{es ? 'Ánimo tranquilo' : 'Calm mood'}</strong>
                <span>{es ? 'Mié 14' : 'Wed 14'}</span>
              </span>
              <span className={s.status}><Icon name="check" size={12} weight="bold" />{es ? 'Sincronizado' : 'Synced'}</span>
            </li>
          </ul>
        </article>
      </div>

      <div className={s.rowBottom}>
        <article className={s.controlCard} data-reveal="scale" style={stagger(1)}>
          <div className={s.controlTop}>
            <Icon name="download" size={20} />
          </div>
          <div>
            <h3>{es ? 'Conserva el control' : 'Stay in control'}</h3>
            <p>
              {es
                ? 'Exporta tus datos o elimina tu cuenta desde los ajustes.'
                : 'Export your data or delete your account from settings.'}
            </p>
          </div>
          <ul className={s.controlList}>
            <li>
              <Icon name="download" size={18} />
              <span>{es ? 'Exportar mis datos' : 'Export my data'}</span>
            </li>
            <li>
              <Icon name="delete" size={18} />
              <span>{es ? 'Eliminar cuenta' : 'Delete account'}</span>
            </li>
          </ul>
        </article>

        <article className={s.reportCard} data-reveal="scale" style={stagger(2)}>
          <div className={s.reportCopy}>
            <h3>{es ? 'Tu informe, tus secciones' : 'Your summary, your sections'}</h3>
            <p>
              {es
                ? 'Tú revisas y compartes el PDF. No se envía automáticamente a tu profesional.'
                : 'You review and share the PDF. Nothing is sent automatically to your clinician.'}
            </p>
            <div className={s.chips} role="group" aria-label={es ? 'Secciones del informe' : 'Report sections'}>
              {sectionLabels.map((label, i) => (
                <button
                  key={label}
                  type="button"
                  aria-pressed={sections[i]}
                  className={s.chip}
                  onClick={() => toggleSection(i)}
                >
                  <span className={s.chipCheck} aria-hidden="true"><Icon name="check" size={12} weight="bold" /></span>
                  {label}
                </button>
              ))}
            </div>
          </div>
          <div className={s.pdfPreview} aria-hidden="true">
            <div className={s.pdfHead}>
              <span className={s.pdfBadge}><Icon name="description" size={14} /></span>
              <span className={s.pdfLines}>
                <span className={s.pdfLineAccent} />
                <span className={s.pdfLineMuted} />
              </span>
            </div>
            <ul className={s.pdfRows}>
              {sectionLabels.map((label, i) => (
                <li key={label} data-off={!sections[i] || undefined} data-tone={SECTION_STYLE[i].tone}>
                  <div>
                    <span className={s.pdfRowLabel}><Icon name={SECTION_STYLE[i].icon} size={11} /><span>{label}</span></span>
                    <span className={s.pdfSkeleton} style={{ width: SECTION_STYLE[i].width }} />
                  </div>
                </li>
              ))}
            </ul>
            {activeSectionsCount === 0 && (
              <span className={s.pdfEmpty}>{es ? 'Elige al menos una sección' : 'Pick at least one section'}</span>
            )}
            <span className={s.pdfCaption} key={activeSectionsCount}>
              {es
                ? `${activeSectionsCount} ${activeSectionsCount === 1 ? 'sección' : 'secciones'} · PDF`
                : `${activeSectionsCount} ${activeSectionsCount === 1 ? 'section' : 'sections'} · PDF`}
            </span>
          </div>
        </article>

        <div className={s.photoTwo} aria-hidden="true" data-reveal="right" style={stagger(3)}>
          <Image src="/landing/privacy-sleep.webp" alt="" fill sizes="(max-width: 900px) 0px, 400px" className={s.photoImg} />
        </div>
        </div>
      </div>
    </section>
  );
}
