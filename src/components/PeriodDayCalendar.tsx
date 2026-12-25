'use client';
import React, { useMemo, useState } from 'react';
import { useLanguage } from '@/i18n/LanguageContext';
import { Icon } from '@/components/ui/Icon';
import { addDays, daysBetween, parseLocalDate, toISODate } from '@/lib/cycle/cycleEngine';

interface PeriodDayCalendarProps {
  /** Days newly marked in this session (YYYY-MM-DD). */
  selected: string[];
  onChange: (days: string[]) => void;
  /** Days already saved. Shown filled and not editable here. */
  saved?: string[];
  /** Predicted ovulation / fertile days to highlight (YYYY-MM-DD). */
  fertileDays?: string[];
  ovulationDays?: string[];
  /**
   * Days on which the next period could start. Passing it (even empty) turns on the full-page look:
   * larger cells, solid saved days and a dot on the estimated ovulation.
   */
  possibleDays?: string[];
  /** First month displayed (defaults to the current month). */
  initialMonth?: Date;
  /**
   * 'period' marks bleeding days (default). 'spotting' and 'sex' toggle that marker on the tapped
   * day through onMarkerToggle instead.
   */
  mode?: CalendarMode;
  onMarkerToggle?: (iso: string) => void;
  /** Period mode: a saved bleeding day was tapped (e.g. to log its flow and pain). */
  onSavedDayClick?: (iso: string) => void;
  /** Days with bleeding intensity logged, mapped to their level, shown as a dot. */
  flowByDay?: Record<string, 'light' | 'medium' | 'heavy' | 'very_heavy'>;
  spottingDays?: string[];
  /** Days marked as bleeding whose classification is uncertain (does not count as a period). */
  uncertainDays?: string[];
  sexDays?: string[];
  /** Ovulation confirmed by a basal temperature shift (stronger than the calendar estimate). */
  confirmedOvulationDays?: string[];
  /** Width constraint for the calendar (defaults to a compact 360px). */
  className?: string;
}

export type CalendarMode = 'period' | 'spotting' | 'uncertain' | 'sex';

const MAX_RANGE_DAYS = 10;

/**
 * Month calendar for marking bleeding days. Click a day to mark it, click a later day to fill the
 * range between them, click a marked day to unmark it. Future days can be viewed (predictions) but not marked.
 */
