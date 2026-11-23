'use client';

import React from 'react';
import { Icon } from '@/components/ui/Icon';
import { InfoTooltip } from '@/components/ui/InfoTooltip';

export type GlycemicGrade = 'A' | 'B' | 'C' | 'D';

interface GlycemicScoreBadgeProps {
  scoreValue: number; // 1 to 10
  isEs: boolean;
}

export function computeGlycemicGrade(scoreValue: number): {
  grade: GlycemicGrade;
  titleEs: string;
  titleEn: string;
  descEs: string;
  descEn: string;
  colorCls: string;
  bgCls: string;
  borderCls: string;
} {
  if (scoreValue >= 8) {
    return {
      grade: 'A',
      titleEs: 'Carga relativa baja',
      titleEn: 'Low relative load',
      descEs: 'Menor carga de carbohidratos según los datos disponibles.',
      descEn: 'Lower carbohydrate load based on the available data.',
      colorCls: 'text-leaf',
      bgCls: 'bg-leaf-soft',
      borderCls: 'border-leaf/30',
    };
  }
  if (scoreValue >= 6) {
    return {
      grade: 'B',
      titleEs: 'Balance favorable',
      titleEn: 'Favorable balance',
      descEs: 'La fibra y otros macronutrientes contribuyen al balance.',
      descEn: 'Fiber and other macronutrients contribute to the balance.',
      colorCls: 'text-leaf',
      bgCls: 'bg-leaf-soft',
      borderCls: 'border-leaf/30',
    };
  }
  if (scoreValue >= 4) {
    return {
      grade: 'C',
      titleEs: 'Carga relativa moderada',
      titleEn: 'Moderate relative load',
      descEs: 'Puedes acompañar la comida con una fuente de fibra o proteína.',
      descEn: 'You can pair the meal with a source of fiber or protein.',
      colorCls: 'text-sun-ink',
      bgCls: 'bg-sun/15',
      borderCls: 'border-sun/30',
    };
  }
  return {
    grade: 'D',
    titleEs: 'Carga relativa alta',
    titleEn: 'High relative load',
    descEs: 'Mayor proporción de carbohidratos frente a la fibra y otros macronutrientes.',
    descEn: 'Higher share of carbohydrates relative to fiber and other macronutrients.',
    colorCls: 'text-coral',
    bgCls: 'bg-coral/15',
    borderCls: 'border-coral/30',
  };
}

export const GlycemicScoreBadge: React.FC<GlycemicScoreBadgeProps> = ({ scoreValue, isEs }) => {
  const info = computeGlycemicGrade(scoreValue);

  return (
    <div className={`flex items-center gap-3 p-3 rounded-xl border ${info.borderCls} ${info.bgCls}`}>
      <div className={`size-11 rounded-xl bg-card border ${info.borderCls} flex items-center justify-center font-bold text-2xl ${info.colorCls} shadow-sm shrink-0`}>
        {info.grade}
      </div>
      <div className="flex flex-col min-w-0">
        <div className="flex items-center gap-1.5">
          <span className={`text-sm font-bold ${info.colorCls}`}>
            {isEs ? info.titleEs : info.titleEn}
          </span>
          <InfoTooltip label={isEs ? 'Qué significa el grado' : 'What this grade means'}>
            <p>
              {isEs
                ? 'Calificación educativa de A a D basada en carbohidratos, fibra y el balance de macronutrientes.'
                : 'An educational A to D grade based on carbohydrates, fiber, and macronutrient balance.'}
            </p>
          </InfoTooltip>
        </div>
        <p className="text-xs text-muted-foreground text-pretty">
          {isEs ? info.descEs : info.descEn}
        </p>
      </div>
    </div>
  );
};
