'use client';
import React, { useMemo, useState } from 'react';
import { Icon } from '@/components/ui/Icon';
import { daysBetween, parseLocalDate } from '@/lib/cycle/cycleEngine';
import { NORMAL_CYCLE_MAX, NORMAL_CYCLE_MIN } from '@/lib/cycle/cycleAnalysis';

export interface OverlayCyclePeriod {
  id: string;
  start_date: string;
  end_date: string | null;
}

export interface OverlayEnergyLog {
  date: string;
  energy_level: number | null;
}

interface CycleOverlayCardProps {
  periods: OverlayCyclePeriod[];
  lang: 'es' | 'en';
  /** Optional daily logs used to overlay energy curves aligned from Day 1. */
  energyLogs?: OverlayEnergyLog[];
  /** Hides numeric values when no-numbers mode is enabled. */
  hideNumbers?: boolean;
}

interface OverlayCycle {
  id: string;
  start: string;
  nextStart: string;
  length: number;
  bleedDays: number;
  label: string;
}

interface EnergyPoint {
  day: number;
  value: number;
}

const SERIES_COLORS = [
  { track: 'bg-rosa/20', bleed: 'bg-rosa', chip: 'bg-rosa-soft border-rosa text-vino', stroke: 'var(--rosa)' },
  { track: 'bg-lila/20', bleed: 'bg-lila', chip: 'bg-lila-soft border-lila text-lila-ink', stroke: 'var(--lila)' },
  { track: 'bg-agua/20', bleed: 'bg-agua', chip: 'bg-agua-soft border-agua text-agua-ink', stroke: 'var(--agua)' },
  { track: 'bg-durazno/20', bleed: 'bg-durazno', chip: 'bg-durazno-soft border-durazno text-durazno-ink', stroke: 'var(--durazno)' },
  { track: 'bg-verde/20', bleed: 'bg-verde', chip: 'bg-verde-soft border-verde text-verde-ink', stroke: 'var(--verde)' },
  { track: 'bg-foreground/10', bleed: 'bg-foreground/60', chip: 'bg-secondary border-foreground/40 text-foreground', stroke: 'var(--foreground)' },
] as const;

const MAX_CYCLES = 6;
const DEFAULT_SELECTED = 4;

/**
 * Overlays completed cycles aligned from Day 1 on a shared horizontal axis so users
 * can compare total cycle length, bleeding span, and optional daily energy curves.
 */