export const PeriodDayCalendar: React.FC<PeriodDayCalendarProps> = ({
  selected, onChange, saved = [], fertileDays = [], ovulationDays = [], possibleDays, initialMonth,
  mode = 'period', onMarkerToggle, onSavedDayClick, flowByDay = {}, spottingDays = [], uncertainDays = [], sexDays = [], confirmedOvulationDays = [],
  className = 'max-w-[360px]',
}) => {
  const { language, t } = useLanguage();
  const locale = language === 'es' ? 'es' : 'en';
  const today = useMemo(() => {
    const n = new Date();
    return new Date(n.getFullYear(), n.getMonth(), n.getDate());
  }, []);
  const todayIso = toISODate(today);
  const [month, setMonth] = useState(() => {
    const base = initialMonth ?? today;
    return new Date(base.getFullYear(), base.getMonth(), 1);
  });
  const [anchor, setAnchor] = useState<string | null>(null);

  const selectedSet = useMemo(() => new Set(selected), [selected]);
  const savedSet = useMemo(() => new Set(saved), [saved]);
  const fertileSet = useMemo(() => new Set(fertileDays), [fertileDays]);
  const ovulationSet = useMemo(() => new Set(ovulationDays), [ovulationDays]);
  const possibleSet = useMemo(() => new Set(possibleDays), [possibleDays]);
  const page = possibleDays !== undefined;
  const spottingSet = useMemo(() => new Set(spottingDays), [spottingDays]);
  const uncertainSet = useMemo(() => new Set(uncertainDays), [uncertainDays]);
  const sexSet = useMemo(() => new Set(sexDays), [sexDays]);
  const confirmedSet = useMemo(() => new Set(confirmedOvulationDays), [confirmedOvulationDays]);
  const es = locale === 'es';

  const rawMonthLabel = new Intl.DateTimeFormat(locale, { month: 'long', year: 'numeric' }).format(month);
  // Capitalize only the first letter ("Noviembre de 2026", not "Noviembre De 2026").
  const monthLabel = rawMonthLabel.charAt(0).toUpperCase() + rawMonthLabel.slice(1);
  // Spanish calendars start the week on Monday; English ones on Sunday.
  const weekStart = es ? 1 : 0;
  const weekdays = useMemo(() => {
    // 2023-01-01 is a Sunday
    const fmt = new Intl.DateTimeFormat(locale, { weekday: 'narrow' });
    return Array.from({ length: 7 }, (_, i) => fmt.format(new Date(2023, 0, 1 + weekStart + i)));
  }, [locale, weekStart]);

  const leading = (month.getDay() - weekStart + 7) % 7;
  const daysInMonth = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate();
  const cells: (string | null)[] = [
    ...Array.from({ length: leading }, () => null),
    ...Array.from({ length: daysInMonth }, (_, i) => toISODate(new Date(month.getFullYear(), month.getMonth(), i + 1))),
  ];
  const isNextDisabled = new Date(month.getFullYear(), month.getMonth() + 1, 1) > new Date(today.getFullYear(), today.getMonth() + 3, 1);
  const isCurrentMonth = month.getFullYear() === today.getFullYear() && month.getMonth() === today.getMonth();

  const isBleeding = (iso: string | null | undefined) => !!iso && (savedSet.has(iso) || selectedSet.has(iso));
  const isPossible = (iso: string | null | undefined) => !!iso && !isBleeding(iso) && possibleSet.has(iso);
  const isFertileish = (iso: string | null | undefined) => !!iso && !isBleeding(iso) && !isPossible(iso) && (fertileSet.has(iso) || ovulationSet.has(iso));

  const handleDay = (iso: string) => {
    if (mode !== 'period') {
      // Spotting and uncertain bleeding sit outside a confirmed period day.
      if ((mode === 'spotting' || mode === 'uncertain') && (savedSet.has(iso) || selectedSet.has(iso))) return;
      onMarkerToggle?.(iso);
      return;
    }
    if (savedSet.has(iso)) {
      onSavedDayClick?.(iso);
      return;
    }
    if (selectedSet.has(iso)) {
      onChange(selected.filter((d) => d !== iso));
      setAnchor(null);
      return;
    }
    if (anchor) {
      const span = daysBetween(parseLocalDate(anchor), parseLocalDate(iso));
      if (span > 0 && span < MAX_RANGE_DAYS) {
        const range = Array.from({ length: span + 1 }, (_, i) => toISODate(addDays(parseLocalDate(anchor), i)))
          .filter((d) => !savedSet.has(d));
        onChange(Array.from(new Set([...selected, ...range])).sort());
        setAnchor(null);
        return;
      }
    }
    onChange([...selected, iso].sort());
    setAnchor(iso);
  };

  const navBtn = 'size-11 inline-flex items-center justify-center rounded-full bg-secondary text-foreground hover:bg-border-separator transition-colors disabled:opacity-30 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring';

  return (
    <div className={`w-full ${className}`}>
      <div className="flex items-center justify-between gap-2 mb-3">
        <button
          type="button"
          onClick={() => setMonth(new Date(month.getFullYear(), month.getMonth() - 1, 1))}
          className={navBtn}
          aria-label={t.previousMonth}
        >
          <Icon name="chevron_left" size={18} />
        </button>
        <div className="flex flex-col items-center leading-tight">
          <p className="text-base font-semibold tracking-tight text-foreground" aria-live="polite">{monthLabel}</p>
          {!isCurrentMonth && (
            <button
              type="button"
              onClick={() => setMonth(new Date(today.getFullYear(), today.getMonth(), 1))}
              className="min-h-6 px-2 text-[13px] font-semibold text-vino hover:underline"
            >
              {es ? 'Volver a hoy' : 'Back to today'}
            </button>
          )}
        </div>
        <button
          type="button"
          disabled={isNextDisabled}
          onClick={() => setMonth(new Date(month.getFullYear(), month.getMonth() + 1, 1))}
          className={navBtn}
          aria-label={t.nextMonth}
        >
          <Icon name="chevron_right" size={18} />
        </button>
      </div>

      <div className="grid grid-cols-7 gap-y-1 text-foreground">
        {weekdays.map((d, i) => (
          <div key={i} className="text-center text-[13px] font-medium text-muted-foreground pb-2">{d}</div>
        ))}
        {cells.map((iso, i) => {
          if (!iso) return <div key={`b${i}`} />;
          const col = i % 7;
          const future = parseLocalDate(iso) > today;
          const isToday = iso === todayIso;
          const isSaved = savedSet.has(iso);
          const isSelected = selectedSet.has(iso);
          const isOvulation = ovulationSet.has(iso);
          const isConfirmed = confirmedSet.has(iso);
          const isFertile = fertileSet.has(iso);
          const hasSpotting = spottingSet.has(iso);
          const hasUncertain = uncertainSet.has(iso);
          const hasSex = sexSet.has(iso);
          const flow = flowByDay[iso];

          // Connected range band behind consecutive days in the same week row.
          const bleeding = isSaved || isSelected;
          const possible = isPossible(iso);
          const fertileish = isFertileish(iso);
          const prev = col > 0 ? cells[i - 1] : null;
          const next = col < 6 ? cells[i + 1] : null;
          // Selected days join only each other so new days read as one solid run.
          const joinPrev = isSelected ? selectedSet.has(prev ?? '') : isSaved ? savedSet.has(prev ?? '') : possible ? isPossible(prev) : fertileish && isFertileish(prev);
          const joinNext = isSelected ? selectedSet.has(next ?? '') : isSaved ? savedSet.has(next ?? '') : possible ? isPossible(next) : fertileish && isFertileish(next);

          // The band is the day's background; its ends round off where the run stops.
          let band = '';
          if (isSelected) band = page ? 'bg-foreground' : 'bg-rosa';
          else if (isSaved) band = page ? 'bg-primary' : 'bg-rosa-soft';
          else if (hasUncertain) band = 'bg-durazno-soft border border-dashed border-durazno/70';
          else if (possible) band = 'bg-rosa-soft';
          else if (fertileish) band = page ? 'bg-verde-soft-alt' : 'bg-verde-soft';
          const bandShape = band ? `${joinPrev ? '' : 'rounded-l-full'} ${joinNext ? '' : 'rounded-r-full'}` : '';

          let cls = 'text-foreground hover:bg-secondary';
          if (isSelected) cls = page ? 'text-background font-semibold' : 'text-white font-semibold';
          else if (isSaved && page) cls = `text-primary-foreground font-semibold ${mode === 'period' ? 'hover:bg-foreground/10' : ''}`;
          else if (isSaved) cls = `text-vino font-semibold ${mode === 'period' ? 'hover:bg-rosa/15' : ''}`;
          else if (hasUncertain) cls = 'text-durazno-ink font-semibold';
          else if (possible && !isConfirmed) cls = 'text-vino font-medium';
          else if (isConfirmed) cls = 'text-verde-ink font-bold ring-2 ring-verde';
          else if (isOvulation) cls = 'text-verde-ink font-bold';
          else if (isFertile) cls = 'text-verde-ink font-medium';
          if (future) cls += ' cursor-not-allowed';
          const todayCls = !isToday || isSelected ? '' : page ? `ring-2 font-bold ${isSaved ? 'ring-card' : 'ring-foreground'}` : 'ring-2 ring-vino font-bold text-vino';
          const onDark = page ? isSelected || isSaved : isSelected;
          const mark = isSelected && page ? 'bg-background' : onDark ? (page ? 'bg-primary-foreground' : 'bg-white') : 'bg-vino';
          const seen = page && isOvulation && !bleeding && !hasSpotting;

          return (
            <div key={iso} className={`relative flex items-center justify-center ${page ? 'h-12 lg:h-14' : 'h-12'}`}>
              {band && <span aria-hidden="true" className={`absolute inset-x-0 ${page ? 'inset-y-0.5 lg:inset-y-1.5' : 'inset-y-0'} ${band} ${bandShape}`} />}
              <button
                type="button"
                disabled={future}
                onClick={() => handleDay(iso)}
                aria-pressed={bleeding || undefined}
                aria-label={[
                  iso,
                  isToday ? (es ? 'hoy' : 'today') : '',
                  isSaved ? (es ? 'regla guardada' : 'saved period') : isSelected ? (es ? 'marcado' : 'marked') : '',
                  possible ? (es ? 'posible regla' : 'possible period') : '',
                  hasSpotting ? (es ? 'manchado' : 'spotting') : '',
                  hasUncertain ? (es ? 'sangrado incierto' : 'uncertain bleeding') : '',
                  hasSex ? (es ? 'relación sexual' : 'sexual activity') : '',
                  isConfirmed ? (es ? 'cambio de temperatura compatible con posible ovulación' : 'temperature shift compatible with possible ovulation') : isOvulation ? (es ? 'ovulación estimada' : 'estimated ovulation') : isFertile ? (es ? 'ventana fértil' : 'fertile window') : '',
                ].filter(Boolean).join(', ')}
                className={`relative z-10 size-11 flex items-center justify-center rounded-full text-[15px] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${cls} ${todayCls} ${future && !fertileish && !possible && !isToday ? 'text-text-tertiary/70' : ''} ${anchor === iso ? 'ring-2 ring-vino ring-offset-2 ring-offset-card' : ''}`}
              >
                {Number(iso.slice(8))}
                {flow && <span className={`absolute bottom-1 left-1/2 -translate-x-1/2 rounded-full ${mark} ${flow === 'very_heavy' ? 'w-4 h-1' : flow === 'heavy' ? 'w-3 h-1' : flow === 'medium' ? 'size-1' : 'size-1 opacity-60'}`} />}
                {hasSpotting && <span className="absolute bottom-1 left-1/2 -translate-x-1/2 size-1.5 rounded-full bg-rosa" />}
                {seen && <span className="absolute bottom-1 left-1/2 -translate-x-1/2 size-1.5 rounded-full bg-lila" />}
                {hasSex && <Icon name="favorite" weight="fill" size={9} className={`absolute top-1 left-1/2 -translate-x-1/2 ${onDark ? '' : 'text-vino'}`} />}
              </button>
            </div>
          );
        })}
      </div>

      <div className="flex flex-wrap gap-x-4 gap-y-2 mt-4 text-[13px] text-muted-foreground">
        {saved.length > 0 && <span className="flex items-center gap-1.5"><span className={`h-2.5 w-4 rounded-full ${page ? 'bg-primary' : 'bg-rosa-soft'}`} />{page ? (es ? 'Regla' : 'Period') : es ? 'Regla guardada' : 'Saved period'}</span>}
        {(!page || selected.length > 0) && <span className="flex items-center gap-1.5"><span className={`h-2.5 w-4 rounded-full ${page ? 'bg-foreground' : 'bg-rosa'}`} />{es ? 'Nueva' : 'New'}</span>}
        {possibleSet.size > 0 && <span className="flex items-center gap-1.5"><span className="h-2.5 w-4 rounded-full bg-rosa-soft" />{es ? 'Posible regla' : 'Possible period'}</span>}
        {fertileDays.length > 0 && <span className="flex items-center gap-1.5"><span className="h-2.5 w-4 rounded-full bg-verde-soft-alt" />{t.legendFertile}</span>}
        {page && ovulationDays.length > 0 && <span className="flex items-center gap-1.5"><span className="size-1.5 rounded-full bg-lila" />{t.ovulationLabel}</span>}
        {confirmedOvulationDays.length > 0 && <span className="flex items-center gap-1.5"><span className="size-3 rounded-full ring-2 ring-verde" />{es ? 'Cambio de temperatura compatible con una posible ovulación' : 'Temp. shift compatible with possible ovulation'}</span>}
        {Object.keys(flowByDay).length > 0 && <span className="flex items-center gap-1.5"><span className="h-1 w-3 rounded-full bg-vino" />{es ? 'Intensidad' : 'Intensity'}</span>}
        {spottingDays.length > 0 && <span className="flex items-center gap-1.5"><span className="size-1.5 rounded-full bg-rosa" />{es ? 'Manchado' : 'Spotting'}</span>}
        {uncertainDays.length > 0 && <span className="flex items-center gap-1.5"><span className="h-2.5 w-4 rounded-full bg-durazno-soft border border-dashed border-durazno" />{es ? 'Sangrado incierto' : 'Uncertain bleeding'}</span>}
        {sexDays.length > 0 && <span className="flex items-center gap-1.5"><Icon name="favorite" weight="fill" size={11} className="text-vino" />{es ? 'Intimidad' : 'Sex'}</span>}
        <span className="flex items-center gap-1.5"><span className={`size-3 rounded-full ring-2 ${page ? 'ring-foreground' : 'ring-vino'}`} />{es ? 'Hoy' : 'Today'}</span>
      </div>
    </div>
  );
};

export default PeriodDayCalendar;
