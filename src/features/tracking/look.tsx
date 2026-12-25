'use client';

import React from 'react';
import { Icon } from '@/components/ui/Icon';
import type { Tone } from '@/features/skincare/ui';
import { TRACKING_TEMPLATES, type TrackingDataSource, type TrackingTemplateId } from '@/lib/tracking/types';

/** Templates grouped by area. Each area has its own color. */
export const AREAS: { id: string; es: string; en: string; tone: Tone; templates: TrackingTemplateId[] }[] = [
  { id: 'skin', es: 'Piel y cabello', en: 'Skin & hair', tone: 'durazno', templates: ['acne', 'facial_hair', 'hair_loss'] },
  { id: 'cycle', es: 'Ciclo y dolor', en: 'Cycle & pain', tone: 'rosa', templates: ['menstrual_pain', 'irregular_bleeding'] },
  { id: 'treatment', es: 'Tratamiento', en: 'Treatment', tone: 'agua', templates: ['treatment'] },
  { id: 'wellbeing', es: 'Energía, ánimo y sueño', en: 'Energy, mood & sleep', tone: 'lila', templates: ['fatigue', 'rest', 'mood'] },
  { id: 'digestion', es: 'Digestión y metabolismo', en: 'Digestion & metabolism', tone: 'verde', templates: ['bloating', 'cravings', 'metabolic_health'] },
];

export const templateLook = (id: TrackingTemplateId): { icon: string; tone: Tone } => ({
  icon: TRACKING_TEMPLATES.find((t) => t.id === id)?.icon ?? 'flag',
  tone: AREAS.find((a) => a.templates.includes(id))?.tone ?? 'rosa',
});

export const SOURCE_ICON: Record<TrackingDataSource, string> = {
  symptoms: 'edit_note', photos: 'photo_camera', skincare: 'sanitizer', energy: 'bolt', sleep: 'bedtime', activity: 'sneaker',
  meals: 'restaurant', medications: 'medication', side_effects: 'warning', bleeding: 'water_drop', interference: 'event_busy',
};

export const CHANGE_KIND = {
  start: { es: 'Nuevo inicio', en: 'New start' },
  dose: { es: 'Cambio de dosis', en: 'Dose change' },
  method: { es: 'Cambio de método', en: 'Method change' },
} as const;

/** Icon of a template on the solid color of its area. Needs `toneVars` on a parent. */
export function TemplateIcon({ name, className = 'size-14', size = 26 }: { name: string; className?: string; size?: number }) {
  return (
    <span aria-hidden="true" className={`grid shrink-0 place-items-center rounded-full bg-[var(--c)] text-white dark:text-[#2A1A22] ${className}`}>
      <Icon name={name} size={size} />
    </span>
  );
}

/** Button on a tinted card. */
export const onTint = 'inline-flex items-center justify-center gap-2 min-h-11 px-4 rounded-full bg-card text-foreground text-sm font-semibold whitespace-nowrap hover:bg-segmented transition-colors cursor-pointer';
export const roundOnTint = 'size-11 shrink-0 rounded-full grid place-items-center bg-card text-foreground hover:bg-segmented transition-colors cursor-pointer';
export const noteTag = 'inline-flex items-center rounded-full bg-card px-2.5 py-1 text-xs font-semibold text-muted-foreground whitespace-nowrap';
