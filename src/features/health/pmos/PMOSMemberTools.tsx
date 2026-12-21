'use client';
import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useAppStore } from '@/stores/appStore';
import { readUserJson, writeUserJson } from '@/lib/privacy/userStorage';
import { useLanguage } from '@/i18n/LanguageContext';
import { Icon } from '@/components/ui/Icon';
import { usePMOSOverview } from '@/hooks/usePMOSOverview';
import { usePMOSSymptoms } from '@/hooks/usePMOSSymptoms';
import { scoresFromEntry } from '@/lib/pmos/symptomCatalog';
import BodyMetricsSection from './BodyMetricsSection';
import LabResultsSection from './LabResultsSection';
import { CycleStatusCard, InsightsCard, MealGlucoseCard, ScreeningCard, type LabsTarget } from './PMOSOverviewCards';
import Evolution90Card from './Evolution90Card';
import WellbeingCheck from './WellbeingCheck';
import HirsutismTracker from './HirsutismTracker';
import DoctorQuestions from './DoctorQuestions';
import DiagnosisCard from './DiagnosisCard';
import SymptomSignals from './SymptomSignals';
import TreatmentComparison from './TreatmentComparison';
import SummaryStats, { type TodaySymptoms } from './SummaryStats';
import PMOSHeader from './PMOSHeader';
import PMOSArticles from './PMOSArticles';
import { useConfiguredSymptoms } from './useConfiguredSymptoms';
import { PMOS_SYMPTOM_CONFIGS } from './symptomFaqData';
import { LAB_MARKERS, type LabMarker } from '@/lib/pmos/metrics';
import { InductionCycleCard, PregnancyGlucoseCard, PregnancyMedicationCard, PreconceptionCard } from '@/features/pregnancy/PregnancyCards';
import { activePregnancy, predictionsPaused } from '@/lib/cycle/pregnancy';
import type { Lang, PanelDisclosure } from './ui';

type SummarySectionKey = 'insights' | 'screening' | 'evolution90' | 'cycle' | 'diagnosis' | 'preconception' | 'induction' | 'mealGlucose' | 'articles';
const SUMMARY_SECTIONS_STORAGE = 'pmos_summary_sections';
const DEFAULT_OPEN_SECTIONS: Record<SummarySectionKey, boolean> = {
  insights: true,
  screening: true,
  evolution90: true,
  cycle: true,
  preconception: true,
  induction: true,
  diagnosis: false,
  mealGlucose: false,
  articles: false,
};

function useSummarySectionPrefs() {
  const userId = useAppStore((s) => s.user?.id ?? null);
  const authReady = useAppStore((s) => s.authReady);
  const [openMap, setOpenMap] = useState<Record<SummarySectionKey, boolean>>(DEFAULT_OPEN_SECTIONS);

  useEffect(() => {
    if (!authReady) return;
    const saved = readUserJson(userId, SUMMARY_SECTIONS_STORAGE);
    if (saved && typeof saved === 'object' && !Array.isArray(saved)) {
      const next = { ...DEFAULT_OPEN_SECTIONS };
      for (const k of Object.keys(DEFAULT_OPEN_SECTIONS) as SummarySectionKey[]) {
        if (typeof (saved as Record<string, unknown>)[k] === 'boolean') {
          next[k] = (saved as Record<string, boolean>)[k];
        }
      }
      setOpenMap(next);
    } else {
      setOpenMap(DEFAULT_OPEN_SECTIONS);
    }
  }, [authReady, userId]);

  const toggle = useCallback((key: SummarySectionKey) => {
    setOpenMap((prev) => {
      const next = { ...prev, [key]: !prev[key] };
      if (authReady) writeUserJson(userId, SUMMARY_SECTIONS_STORAGE, next);
      return next;
    });
  }, [authReady, userId]);

  const setAll = useCallback((open: boolean) => {
    const next = Object.fromEntries(
      (Object.keys(DEFAULT_OPEN_SECTIONS) as SummarySectionKey[]).map((k) => [k, open]),
    ) as Record<SummarySectionKey, boolean>;
    setOpenMap(next);
    if (authReady) writeUserJson(userId, SUMMARY_SECTIONS_STORAGE, next);
  }, [authReady, userId]);

  const disclosureFor = (key: SummarySectionKey): PanelDisclosure => ({
    open: openMap[key],
    onToggle: () => toggle(key),
  });

  const allOpen = (Object.keys(DEFAULT_OPEN_SECTIONS) as SummarySectionKey[]).every((k) => openMap[k]);
  return { disclosureFor, setAll, allOpen };
}

