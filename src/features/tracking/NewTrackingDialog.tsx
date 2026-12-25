'use client';

import React, { useEffect, useId, useRef, useState } from 'react';
import { Dialog } from '@/components/ui/Dialog';
import { Icon } from '@/components/ui/Icon';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import { IconPicker } from '@/features/health/visit/ui';
import { chip, field, primaryBtn, shortDate, toneVars, type Lang } from '@/features/skincare/ui';
import { SYMPTOM_CATALOG, SYMPTOM_GROUPS, symptomLabel, type SymptomGroup, type SymptomKey } from '@/lib/pmos/symptomCatalog';
import {
  ALL_DATA_SOURCES, DATA_SOURCE_LABELS, DURATION_UNIT_LABELS, TRACKING_TEMPLATES, formatDuration,
  type CustomTracking, type TrackingDataSource, type TrackingDurationUnit, type TrackingTemplateId,
} from '@/lib/tracking/types';
import { computeTrackingWindow } from '@/lib/tracking/window';
import { AREAS, CHANGE_KIND, SOURCE_ICON, templateLook } from './look';

export type NewTracking = Omit<CustomTracking, 'id' | 'status' | 'createdAt'>;
type ChangeKind = NonNullable<CustomTracking['changeKind']>;

const ORDER: TrackingTemplateId[] = ['custom', ...AREAS.flatMap((a) => a.templates)];
const UNITS: TrackingDurationUnit[] = ['days', 'weeks', 'cycles'];
const clampDuration = (value: string | number) => Math.max(1, Math.min(365, Math.round(Number(value)) || 1));
const toggle = <T,>(list: T[], value: T) => (list.includes(value) ? list.filter((x) => x !== value) : [...list, value]);

function draftFrom(id: TrackingTemplateId, lang: Lang) {
  const tpl = TRACKING_TEMPLATES.find((t) => t.id === id);
  return {
    templateId: id,
    title: tpl?.title[lang] ?? '',
    duration: String(tpl?.defaultDurationValue ?? 14),
    unit: tpl?.defaultDurationUnit ?? ('days' as TrackingDurationUnit),
    symptoms: tpl ? [...tpl.symptomKeys] : (['fatigue'] as SymptomKey[]),
    sources: tpl ? [...tpl.dataSources] : (['symptoms'] as TrackingDataSource[]),
  };
}

