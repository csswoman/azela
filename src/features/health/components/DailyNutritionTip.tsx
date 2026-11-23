'use client';

import { scoresFromEntry } from '@/lib/pmos/symptomCatalog';
import { useEffect, useState } from 'react';
import { TODAY_CHANGED_EVENT, type TodayCheckinState } from '@/hooks/useTodayCheckin';
import { localDateString } from '@/hooks/useMedications';
import { supabase } from '@/lib/supabase';
import { db } from '@/lib/offlineDb';
import { useAppStore } from '@/stores/appStore';
import { todayNutritionTips } from '@/lib/pmos/insights';
import { Icon } from '@/components/ui/Icon';

export function DailyNutritionTip({ checkin, lang }: { checkin: TodayCheckinState; lang: 'es' | 'en' }) {
  const userId = useAppStore((state) => state.user?.id ?? null);
  const [fatigue, setFatigue] = useState<{ userId: string; day: string; value: number | null } | null>(null);

  useEffect(() => {
    if (!userId) return;
    let sequence = 0;
    let active = true;
    async function load() {
      if (!userId) return;
      const request = ++sequence;
      const day = localDateString();
      const [local, remoteFatigue] = await Promise.all([
        db.pcosEntries.where('[userId+date]').equals([userId, day]).last().catch(() => undefined),
        Promise.resolve(supabase.from('pcos_symptoms').select('fatigue,symptom_scores').eq('user_id', userId).eq('date', day).maybeSingle())
          .then(({ data, error }) => error ? undefined : data ? scoresFromEntry(data).fatigue ?? null : null)
          .catch(() => undefined),
      ]);
      const localFatigue = local ? scoresFromEntry({ fatigue: local.fatigue, symptom_scores: local.symptomScores }).fatigue ?? null : null;
      const value = local && !local.synced
        ? localFatigue
        : remoteFatigue === undefined ? localFatigue : remoteFatigue;
      if (active && request === sequence) setFatigue({ userId, day, value });
    }
    void load();
    window.addEventListener(TODAY_CHANGED_EVENT, load);
    return () => { active = false; window.removeEventListener(TODAY_CHANGED_EVENT, load); };
  }, [userId]);

  if (!userId || checkin.userId !== userId) return null;
  const tips = todayNutritionTips({
    sleepHours: checkin.log.sleepHours,
    stress: checkin.log.stress,
    fatigue: fatigue?.userId === userId && fatigue.day === localDateString() ? fatigue.value : null,
  }, lang);
  if (!tips.length) return null;

  return (
    <section aria-label={lang === 'es' ? 'Nutrición según tu registro de hoy' : 'Nutrition based on today’s log'}
      className="rounded-xl border border-border bg-card p-4 flex gap-3">
      <Icon name="restaurant" size={20} className="shrink-0 text-primary" />
      <div className="space-y-3">
        {tips.map((tip) => (
          <div key={tip.id}>
            <h3 className="font-semibold text-sm">{tip.title}</h3>
            <p className="mt-1 text-sm text-muted-foreground">{tip.body}</p>
          </div>
        ))}
      </div>
    </section>
  );
}