type Tab = 'summary' | 'labs' | 'skin' | 'wellbeing' | 'visit';
const TABS: { id: Tab; icon: string; es: string; en: string; subEs: string; subEn: string }[] = [
  { id: 'summary', icon: 'analytics', es: 'Resumen', en: 'Summary',
    subEs: 'Tu diagnóstico, ciclos, controles y lecturas en un lugar', subEn: 'Your diagnosis, cycles, check-ups and reading in one place' },
  { id: 'labs', icon: 'science', es: 'Análisis y medidas', en: 'Labs & measurements',
    subEs: 'Resultados de laboratorio y medidas en casa', subEn: 'Lab results and home measurements' },
  { id: 'skin', icon: 'spa', es: 'Vello y señales', en: 'Hair & signs',
    subEs: 'Escala de vello, señales de tu registro y cambios de tratamiento', subEn: 'Hair scale, signs from your log and treatment changes' },
  { id: 'wellbeing', icon: 'favorite', es: 'Bienestar', en: 'Wellbeing',
    subEs: 'Un chequeo corto cada mes para tu ánimo, ansiedad y sueño', subEn: 'A short monthly check-in for your mood, anxiety and sleep' },
  { id: 'visit', icon: 'stethoscope', es: 'Mi consulta', en: 'My visit',
    subEs: 'Tu próxima cita, qué llevar y tus preguntas', subEn: 'Your next appointment, what to bring and your questions' },
];

/** Today's symptom load from the configured symptoms (0-3 each). */
function useTodaySymptoms(lang: Lang) {
  const { todayEntry, alerts } = usePMOSSymptoms(30);
  const [configured] = useConfiguredSymptoms();
  const scores = scoresFromEntry(todayEntry ?? {});
  const rated = configured.flatMap((key) => { const s = scores[key as keyof typeof scores]; return s == null ? [] : [s]; });
  const es = lang === 'es';
  let today: TodaySymptoms = { label: null, tone: 'ok' };
  if (rated.length) {
    const total = rated.reduce<number>((a, b) => a + b, 0);
    const max = rated.length * 3;
    const pct = (total / max) * 100;
    today = {
      label: pct === 0 ? (es ? 'Sin síntomas' : 'No symptoms') : pct <= 33 ? (es ? 'Carga leve' : 'Mild load') : pct <= 66 ? (es ? 'Carga moderada' : 'Moderate load') : (es ? 'Carga elevada' : 'High load'),
      tone: pct <= 33 ? 'ok' : pct <= 66 ? 'mid' : 'high',
      points: `${total} / ${max} ${es ? 'puntos' : 'pts'}`,
    };
  }
  return { today, alerts };
}

