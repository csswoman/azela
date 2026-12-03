'use client';
import React from 'react';
import Link from 'next/link';
import { Icon } from '@/components/ui/Icon';
import { useCycleInfo } from '@/hooks/useCycleInfo';
import { CyclePhase } from '@/types';
import type { Lang } from './ui';

const PHASE: Record<CyclePhase, { es: string; en: string }> = {
  [CyclePhase.MENSTRUAL]: { es: 'Menstrual', en: 'Menstrual' },
  [CyclePhase.FOLLICULAR]: { es: 'Folicular', en: 'Follicular' },
  [CyclePhase.OVULATION]: { es: 'Ovulación', en: 'Ovulation' },
  [CyclePhase.LUTEAL]: { es: 'Lútea', en: 'Luteal' },
};

/** "Kit de PMOS" title, cycle phase chip, a subtitle per tab and the daily-log shortcut. */
export const PMOSHeader: React.FC<{ lang: Lang; subtitle: string; showLogCta: boolean }> = ({ lang, subtitle, showLogCta }) => {
  const { cycleInfo } = useCycleInfo();
  const es = lang === 'es';
  return (
    <header className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
      <div className="flex flex-col gap-1 min-w-0">
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="text-foreground text-3xl sm:text-4xl font-semibold tracking-tight">{es ? 'Kit de PMOS' : 'PMOS kit'}</h1>
          {cycleInfo && (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-verde-soft text-verde-ink px-3 py-1 text-sm font-semibold">
              <Icon name="eco" size={16} />
              {cycleInfo.paused
                ? (es ? 'Modo embarazo' : 'Pregnancy mode')
                : `${PHASE[cycleInfo.phase as CyclePhase]?.[lang] ?? cycleInfo.phase} · ${es ? 'día' : 'day'} ${cycleInfo.cycleDay}`}
            </span>
          )}
        </div>
        <p className="text-muted-foreground text-base text-pretty">{subtitle}</p>
      </div>
      {showLogCta && (
        <Link href="/log?tab=symptoms"
          className="inline-flex shrink-0 items-center justify-center gap-2 min-h-12 px-6 rounded-full bg-primary text-primary-foreground text-base font-semibold hover:bg-primary-hover transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary">
          <Icon name="edit_note" size={20} />
          {es ? 'Ir al registro diario' : 'Go to daily log'}
        </Link>
      )}
    </header>
  );
};

export default PMOSHeader;
