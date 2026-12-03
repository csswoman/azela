'use client';
import React, { useCallback, useEffect, useState } from 'react';
import { InfoTooltip } from '@/components/ui/InfoTooltip';
import { supabase } from '@/lib/supabase';
import { toLocalISO } from '@/lib/medications/schedule';
import { FG_AREAS, FG_THRESHOLD, fgTotal, type FGArea } from '@/lib/pmos/wellbeing';
import { Panel, capitalize, fmtShort, lastMonths, monthName, primaryBtn, type Lang } from './ui';

interface Row { id: string; date: string; scores: Partial<Record<FGArea, number>>; total: number }

const AREA_SHORT: Partial<Record<FGArea, { es: string; en: string }>> = {
  upper_arm: { es: 'Brazos', en: 'Arms' },
};

const T = {
  es: {
    title: 'Vello corporal · escala Ferriman-Gallwey', sub: 'Autoevaluación mensual para ver si el tratamiento ayuda. Puntúa el vello grueso y oscuro antes de depilarte.',
    help: `Puntúa cada zona de 0 (nada) a 4 (mucho), como estaría sin depilar. Un total de ${FG_THRESHOLD} o más suele considerarse hirsutismo (el punto de corte varía según el origen étnico). Los tratamientos tardan unos 6 meses en notarse.`,
    scoreOf: (m: string) => `Tu puntaje de ${m}`, of: 'de 36', compare: 'Compárate contigo misma mes a mes. No es un diagnóstico.',
    save: 'Guardar evaluación', update: 'Actualizar evaluación', saving: 'Guardando…', saved: 'Evaluación guardada.', legend: '0 nada · 4 mucho, en cada zona',
    above: `Un total de ${FG_THRESHOLD} o más suele considerarse hirsutismo. Lo importante es tu tendencia.`,
    error: 'No se pudo guardar. Revisa tu conexión.', zone: (z: string) => `${z}: puntaje`,
    alreadySaved: (m: string, d: string) => `Ya guardaste tu evaluación de ${m} el ${d}. Si guardas de nuevo, se actualiza esa misma; no se crea otra.`,
    prefilled: (d: string) => `Empieza con tus puntajes del ${d}. Cambia solo las zonas que notes distintas.`,
  },
  en: {
    title: 'Body hair · Ferriman-Gallwey scale', sub: 'A monthly self-check to see whether treatment helps. Score coarse dark hair before removing it.',
    help: `Score each area from 0 (none) to 4 (a lot), as it would be without hair removal. A total of ${FG_THRESHOLD} or more is usually considered hirsutism (the cut-off varies by ethnicity). Treatments take about 6 months to show.`,
    scoreOf: (m: string) => `Your ${m} score`, of: 'of 36', compare: 'Compare with yourself month to month. It is not a diagnosis.',
    save: 'Save assessment', update: 'Update assessment', saving: 'Saving…', saved: 'Assessment saved.', legend: '0 none · 4 a lot, in each area',
    above: `A total of ${FG_THRESHOLD} or more is usually considered hirsutism. What matters is your trend.`,
    error: 'Could not save. Check your connection.', zone: (z: string) => `${z}: score`,
    alreadySaved: (m: string, d: string) => `You already saved your ${m} assessment on ${d}. Saving again updates that one; it does not add another.`,
    prefilled: (d: string) => `Starts with your scores from ${d}. Only change the areas you notice are different.`,
  },
};

const Ring: React.FC<{ value: number; max: number; label: string }> = ({ value, max, label }) => {
  const r = 52, c = 2 * Math.PI * r;
  return (
    <div className="relative size-32 shrink-0">
      <svg viewBox="0 0 120 120" className="size-full -rotate-90" aria-hidden="true">
        <circle cx="60" cy="60" r={r} fill="none" strokeWidth="10" className="stroke-rosa-soft" />
        <circle cx="60" cy="60" r={r} fill="none" strokeWidth="10" strokeLinecap="round" className="stroke-primary transition-all"
          strokeDasharray={`${(Math.min(value, max) / max) * c} ${c}`} />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span className="text-4xl font-semibold tracking-tight text-foreground tabular-nums">{value}</span>
        <span className="text-sm text-muted-foreground">{label}</span>
      </div>
    </div>
  );
};

