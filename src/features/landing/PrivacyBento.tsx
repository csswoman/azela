'use client';

import { useState } from 'react';
import Link from 'next/link';
import { Icon } from '@/components/ui/Icon';
import { landingContent } from './landingContent';
import s from './PrivacyBento.module.css';

export function PrivacyBento({ language }: { language: 'es' | 'en' }) {
  const es = language === 'es';
  const t = landingContent[language];
  const [permissions, setPermissions] = useState([true, false, false, true]);
  const [sections, setSections] = useState([true, true, false, false]);

  const permissionLabels = es
    ? ['Fase del ciclo', 'Síntomas', 'Medicación', 'Recordatorios']
    : ['Cycle phase', 'Symptoms', 'Medication', 'Reminders'];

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
        <h2 id="privacy-title">{t.privacy.title}</h2>
        <Link href="/privacy" className={s.link}>
          {t.privacy.link} →
        </Link>
      </div>

      <div className={s.rowTop}>
        <div className={s.photoOne} aria-hidden="true" />

        <article className={s.shareCard}>
          <div className={s.shareHeader}>
            <h3>{es ? 'Comparte con intención' : 'Share with intention'}</h3>
            <p>
              {es
                ? 'Elige qué permisos dar si compartes con tu pareja. Puedes cambiarlos cuando quieras.'
                : 'Choose what to allow if you share with your partner. You can change permissions anytime.'}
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

        <article className={s.offlineCard}>
          <div>
            <h3>{es ? 'Registros sin conexión' : 'Offline logging'}</h3>
            <p>
              {es
                ? 'Sigue registrando sin red. Se sincroniza al volver.'
                : 'Keep logging without a signal. Syncs when you are back.'}
            </p>
          </div>
          <div className={s.offlineRows}>
            <div>
              <span>{es ? 'Jue 15 · Energía' : 'Thu 15 · Energy'}</span>
              <strong>{es ? 'En el dispositivo' : 'On device'}</strong>
            </div>
            <div>
              <span>{es ? 'Mié 14 · Ánimo' : 'Wed 14 · Mood'}</span>
              <strong>{es ? 'Sincronizado' : 'Synced'}</strong>
            </div>
          </div>
        </article>
      </div>

      <div className={s.rowBottom}>
        <article className={s.controlCard}>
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
              <Icon name="delete_outline" size={18} />
              <span>{es ? 'Eliminar cuenta' : 'Delete account'}</span>
            </li>
          </ul>
        </article>

        <article className={s.reportCard}>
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
                  className={sections[i] ? s.chipActive : s.chip}
                  onClick={() => toggleSection(i)}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
          <div className={s.pdfPreview} aria-hidden="true">
            <div className={s.pdfLines}>
              <span className={s.pdfLineAccent} />
              <span className={s.pdfLineMuted} />
            </div>
            <div className={s.pdfBars}>
              <span style={{ height: '42%' }} />
              <span className={s.pdfBarActive} style={{ height: '85%' }} />
              <span style={{ height: '55%' }} />
              <span style={{ height: '35%' }} />
            </div>
            <span className={s.pdfCaption}>
              {es
                ? `${activeSectionsCount} ${activeSectionsCount === 1 ? 'sección' : 'secciones'} · PDF`
                : `${activeSectionsCount} ${activeSectionsCount === 1 ? 'section' : 'sections'} · PDF`}
            </span>
          </div>
        </article>

        <div className={s.photoTwo} aria-hidden="true" />
      </div>
    </section>
  );
}
