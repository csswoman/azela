'use client';

import React from 'react';
import { simulateGlucoseCurve } from '@/lib/nutrition/glucoseCurve';
import { Icon } from '@/components/ui/Icon';
import { InfoTooltip } from '@/components/ui/InfoTooltip';

interface GlucoseCurveChartProps {
  carbs: number;
  fiber?: number;
  sugars?: number;
  protein?: number;
  fat?: number;
  isEs: boolean;
}

export const GlucoseCurveChart: React.FC<GlucoseCurveChartProps> = ({
  carbs,
  fiber = 0,
  sugars = 0,
  protein = 0,
  fat = 0,
  isEs,
}) => {
  const gradientId = React.useId();
  const sim = simulateGlucoseCurve({ carbs, fiber, sugars, protein, fat });

  // SVG viewBox and chart bounds
  const width = 360;
  const height = 150;
  const padLeft = 34;
  const padRight = 16;
  const padTop = 18;
  const padBottom = 26;

  const chartW = width - padLeft - padRight;
  const chartH = height - padTop - padBottom;

  const minVal = 70;
  const maxVal = Math.max(160, sim.peak + 15);

  const getX = (t: number) => padLeft + (t / 180) * chartW;
  const getY = (val: number) => padTop + chartH - ((val - minVal) / (maxVal - minVal)) * chartH;

  // Build SVG path
  const pathD = sim.points.reduce((acc, p, idx) => {
    const x = getX(p.timeMinutes).toFixed(1);
    const y = getY(p.glucoseMgDl).toFixed(1);
    return idx === 0 ? `M ${x} ${y}` : `${acc} L ${x} ${y}`;
  }, '');

  // Fill area under the curve
  const areaD = `${pathD} L ${getX(180).toFixed(1)} ${getY(minVal).toFixed(1)} L ${getX(0).toFixed(1)} ${getY(minVal).toFixed(1)} Z`;

  // Color by spike risk
  const strokeColor =
    sim.spikeRisk === 'low'
      ? 'var(--leaf)'
      : sim.spikeRisk === 'moderate'
        ? 'var(--sun)'
        : 'var(--coral)';

  const riskBadge = {
    low: {
      text: isEs ? 'Elevación baja ilustrativa' : 'Illustrative low rise',
      cls: 'bg-leaf-soft text-leaf border-leaf/30',
      icon: 'check_circle',
    },
    moderate: {
      text: isEs ? 'Impacto moderado' : 'Moderate impact',
      cls: 'bg-sun/15 text-sun-ink border-sun/30',
      icon: 'info',
    },
    high: {
      text: isEs ? 'Elevación alta ilustrativa' : 'Illustrative high rise',
      cls: 'bg-coral/15 text-coral border-coral/30',
      icon: 'trending_up',
    },
  }[sim.spikeRisk];

  return (
    <div className="bg-card rounded-xl border border-border p-4 sm:p-5 flex flex-col gap-3">
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <h4 className="flex items-center gap-2 text-foreground text-sm sm:text-base font-semibold">
          <Icon name="show_chart" size={20} className="text-primary shrink-0" />
          <span>{isEs ? 'Curva de glucosa estimada' : 'Estimated glucose curve'}</span>
          <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold bg-secondary text-muted-foreground border border-border">
            {isEs ? 'Simulada' : 'Simulated'}
          </span>
          <InfoTooltip label={isEs ? 'Qué representa la curva' : 'What this curve shows'}>
            <p>
              {isEs
                ? 'Proyección estimada de respuesta glucémica durante las 3 horas posteriores a la comida. La fibra, proteína y grasas saludables amortiguan el pico. No es una lectura real de glucómetro ni CGM.'
                : 'Projected glucose response over 3 hours post-meal. Fiber, protein, and healthy fats blunt the spike. It is not a real glucometer or CGM reading.'}
            </p>
          </InfoTooltip>
        </h4>

        <span className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold border ${riskBadge.cls}`}>
          <Icon name={riskBadge.icon} size={14} weight="bold" />
          {riskBadge.text}
        </span>
      </div>

      <div className="relative w-full overflow-hidden">
        <svg viewBox={`0 0 ${width} ${height}`} className="w-full h-auto select-none" preserveAspectRatio="none">
          <defs>
            <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={strokeColor} stopOpacity="0.3" />
              <stop offset="100%" stopColor={strokeColor} stopOpacity="0.0" />
            </linearGradient>
          </defs>

          {/* Optimal target range background (80 - 110 mg/dL) */}
          <rect
            x={padLeft}
            y={getY(110)}
            width={chartW}
            height={getY(80) - getY(110)}
            fill="var(--leaf)"
            fillOpacity="0.08"
          />

          {/* Grid lines */}
          {[80, 110, 140].map((level) => (
            <g key={level}>
              <line
                x1={padLeft}
                y1={getY(level)}
                x2={width - padRight}
                y2={getY(level)}
                stroke="var(--border)"
                strokeDasharray="3 3"
                strokeWidth="1"
              />
              <text
                x={padLeft - 6}
                y={getY(level) + 3}
                textAnchor="end"
                className="text-[10px] fill-muted-foreground font-mono"
              >
                {level}
              </text>
            </g>
          ))}

          {/* Time axis ticks */}
          {[0, 60, 120, 180].map((t) => (
            <text
              key={t}
              x={getX(t)}
              y={height - 6}
              textAnchor={t === 0 ? 'start' : t === 180 ? 'end' : 'middle'}
              className="text-[10px] fill-muted-foreground font-mono"
            >
              {t === 0 ? '0' : `${t}m`}
            </text>
          ))}

          {/* Filled Area */}
          <path d={areaD} fill={`url(#${gradientId})`} />

          {/* Line Curve */}
          <path
            d={pathD}
            fill="none"
            stroke={strokeColor}
            strokeWidth="2.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />

          {/* Peak dot indicator */}
          <circle
            cx={getX(sim.peakTimeMinutes)}
            cy={getY(sim.peak)}
            r="4.5"
            fill="var(--card)"
            stroke={strokeColor}
            strokeWidth="2.5"
          />
        </svg>
      </div>

      <p className="text-xs text-muted-foreground">
        {isEs ? 'Simulación educativa de una respuesta hipotética. No predice tu glucosa ni sustituye a un sensor CGM. La banda sombreada es una referencia ilustrativa.' : 'Educational simulation of a hypothetical response. It does not predict your glucose or replace a CGM. The shaded band is illustrative.'}
      </p>
      <div className="flex items-center justify-between text-xs text-muted-foreground pt-1 border-t border-border/50">
        <span>
          {isEs ? 'Pico estimado:' : 'Estimated peak:'}{' '}
          <strong className="text-foreground font-semibold">~{sim.peak} mg/dL</strong> ({sim.peakTimeMinutes}m)
        </span>
        <span>
          {isEs ? 'Elevación:' : 'Rise:'}{' '}
          <strong className="text-foreground font-semibold">+{sim.riseMgDl} mg/dL</strong>
        </span>
      </div>
    </div>
  );
};