/** Window to set up a tracking. The template can be changed inside it. */
export function NewTrackingDialog({ initial, lang, today, averageCycleLength, onClose, onCreate }: {
  initial: TrackingTemplateId; lang: Lang; today: string; averageCycleLength: number; onClose: () => void; onCreate: (input: NewTracking) => void;
}) {
  const es = lang === 'es';
  const id = useId();
  const [draft, setDraft] = useState(() => draftFrom(initial, lang));
  const [startDate, setStartDate] = useState(today);
  const [reducedLog, setReducedLog] = useState(false);
  const [changeKind, setChangeKind] = useState<ChangeKind>('start');
  const [allSymptoms, setAllSymptoms] = useState(initial === 'custom');
  const [tried, setTried] = useState(false);
  const picker = useRef<HTMLDivElement>(null);
  const titleRef = useRef<HTMLInputElement>(null);

  const template = TRACKING_TEMPLATES.find((t) => t.id === draft.templateId);
  const look = templateLook(draft.templateId);
  const duration = clampDuration(draft.duration);
  const end = computeTrackingWindow({ startDate, durationValue: duration, durationUnit: draft.unit, status: 'active' }, startDate, [], averageCycleLength).endDate;
  const errors = { title: !draft.title.trim(), sources: draft.sources.length === 0, symptoms: draft.symptoms.length === 0 };
  const patch = (next: Partial<typeof draft>) => setDraft((d) => ({ ...d, ...next }));

  useEffect(() => {
    const row = picker.current;
    const on = row?.querySelector<HTMLElement>('[aria-pressed="true"]');
    if (row && on) row.scrollLeft = on.offsetLeft - row.offsetLeft - (row.clientWidth - on.offsetWidth) / 2;
  }, [draft.templateId]);

  const pick = (next: TrackingTemplateId) => {
    setDraft(draftFrom(next, lang));
    setAllSymptoms(next === 'custom');
    setTried(false);
  };

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (errors.title || errors.sources || errors.symptoms) {
      setTried(true);
      if (errors.title) titleRef.current?.focus();
      else document.getElementById(`${id}-${errors.sources ? 'sources' : 'symptoms'}`)?.scrollIntoView({ block: 'center' });
      return;
    }
    onCreate({
      templateId: draft.templateId, title: draft.title.trim(), symptomKeys: draft.symptoms, dataSources: draft.sources,
      durationValue: duration, durationUnit: draft.unit, startDate,
      reducedLog: reducedLog || undefined,
      changeKind: draft.templateId === 'treatment' ? changeKind : undefined,
    });
  };

  const symptomChip = (key: SymptomKey) => {
    const on = draft.symptoms.includes(key);
    return (
      <button key={key} type="button" aria-pressed={on} onClick={() => patch({ symptoms: toggle(draft.symptoms, key) })} className={`${chip(on)} text-left`}>
        <Icon name={on ? 'check' : 'add'} size={16} weight="bold" />{symptomLabel(key, lang)}
      </button>
    );
  };
  const heading = 'text-base font-semibold text-foreground';
  const error = (text: string) => <p role="alert" className="text-sm font-semibold text-destructive">{text}</p>;
  // Symptoms of the template first, plus any added from the full list.
  const shown = [...new Set([...(template?.symptomKeys ?? []), ...draft.symptoms])];

  return (
    <Dialog
      size="lg"
      title={es ? 'Nuevo seguimiento' : 'New tracking'}
      onClose={onClose}
      bodyClassName="flex flex-col gap-6"
      footer={
        <div className="flex items-center justify-between gap-3">
          <p className="min-w-0 text-sm text-muted-foreground">
            <span className="block font-semibold text-foreground">{formatDuration(duration, draft.unit, lang)}</span>
            {draft.unit === 'cycles' ? (es ? 'hasta cerca del ' : 'until around ') : (es ? 'hasta el ' : 'until ')}{shortDate(end, lang)}
          </p>
          <button type="submit" form={`${id}-form`} className={primaryBtn}>{es ? 'Iniciar seguimiento' : 'Start tracking'}</button>
        </div>
      }
    >
      <div ref={picker} role="group" aria-label={es ? 'Plantilla' : 'Template'} className="-mx-4 -mt-1 flex shrink-0 gap-1 overflow-x-auto px-3 py-1 scrollbar-hide sm:-mx-6 sm:px-5">
        {ORDER.map((tplId) => {
          const tpl = TRACKING_TEMPLATES.find((t) => t.id === tplId);
          const on = tplId === draft.templateId;
          const l = templateLook(tplId);
          return (
            <button key={tplId} type="button" aria-pressed={on} onClick={() => pick(tplId)} style={toneVars(l.tone)}
              className={`flex w-[88px] shrink-0 flex-col items-center gap-1.5 rounded-2xl px-0.5 py-1 text-center text-[13px] leading-tight cursor-pointer ${on ? 'font-semibold text-foreground' : 'text-muted-foreground hover:text-foreground'}`}>
              <span aria-hidden="true" className={`grid size-[52px] place-items-center rounded-full transition-colors ${on ? 'bg-[var(--c)] text-white dark:text-[#2A1A22]' : 'bg-[var(--c1)] text-[var(--ct)]'}`}><Icon name={tpl ? tpl.icon : 'add'} size={24} /></span>
              {tpl ? tpl.title[lang] : (es ? 'Desde cero' : 'From scratch')}
            </button>
          );
        })}
      </div>

      <form id={`${id}-form`} noValidate onSubmit={submit} className="flex flex-col gap-6">
        <p className="text-[15px] text-foreground text-pretty">{template ? template.description[lang] : (es ? 'Ponle nombre y elige qué quieres observar.' : 'Name it and choose what to observe.')}</p>

        <div className="flex flex-col gap-2">
          <label htmlFor={`${id}-title`} className={heading}>{es ? 'Nombre' : 'Title'}</label>
          <input ref={titleRef} id={`${id}-title`} type="text" maxLength={80} value={draft.title} onChange={(e) => patch({ title: e.target.value })}
            aria-invalid={tried && errors.title} placeholder={es ? 'Ej. Evolución del acné' : 'e.g. Acne evolution'} className={field} />
          {tried && errors.title && error(es ? 'Ponle un nombre para reconocerlo después.' : 'Give it a name so you can recognize it later.')}
        </div>

        {draft.templateId === 'treatment' && (
          <div className="flex flex-col gap-2">
            <p className={heading}>{es ? '¿Qué cambió?' : 'What changed?'}</p>
            <div role="group" aria-label={es ? 'Tipo de cambio' : 'Change type'} className="flex flex-wrap gap-2">
              {(Object.keys(CHANGE_KIND) as ChangeKind[]).map((k) => (
                <button key={k} type="button" aria-pressed={changeKind === k} onClick={() => setChangeKind(k)} className={chip(changeKind === k)}>{CHANGE_KIND[k][lang]}</button>
              ))}
            </div>
          </div>
        )}

        <div className="grid gap-6 sm:grid-cols-[minmax(0,1fr)_200px] sm:gap-4">
          <div className="flex flex-col gap-2">
            <label htmlFor={`${id}-duration`} className={heading}>{es ? '¿Cuánto tiempo?' : 'How long?'}</label>
            <div className="flex flex-wrap items-center gap-2">
              <div className="flex flex-1 basis-full items-center justify-between rounded-full bg-secondary p-1 sm:basis-0">
                <button type="button" aria-label={es ? 'Menos' : 'Less'} disabled={duration <= 1} onClick={() => patch({ duration: String(clampDuration(duration - 1)) })} className="grid size-11 place-items-center rounded-full bg-card text-foreground cursor-pointer disabled:opacity-40"><Icon name="remove" size={18} /></button>
                <input id={`${id}-duration`} type="number" inputMode="numeric" min={1} max={365} value={draft.duration} onChange={(e) => patch({ duration: e.target.value })} onBlur={() => patch({ duration: String(duration) })}
                  className="w-16 min-h-11 rounded-xl border-0 bg-transparent text-center text-2xl font-semibold tracking-tight text-foreground [appearance:textfield] focus-visible:outline-2 focus-visible:outline-primary [&::-webkit-inner-spin-button]:appearance-none" />
                <button type="button" aria-label={es ? 'Más' : 'More'} disabled={duration >= 365} onClick={() => patch({ duration: String(clampDuration(duration + 1)) })} className="grid size-11 place-items-center rounded-full bg-card text-foreground cursor-pointer disabled:opacity-40"><Icon name="add" size={18} /></button>
              </div>
              <SegmentedControl label={es ? 'Unidad' : 'Unit'} value={draft.unit} onChange={(unit) => patch({ unit })} className="flex-1 basis-full sm:basis-0"
                options={UNITS.map((u) => ({ id: u, label: DURATION_UNIT_LABELS[u].plural[lang] }))} />
            </div>
          </div>
          <div className="flex flex-col gap-2">
            <label htmlFor={`${id}-start`} className={heading}>{es ? '¿Desde cuándo?' : 'Starting when?'}</label>
            <input id={`${id}-start`} type="date" max={today} value={startDate} onChange={(e) => { const v = e.target.value; setStartDate(!v || v > today ? today : v); }} className={`${field} !min-h-[52px]`} />
          </div>
        </div>

        <div id={`${id}-sources`} className="flex flex-col gap-3">
          <p className={heading}>{es ? 'Datos que quieres reunir' : 'Data to gather'}</p>
          <IconPicker label={es ? 'Datos relacionados' : 'Related data'} className="grid-cols-4 sm:grid-cols-6" selected={draft.sources}
            options={ALL_DATA_SOURCES.map((s) => ({ id: s, label: DATA_SOURCE_LABELS[s][lang], icon: SOURCE_ICON[s], tone: look.tone }))}
            onPick={(s) => patch({ sources: toggle(draft.sources, s as TrackingDataSource) })} />
          {tried && errors.sources && error(es ? 'Elige al menos un dato.' : 'Choose at least one kind of data.')}
        </div>

        <div id={`${id}-symptoms`} className="flex flex-col gap-3">
          <p className={heading}>{es ? 'Síntomas que vas a observar' : 'Symptoms to observe'}</p>
          {allSymptoms
            ? (Object.keys(SYMPTOM_GROUPS) as SymptomGroup[]).map((g) => (
              <div key={g} className="flex flex-col gap-2">
                <p className="text-sm font-medium text-muted-foreground">{SYMPTOM_GROUPS[g][lang]}</p>
                <div className="flex flex-wrap gap-2">{SYMPTOM_CATALOG.filter((s) => s[1] === g).map(([key]) => symptomChip(key))}</div>
              </div>
            ))
            : (
              <>
                <div className="flex flex-wrap gap-2">{shown.map(symptomChip)}</div>
                <button type="button" onClick={() => setAllSymptoms(true)} className="inline-flex min-h-11 items-center gap-1.5 self-start text-sm font-semibold text-vino underline underline-offset-4 decoration-1 cursor-pointer">
                  {es ? 'Añadir otros síntomas' : 'Add other symptoms'}
                </button>
              </>
            )}
          {tried && errors.symptoms && error(es ? 'Elige al menos un síntoma.' : 'Choose at least one symptom.')}
        </div>

        <button type="button" role="switch" aria-checked={reducedLog} onClick={() => setReducedLog((v) => !v)} className="flex min-h-12 w-full items-center justify-between gap-4 text-left cursor-pointer">
          <span>
            <span className="block text-base font-semibold text-foreground">{es ? 'Registro reducido' : 'Reduced logging'}</span>
            <span className="block text-sm text-muted-foreground">{es ? 'Prioriza solo lo esencial en días con poca energía.' : 'Prioritize only the essentials on low-energy days.'}</span>
          </span>
          <span aria-hidden="true" className={`flex h-[30px] w-[50px] shrink-0 items-center rounded-full p-[3px] transition-colors ${reducedLog ? 'bg-primary' : 'bg-muted-foreground'}`}>
            <span className={`size-6 rounded-full bg-card transition-transform motion-reduce:transition-none ${reducedLog ? 'translate-x-5' : ''}`} />
          </span>
        </button>
      </form>
    </Dialog>
  );
}