const MemberContent: React.FC<{ lang: Lang }> = ({ lang }) => {
  const es = lang === 'es';
  const [tab, setTab] = useState<Tab>('summary');
  const [labsFocus, setLabsFocus] = useState<{ marker: LabMarker } | null>(null);
  const [bpForm, setBpForm] = useState<object | null>(null);
  const { data, loading } = usePMOSOverview();
  const { today, alerts } = useTodaySymptoms(lang);
  const { disclosureFor, setAll, allOpen } = useSummarySectionPrefs();

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const requested = params.get('tab');
    if (TABS.some((t) => t.id === requested)) setTab(requested as Tab);
    const requestedMarker = params.get('marker');
    if (requestedMarker && LAB_MARKERS.some((m) => m.key === requestedMarker)) {
      setLabsFocus({ marker: requestedMarker as LabMarker });
    }
  }, []);

  const go = (next: Tab, scroll = false) => {
    setTab(next);
    const url = new URL(window.location.href);
    url.searchParams.set('tab', next);
    window.history.replaceState(null, '', url);
    if (scroll) document.getElementById('pmos-top')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };
  const openLabs = (target?: LabsTarget) => {
    // The blood pressure form scrolls itself into view; on phones so does the lab panel.
    if (target === 'bp') setBpForm({});
    else if (target) setLabsFocus({ marker: target });
    go('labs', target !== 'bp');
  };

  const onTabKey = (e: React.KeyboardEvent) => {
    const keys = ['ArrowRight', 'ArrowLeft', 'Home', 'End'];
    if (!keys.includes(e.key)) return;
    e.preventDefault();
    const i = TABS.findIndex((t) => t.id === tab);
    const next = e.key === 'Home' ? 0 : e.key === 'End' ? TABS.length - 1
      : (i + (e.key === 'ArrowRight' ? 1 : -1) + TABS.length) % TABS.length;
    go(TABS[next].id);
    document.getElementById(`pmos-tab-${TABS[next].id}`)?.focus({ preventScroll: true });
  };

  const current = TABS.find((t) => t.id === tab)!;
  const pregnancy = data ? activePregnancy(data.pregnancies, data.today) : null;
  const paused = data ? predictionsPaused(data.periodStarts.at(-1) ?? null, data.pregnancies, data.today) : false;

  return (
    <div className="flex flex-col gap-6">
      <div id="pmos-top" className="scroll-mt-6">
        <PMOSHeader lang={lang} subtitle={es ? current.subEs : current.subEn} showLogCta />
      </div>
      <div className="-mx-4 sm:mx-0 px-4 sm:px-0 overflow-x-auto scrollbar-hide">
        <div role="tablist" aria-label={es ? 'Secciones de SOMP' : 'PMOS sections'} onKeyDown={onTabKey}
          className="inline-flex gap-1 rounded-full bg-card p-1.5">
          {TABS.map((t) => (
            <button key={t.id} id={`pmos-tab-${t.id}`} role="tab" type="button" aria-selected={tab === t.id}
              aria-controls={`pmos-panel-${t.id}`} tabIndex={tab === t.id ? 0 : -1} onClick={() => go(t.id)}
              className={`shrink-0 flex items-center gap-2 min-h-12 px-5 rounded-full text-base whitespace-nowrap transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary ${tab === t.id ? 'bg-foreground text-background font-semibold' : 'text-foreground hover:bg-secondary'}`}>
              <Icon name={t.icon} size={18} /> {t[lang]}
            </button>
          ))}
        </div>
      </div>

      <div role="tabpanel" id={`pmos-panel-${tab}`} aria-labelledby={`pmos-tab-${tab}`} className="flex flex-col gap-6">
        {tab === 'summary' && (
          loading || !data ? <p className="text-sm text-muted-foreground">{es ? 'Cargando…' : 'Loading…'}</p> : (
            <>
              {alerts.length > 0 && (
                <div role="status" className="bg-destructive/10 rounded-card p-5 flex items-start gap-4">
                  <Icon name="warning" size={24} className="text-destructive shrink-0" />
                  <div className="flex flex-col gap-1 min-w-0">
                    <h2 className="text-foreground font-semibold text-lg">{es ? 'Síntomas elevados en los últimos 7 días' : 'Elevated symptoms in the past 7 days'}</h2>
                    <p className="text-muted-foreground text-sm sm:text-base text-pretty">
                      {es ? 'Tus niveles de ' : 'Your '}
                      <strong className="text-foreground">{alerts.map((a) => PMOS_SYMPTOM_CONFIGS[a]?.name[lang] ?? a).join(', ')}</strong>
                      {es
                        ? ' han estado altos de forma constante durante la última semana. Considera comentarlo con tu especialista.'
                        : ` ${alerts.length === 1 ? 'has' : 'have'} been consistently high over the past 7 days. Consider reviewing this with your healthcare provider.`}
                    </p>
                  </div>
                </div>
              )}
              <SummaryStats lang={lang} data={data} paused={paused} today={today} onOpenVisit={() => go('visit', true)} />
              <div className="flex items-center justify-between gap-3">
                <p className="text-xs sm:text-sm text-muted-foreground">
                  {es ? 'Toca cualquier sección para expandirla o contraerla.' : 'Tap any section to expand or collapse it.'}
                </p>
                <button
                  type="button"
                  aria-expanded={allOpen}
                  onClick={() => setAll(!allOpen)}
                  className="shrink-0 inline-flex items-center gap-1.5 min-h-10 px-4 rounded-full bg-card text-sm font-semibold text-vino hover:bg-rosa-soft transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                >
                  <Icon name={allOpen ? 'unfold_less' : 'unfold_more'} size={18} />
                  {allOpen ? (es ? 'Colapsar todo' : 'Collapse all') : (es ? 'Expandir todo' : 'Expand all')}
                </button>
              </div>
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
                <InsightsCard lang={lang} data={data} disclosure={disclosureFor('insights')} />
                <ScreeningCard lang={lang} data={data} onOpenLabs={openLabs} disclosure={disclosureFor('screening')} />
              </div>
              <Evolution90Card lang={lang} data={data} disclosure={disclosureFor('evolution90')} />
              <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)] gap-6 items-start">
                <div className="flex flex-col gap-6 min-w-0">
                  {pregnancy && <PregnancyMedicationCard lang={lang} />}
                  {!paused && <CycleStatusCard lang={lang} data={data} disclosure={disclosureFor('cycle')} />}
                  <DiagnosisCard lang={lang} data={data} onOpenLabs={(m) => openLabs(m)} disclosure={disclosureFor('diagnosis')} />
                </div>
                <div className="flex flex-col gap-6 min-w-0">
                  {pregnancy && <PregnancyGlucoseCard lang={lang} data={data} pregnancy={pregnancy} />}
                  {!paused && <PreconceptionCard lang={lang} data={data} disclosure={disclosureFor('preconception')} />}
                  <InductionCycleCard lang={lang} data={data} disclosure={disclosureFor('induction')} />
                  <MealGlucoseCard lang={lang} data={data} disclosure={disclosureFor('mealGlucose')} />
                </div>
              </div>
              <PMOSArticles lang={lang} disclosure={disclosureFor('articles')} />
            </>
          )
        )}
        {tab === 'labs' && (
          <LabResultsSection lang={lang} focus={labsFocus}>
            <BodyMetricsSection lang={lang} openForm={bpForm} />
          </LabResultsSection>
        )}
        {tab === 'skin' && (
          <>
            <div className="flex flex-col md:flex-row md:items-center gap-4 rounded-card bg-agua-soft p-4 sm:px-6">
              <Icon name="swap_horiz" size={22} className="shrink-0 text-agua-ink" />
              <p className="flex-1 text-sm text-foreground text-pretty">
                <strong className="font-semibold">{es ? 'Lo de piel ya tiene su lugar.' : 'Skin now has its own place.'}</strong>{' '}
                {es
                  ? 'Tus síntomas diarios de piel se registran en Registro diario, y tus rutinas, productos y fotos privadas están en Hábitos y piel. Aquí ves el resumen.'
                  : 'Daily skin symptoms are logged in the daily log, and your routines, products and private photos live in Habits & skin. Here you see the summary.'}
              </p>
              <div className="flex flex-wrap gap-2 shrink-0">
                <Link href="/log?tab=symptoms" className="inline-flex items-center min-h-11 px-5 rounded-full bg-card text-foreground text-sm font-semibold hover:text-vino">{es ? 'Registro diario' : 'Daily log'}</Link>
                <Link href="/skincare" className="inline-flex items-center min-h-11 px-5 rounded-full bg-card text-foreground text-sm font-semibold hover:text-vino">{es ? 'Hábitos y piel' : 'Habits & skin'}</Link>
              </div>
            </div>
            <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,7fr)_minmax(0,6fr)] gap-6 items-start">
              <HirsutismTracker lang={lang} />
              <div className="flex flex-col gap-6 min-w-0">
                <SymptomSignals lang={lang} />
                <TreatmentComparison lang={lang} />
              </div>
            </div>
          </>
        )}
        {tab === 'wellbeing' && <WellbeingCheck lang={lang} />}
        {tab === 'visit' && <DoctorQuestions lang={lang} data={data} onOpenLabs={() => openLabs()} />}
      </div>
    </div>
  );
};

