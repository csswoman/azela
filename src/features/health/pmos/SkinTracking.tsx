'use client';
import React from 'react';
import { useConfiguredSymptoms } from './useConfiguredSymptoms';
import SymptomCheckin from './SymptomCheckin';
import TreatmentComparison from './TreatmentComparison';
import SelfCareEntries from '@/features/habits/SelfCareEntries';
import { usePMOSSymptoms } from '@/hooks/usePMOSSymptoms';
import { scoresFromEntry, SYMPTOM_CATALOG, symptomLabel, SKIN_AREAS } from '@/lib/pmos/symptomCatalog';
import { AccountScope } from '@/components/AccountScope';

function SkinContent({ lang }: { lang: 'es' | 'en' }) {
  const es = lang === 'es';
  const [configured, setConfigured] = useConfiguredSymptoms();
  const { entries } = usePMOSSymptoms();
  const history = entries.filter((e) => e.skin_notes || e.skin_areas?.length || SYMPTOM_CATALOG.some(([key, group]) => group === 'skin' && scoresFromEntry(e)[key] != null)).slice(-14).reverse();
  return <div className="space-y-8">
    <SymptomCheckin lang={lang} configured={configured} setConfigured={setConfigured} skinOnly />
    <details className="rounded-2xl border border-border bg-card p-5">
      <summary className="min-h-11 cursor-pointer text-lg font-semibold text-foreground">{es ? 'Mis rutinas y productos de piel' : 'My skin-care routines and products'}</summary>
      <p className="mt-2 text-sm text-muted-foreground">{es ? 'Aquí usas las mismas rutinas de cuidado personal de Hábitos. Añade fechas para ver tus registros antes y después. Los medicamentos prescritos se registran en Medicación.' : 'These are the same self-care routines as in Habits. Add dates to see records before and after. Prescribed medication belongs in Medication.'}</p>
      <SelfCareEntries isEs={es} />
    </details>
    <TreatmentComparison lang={lang} skinOnly />
    <details className="rounded-2xl border border-border bg-card p-5">
      <summary className="min-h-11 cursor-pointer text-lg font-semibold text-foreground">{es ? 'Mis últimos registros de piel' : 'My latest skin records'}</summary>
      {!history.length && <p className="mt-3 text-sm text-muted-foreground">{es ? 'Todavía no tienes registros de piel.' : 'No skin records yet.'}</p>}
      <ol className="mt-3 divide-y divide-border">{history.map((entry) => <li key={entry.date} className="space-y-2 py-4 text-sm text-foreground">
        <p className="font-semibold">{entry.date}</p>
        <p>{SYMPTOM_CATALOG.filter(([key, group]) => group === 'skin' && scoresFromEntry(entry)[key] != null).map(([key]) => `${symptomLabel(key, lang)}: ${scoresFromEntry(entry)[key]}/3`).join(' · ')}</p>
        {!!entry.skin_areas?.length && <p>{entry.skin_areas.map((a) => SKIN_AREAS[a as keyof typeof SKIN_AREAS]?.[lang] ?? a).join(', ')}</p>}
        {entry.skin_notes && <p className="whitespace-pre-wrap break-words">{entry.skin_notes}</p>}
      </li>)}</ol>
    </details>
    <p className="max-w-prose text-sm text-muted-foreground">{es ? 'El registro no diagnostica problemas de piel ni recomienda activos o dosis. Si notas cambios nuevos o que te preocupan, coméntalos con tu profesional.' : 'Tracking does not diagnose skin conditions or recommend ingredients or doses. Discuss new or concerning changes with your healthcare professional.'}</p>
  </div>;
}
export default function SkinTracking({ lang }: { lang: 'es' | 'en' }) {
  return <AccountScope>{() => <SkinContent lang={lang} />}</AccountScope>;
}