/** Monthly modified Ferriman-Gallwey self-assessment: always-open form prefilled with the last one. */
export const HirsutismTracker: React.FC<{ lang: Lang }> = ({ lang }) => {
  const t = T[lang];
  const today = toLocalISO(new Date());
  const thisMonth = today.slice(0, 7);
  const [rows, setRows] = useState<Row[]>([]);
  const [scores, setScores] = useState<Partial<Record<FGArea, number>>>({});
  const [saving, setSaving] = useState(false);
  const [status, setStatus] = useState<'idle' | 'saved' | 'error'>('idle');

  const load = useCallback(async () => {
    const { data: { session } } = await supabase.auth.getSession();
    if (!session?.user) return;
    const { data, error: err } = await supabase.from('hirsutism_scores').select('*').eq('user_id', session.user.id).order('date', { ascending: true });
    if (err) return;
    const list = ((data as Row[]) ?? []).map((r) => ({ ...r, date: String(r.date).slice(0, 10) }));
    setRows(list);
    setScores((prev) => (Object.keys(prev).length ? prev : list.at(-1)?.scores ?? {}));
  }, []);
  useEffect(() => { load(); }, [load]);

  const total = fgTotal(scores);
  const current = [...rows].reverse().find((r) => r.date.startsWith(thisMonth)) ?? null;
  const months = lastMonths(today, 4);
  const byMonth = months.map((m) => {
    if (m === thisMonth) return { m, value: total, current: true };
    const row = [...rows].reverse().find((r) => r.date.startsWith(m));
    return { m, value: row ? row.total : null, current: false };
  });
  const top = Math.max(1, ...byMonth.map((b) => b.value ?? 0));

  const save = async () => {
    setSaving(true); setStatus('idle');
    const { data: { session } } = await supabase.auth.getSession();
    if (!session?.user) { setSaving(false); return; }
    // One assessment per month: a second save in the same month updates it.
    const { error: err } = current
      ? await supabase.from('hirsutism_scores').update({ date: today, scores, total }).eq('id', current.id)
      : await supabase.from('hirsutism_scores').insert({ user_id: session.user.id, date: today, scores, total });
    setSaving(false);
    setStatus(err ? 'error' : 'saved');
    if (!err) {
      await load();
      window.dispatchEvent(new Event('cyclesync:records-refreshed'));
    }
  };

  return (
    <Panel icon="spa" title={<span className="inline-flex items-center gap-1">{t.title}<InfoTooltip label={t.title}>{t.help}</InfoTooltip></span>} subtitle={t.sub}>
      <div className="flex flex-col sm:flex-row sm:items-center gap-5 rounded-2xl bg-secondary p-5">
        <Ring value={total} max={36} label={t.of} />
        <div className="flex-1 min-w-0 flex flex-col gap-2">
          <p className="text-base font-semibold text-foreground">{t.scoreOf(monthName(today, lang))}</p>
          <ul className="grid grid-cols-4 gap-3 items-end h-24" aria-label={t.compare}>
            {byMonth.map((b) => (
              <li key={b.m} className="flex flex-col items-center justify-end gap-1 h-full">
                <span className="text-sm font-semibold text-foreground tabular-nums">{b.value ?? '—'}</span>
                <span className={`w-full max-w-12 rounded-lg ${b.current ? 'bg-primary' : 'bg-rosa-soft'}`}
                  style={{ height: b.value != null ? `${Math.max(12, (b.value / top) * 48)}px` : '4px' }} aria-hidden="true" />
                <span className="text-sm text-muted-foreground">{capitalize(monthName(b.m, lang, 'short'))}</span>
              </li>
            ))}
          </ul>
          <p className="text-sm text-muted-foreground">{t.compare}</p>
          {total >= FG_THRESHOLD && <p className="text-sm text-foreground">{t.above}</p>}
        </div>
      </div>

      <ul className="flex flex-col divide-y divide-border">
        {FG_AREAS.map((a) => {
          const name = AREA_SHORT[a.key]?.[lang] ?? a[lang];
          const value = scores[a.key] ?? 0;
          return (
            <li key={a.key} className="flex items-center justify-between gap-3 py-2.5">
              <span className="text-base text-foreground">{name}</span>
              <div role="group" aria-label={t.zone(a[lang])} className="flex gap-1.5">
                {[0, 1, 2, 3, 4].map((v) => (
                  <button key={v} type="button" aria-pressed={value === v}
                    onClick={() => { setScores({ ...scores, [a.key]: v }); setStatus('idle'); }}
                    className={`size-10 rounded-xl text-sm font-semibold tabular-nums transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary ${value === v ? 'bg-primary text-primary-foreground' : 'bg-secondary text-muted-foreground hover:bg-rosa-soft'}`}>
                    {v}
                  </button>
                ))}
              </div>
            </li>
          );
        })}
      </ul>

      <div className="flex flex-wrap items-center gap-4">
        <button type="button" onClick={save} disabled={saving} className={primaryBtn}>{saving ? t.saving : current ? t.update : t.save}</button>
        <span className="text-sm text-muted-foreground">{t.legend}</span>
      </div>
      {current
        ? <p className="text-sm text-muted-foreground">{t.alreadySaved(monthName(today, lang), fmtShort(current.date, lang, false))}</p>
        : rows.length > 0 && <p className="text-sm text-muted-foreground">{t.prefilled(fmtShort(rows.at(-1)!.date, lang))}</p>}
      {status === 'saved' && <p role="status" className="text-sm text-verde-ink">{t.saved}</p>}
      {status === 'error' && <p role="alert" className="text-sm text-destructive">{t.error}</p>}
    </Panel>
  );
};

export default HirsutismTracker;