/** Signed-out view: what the kit does, with a sign-up prompt. */
const GuestContent: React.FC<{ lang: Lang }> = ({ lang }) => {
  const setSignupPromptOpen = useAppStore((s) => s.setSignupPromptOpen);
  const es = lang === 'es';
  return (
    <div className="flex flex-col gap-6">
      <PMOSHeader lang={lang} subtitle={TABS[0][es ? 'subEs' : 'subEn']} showLogCta={false} />
      <section className="bg-card rounded-card p-5 sm:p-7 flex flex-col sm:flex-row sm:items-center justify-between gap-5">
        <div className="flex flex-col gap-2">
          <h2 className="text-foreground text-xl font-semibold tracking-tight text-balance">{es ? 'Sigue tu glucosa, análisis y ciclo' : 'Track glucose, labs and your cycle range'}</h2>
          <p className="text-muted-foreground text-sm sm:text-base text-pretty max-w-[60ch]">
            {es
              ? 'Crea una cuenta gratis para registrar glucosa, insulina, presión, medidas y análisis, ver si tu tratamiento funciona y recibir una predicción basada en tus propios ciclos.'
              : 'Create a free account to log glucose, insulin, blood pressure, measurements and lab results, see whether your treatment is working and get a prediction based on your own cycles.'}
          </p>
          <p className="text-sm text-muted-foreground pt-2">{es ? 'Vista de ejemplo, no son datos reales.' : 'Preview only, not real data.'}</p>
          <ul className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            {([
              ['water_drop', es ? 'Estado del ciclo' : 'Cycle status', es ? 'Día 14, fase ovulatoria' : 'Day 14, ovulatory phase'],
              ['event_upcoming', es ? 'Próxima regla' : 'Next period', es ? 'En 12 días' : 'In 12 days'],
              ['restaurant', es ? 'Glucosa tras comidas' : 'Glucose after meals', '112 mg/dL'],
            ] as const).map(([icon, l, v]) => (
              <li key={l} className="flex items-center gap-3 rounded-2xl bg-secondary px-3 py-2.5">
                <Icon name={icon} size={20} className="text-primary shrink-0" />
                <span className="flex flex-col min-w-0">
                  <span className="text-sm text-muted-foreground">{l}</span>
                  <span className="text-sm font-semibold text-muted-foreground">{v}</span>
                </span>
              </li>
            ))}
          </ul>
        </div>
        <button type="button" onClick={() => setSignupPromptOpen(true)} className="shrink-0 min-h-12 bg-primary hover:bg-primary-hover text-primary-foreground text-base font-semibold px-6 rounded-full">
          {es ? 'Crear cuenta' : 'Create account'}
        </button>
      </section>
      <PMOSArticles lang={lang} />
    </div>
  );
};

/** The PMOS kit. Tracking tools store personal health data, so they only render for signed-in users. */
const PMOSMemberTools: React.FC = () => {
  const user = useAppStore((s) => s.user);
  const authReady = useAppStore((s) => s.authReady);
  const { language } = useLanguage();
  const lang: Lang = language === 'es' ? 'es' : 'en';
  if (!authReady) return null;
  return user ? <MemberContent lang={lang} /> : <GuestContent lang={lang} />;
};

export default PMOSMemberTools;