export const CycleOverlayCard: React.FC<CycleOverlayCardProps> = ({ periods, lang, energyLogs, hideNumbers = false }) => {
  const es = lang === 'es';
  const monthFmt = useMemo(
    () => new Intl.DateTimeFormat(lang, { month: 'short', year: '2-digit' }),
    [lang],
  );

  const cycles = useMemo<OverlayCycle[]>(() => {
    const sorted = [...periods].sort((a, b) => a.start_date.localeCompare(b.start_date));
    const unique: OverlayCyclePeriod[] = [];
    for (const p of sorted) {
      const start = p.start_date.slice(0, 10);
      if (unique.length && unique[unique.length - 1].start_date.slice(0, 10) === start) continue;
      unique.push({ ...p, start_date: start });
    }
    const out: OverlayCycle[] = [];
    for (let i = 0; i < unique.length - 1; i++) {
      const cur = unique[i];
      const next = unique[i + 1];
      const length = daysBetween(parseLocalDate(cur.start_date), parseLocalDate(next.start_date));
      if (length < 1) continue;
      const bleedDays = cur.end_date
        ? Math.max(1, daysBetween(parseLocalDate(cur.start_date), parseLocalDate(cur.end_date)) + 1)
        : 1;
      const rawLabel = monthFmt.format(parseLocalDate(cur.start_date)).replace('.', '');
      out.push({
        id: cur.id,
        start: cur.start_date,
        nextStart: next.start_date,
        length,
        bleedDays: Math.min(bleedDays, length),
        label: rawLabel.charAt(0).toUpperCase() + rawLabel.slice(1),
      });
    }
    return out.slice(-MAX_CYCLES);
  }, [periods, monthFmt]);

  const [hiddenIds, setHiddenIds] = useState<string[]>([]);
  const visible = useMemo(() => {
    const selected = cycles.filter((c) => !hiddenIds.includes(c.id));
    if (selected.length > 0) return selected;
    return cycles.slice(-DEFAULT_SELECTED);
  }, [cycles, hiddenIds]);

  const defaultHidden = useMemo(() => {
    if (cycles.length <= DEFAULT_SELECTED) return new Set<string>();
    return new Set(cycles.slice(0, cycles.length - DEFAULT_SELECTED).map((c) => c.id));
  }, [cycles]);

  const isSelected = (id: string) => {
    if (hiddenIds.length === 0) return !defaultHidden.has(id);
    return !hiddenIds.includes(id);
  };

  const activeCycles = useMemo(
    () => cycles.filter((c) => isSelected(c.id)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [cycles, hiddenIds, defaultHidden],
  );

  const energyByCycle = useMemo(() => {
    const map = new Map<string, EnergyPoint[]>();
    if (!energyLogs?.length) return map;
    const validLogs = energyLogs
      .filter((l): l is { date: string; energy_level: number } => typeof l.energy_level === 'number' && Number.isFinite(l.energy_level))
      .map((l) => ({ iso: l.date.slice(0, 10), value: Math.max(1, Math.min(10, l.energy_level)) }));
    if (!validLogs.length) return map;

    for (const c of cycles) {
      const startDate = parseLocalDate(c.start);
      const pts = validLogs
        .filter((l) => l.iso >= c.start && l.iso < c.nextStart)
        .map((l) => ({
          day: daysBetween(startDate, parseLocalDate(l.iso)) + 1,
          value: l.value,
        }))
        .sort((a, b) => a.day - b.day);
      if (pts.length > 0) map.set(c.id, pts);
    }
    return map;
  }, [cycles, energyLogs]);

  const hasEnergyOverlay = useMemo(
    () => activeCycles.some((c) => (energyByCycle.get(c.id)?.length ?? 0) >= 2),
    [activeCycles, energyByCycle],
  );

  const toggleCycle = (id: string) => {
    const currentIds = activeCycles.map((c) => c.id);
    const has = currentIds.includes(id);
    if (has && currentIds.length === 1) return; // keep at least one cycle visible
    const nextActive = has ? currentIds.filter((x) => x !== id) : [...currentIds, id];
    setHiddenIds(cycles.filter((c) => !nextActive.includes(c.id)).map((c) => c.id));
  };

  if (cycles.length < 2) return null;

  const maxDay = Math.max(NORMAL_CYCLE_MAX + 5, ...activeCycles.map((c) => c.length));
  const minPct = (NORMAL_CYCLE_MIN / maxDay) * 100;
  const maxPct = (NORMAL_CYCLE_MAX / maxDay) * 100;
  const ticks = [1, 14, NORMAL_CYCLE_MIN, NORMAL_CYCLE_MAX, maxDay].filter(
    (v, i, arr) => v <= maxDay && arr.indexOf(v) === i && (i === 0 || v - arr[i - 1] >= 5),
  );

  return (
    <section
      className="bg-card rounded-card p-5 sm:p-7 flex flex-col gap-5"
      aria-labelledby="cycle-overlay-title"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex flex-col gap-0.5">
          <h3 id="cycle-overlay-title" className="font-semibold tracking-tight text-foreground text-lg flex items-center gap-2">
            <Icon name="stacked_line_chart" size={20} className="text-rosa" />
            {es ? 'Comparar ciclos completos' : 'Compare full cycles'}
          </h3>
          <p className="text-sm text-muted-foreground">
            {es
              ? 'Alineados desde el día 1 para ver cómo cambian su duración y tus días de sangrado.'
              : 'Aligned from day 1 so you can compare total length and bleeding days.'}
          </p>
        </div>
        <span className="text-xs font-semibold text-text-tertiary tabular-nums">
          {es ? `${activeCycles.length} de ${cycles.length} ciclos` : `${activeCycles.length} of ${cycles.length} cycles`}
        </span>
      </div>

      <div className="flex flex-wrap gap-2" role="group" aria-label={es ? 'Seleccionar ciclos' : 'Select cycles'}>
        {cycles.map((c, idx) => {
          const style = SERIES_COLORS[idx % SERIES_COLORS.length];
          const on = isSelected(c.id);
          return (
            <button
              key={c.id}
              type="button"
              aria-pressed={on}
              onClick={() => toggleCycle(c.id)}
              className={`min-h-10 rounded-full border px-3.5 text-sm transition-colors cursor-pointer tabular-nums ${
                on
                  ? `${style.chip} border-[1.5px] font-semibold`
                  : 'border-border-separator bg-secondary text-muted-foreground hover:text-foreground'
              }`}
            >
              {c.label} · {c.length} d
            </button>
          );
        })}
      </div>

      <div className="flex flex-col gap-2">
        <div className="relative flex flex-col gap-3 rounded-2xl bg-secondary p-4 pt-6">
          {/* Reference band for the usual 21–35 day range */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute top-4 bottom-4 rounded-lg bg-verde-soft/70 border-x border-dashed border-verde/45"
            style={{ left: `calc(4.5rem + (100% - 7.5rem) * ${minPct / 100})`, width: `calc((100% - 7.5rem) * ${(maxPct - minPct) / 100})` }}
          >
            <span className="absolute -top-3.5 left-1/2 -translate-x-1/2 whitespace-nowrap text-xs font-medium text-verde-ink">
              {NORMAL_CYCLE_MIN}–{NORMAL_CYCLE_MAX} d
            </span>
          </div>

          {visible
            .filter((c) => isSelected(c.id))
            .map((c) => {
              const colorIdx = cycles.findIndex((x) => x.id === c.id);
              const style = SERIES_COLORS[(colorIdx >= 0 ? colorIdx : 0) % SERIES_COLORS.length];
              const widthPct = Math.min(100, (c.length / maxDay) * 100);
              const bleedPct = Math.min(100, (c.bleedDays / c.length) * 100);
              return (
                <div key={c.id} className="relative z-10 grid grid-cols-[4rem_1fr_2.5rem] items-center gap-2">
                  <span className="text-xs font-semibold text-foreground truncate">{c.label}</span>
                  <div className="relative h-6 w-full flex items-center">
                    <div
                      className={`h-4 rounded-full overflow-hidden flex ${style.track}`}
                      style={{ width: `${widthPct}%` }}
                      title={`${c.label}: ${c.length} ${es ? 'días' : 'days'} (${c.bleedDays} ${es ? 'días de sangrado' : 'bleeding days'})`}
                    >
                      <span className={`h-full shrink-0 ${style.bleed}`} style={{ width: `${bleedPct}%` }} />
                    </div>
                  </div>
                  <span className="text-right text-xs font-semibold tabular-nums text-foreground">{c.length} d</span>
                </div>
              );
            })}

          <div className="relative z-10 grid grid-cols-[4rem_1fr_2.5rem] items-center gap-2 pt-1 border-t border-border-separator">
            <span className="text-xs text-text-tertiary">{es ? 'Día' : 'Day'}</span>
            <div className="relative h-4 text-xs text-text-tertiary tabular-nums">
              {ticks.map((tick) => (
                <span
                  key={tick}
                  className="absolute -translate-x-1/2 first:translate-x-0 last:-translate-x-full"
                  style={{ left: `${(tick / maxDay) * 100}%` }}
                >
                  {tick}
                </span>
              ))}
            </div>
            <span />
          </div>
        </div>

        <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground" aria-hidden="true">
          <span className="flex items-center gap-1.5">
            <span className="h-2.5 w-4 rounded-full bg-rosa" />
            {es ? 'Días de sangrado' : 'Bleeding days'}
          </span>
          <span className="flex items-center gap-1.5">
            <span className="h-2.5 w-4 rounded-full bg-rosa/20" />
            {es ? 'Resto del ciclo' : 'Rest of cycle'}
          </span>
          <span className="flex items-center gap-1.5">
            <span className="h-2.5 w-4 rounded-sm bg-verde-soft border border-dashed border-verde/60" />
            {es ? `Rango habitual (${NORMAL_CYCLE_MIN}–${NORMAL_CYCLE_MAX} días)` : `Usual range (${NORMAL_CYCLE_MIN}–${NORMAL_CYCLE_MAX} days)`}
          </span>
        </div>
      </div>

      {hasEnergyOverlay && (
        <div className="flex flex-col gap-2">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h4 className="text-sm font-semibold text-foreground">
              {es ? 'Energía superpuesta por día de ciclo' : 'Overlaid energy by cycle day'}
            </h4>
            <span className="text-xs text-muted-foreground">
              {es ? 'Escala cualitativa de baja a alta' : 'Low to high energy'}
            </span>
          </div>
          <div className="rounded-2xl bg-secondary p-4">
            <svg
              viewBox="0 0 600 180"
              className="w-full h-44 overflow-visible"
              role="img"
              aria-label={es ? 'Curvas de energía superpuestas por día del ciclo' : 'Overlaid energy curves by cycle day'}
            >
              {/* Subtle reference lines */}
              {[1, 5.5, 10].map((v) => {
                const y = 16 + ((10 - v) / 9) * 136;
                return (
                  <line
                    key={v}
                    x1="36"
                    x2="588"
                    y1={y}
                    y2={y}
                    stroke="var(--border-separator)"
                    strokeDasharray={v === 5.5 ? '4 4' : undefined}
                    strokeWidth="1"
                  />
                );
              })}
              {/* Reference band 21–35 days */}
              <rect
                x={36 + ((NORMAL_CYCLE_MIN - 1) / Math.max(1, maxDay - 1)) * 552}
                y="12"
                width={Math.max(2, ((NORMAL_CYCLE_MAX - NORMAL_CYCLE_MIN) / Math.max(1, maxDay - 1)) * 552)}
                height="144"
                rx="4"
                fill="var(--verde-soft)"
                opacity="0.6"
              />
              {/* Y labels */}
              <text x="28" y="20" textAnchor="end" fontSize="12" fill="var(--text-tertiary)">
                {hideNumbers ? (es ? 'Alta' : 'High') : '10'}
              </text>
              <text x="28" y="156" textAnchor="end" fontSize="12" fill="var(--text-tertiary)">
                {hideNumbers ? (es ? 'Baja' : 'Low') : '1'}
              </text>
              {/* Cycle polylines */}
              {activeCycles.map((c) => {
                const pts = energyByCycle.get(c.id) ?? [];
                if (pts.length < 2) return null;
                const colorIdx = cycles.findIndex((x) => x.id === c.id);
                const style = SERIES_COLORS[(colorIdx >= 0 ? colorIdx : 0) % SERIES_COLORS.length];
                const toX = (day: number) => 36 + ((day - 1) / Math.max(1, maxDay - 1)) * 552;
                const toY = (val: number) => 16 + ((10 - val) / 9) * 136;
                const d = pts.map((p, i) => `${i === 0 ? 'M' : 'L'} ${toX(p.day).toFixed(1)} ${toY(p.value).toFixed(1)}`).join(' ');
                return (
                  <g key={c.id}>
                    <path
                      d={d}
                      fill="none"
                      stroke={style.stroke}
                      strokeWidth="2.5"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                    {pts.map((p) => (
                      <circle key={p.day} cx={toX(p.day)} cy={toY(p.value)} r="3" fill={style.stroke} />
                    ))}
                  </g>
                );
              })}
              {/* X axis labels */}
              {ticks.map((tick) => {
                const x = 36 + ((tick - 1) / Math.max(1, maxDay - 1)) * 552;
                return (
                  <text key={tick} x={x} y="174" textAnchor="middle" fontSize="12" fill="var(--text-tertiary)">
                    {tick}
                  </text>
                );
              })}
            </svg>
          </div>
        </div>
      )}

      <table className="sr-only">
        <caption>{es ? 'Comparación de ciclos completos' : 'Full cycle comparison'}</caption>
        <thead>
          <tr>
            <th>{es ? 'Inicio' : 'Start'}</th>
            <th>{es ? 'Duración (días)' : 'Length (days)'}</th>
            <th>{es ? 'Días de sangrado' : 'Bleeding days'}</th>
          </tr>
        </thead>
        <tbody>
          {activeCycles.map((c) => (
            <tr key={c.id}>
              <td>{c.start}</td>
              <td>{c.length}</td>
              <td>{c.bleedDays}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
};

export default CycleOverlayCard;
