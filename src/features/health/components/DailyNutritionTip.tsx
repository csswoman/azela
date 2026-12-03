'use client';

import { scoresFromEntry } from '@/lib/pmos/symptomCatalog';
import { useEffect, useState } from 'react';
import type { TodayCheckinState } from '@/hooks/useTodayCheckin';
import { useRecordsRevision } from '@/hooks/useRecordsRevision';
import { readPMOSSymptoms } from '@/lib/sync/readRecords';
import { localDateString } from '@/hooks/useMedications';
import { useAppStore } from '@/stores/appStore';
import { todayNutritionTips } from '@/lib/pmos/insights';
import { Icon } from '@/components/ui/Icon';

export function DailyNutritionTip({ checkin, lang }: { checkin: TodayCheckinState; lang: 'es' | 'en' }) {
  const recordsRevision = useRecordsRevision();
  const userId = useAppStore((state) => state.user?.id ?? null);
  const [fatigue, setFatigue] = useState<{ userId: string; day: string; value: number | null } | null>(null);

  useEffect(() => {
    if (!userId) return;
    let active = true;
    const day = localDateString();
    void readPMOSSymptoms(userId, day, day).then(({ data }) => {
      if (active) setFatigue({ userId, day, value: data[0] ? scoresFromEntry(data[0]).fatigue ?? null : null });
    }).catch(() => { if (active) setFatigue(null); });
    return () => { active = false; };
  }, [userId, recordsRevision]);

  if (!userId || checkin.userId !== userId) return null;
  const tips = todayNutritionTips({
    sleepHours: checkin.checkin?.sleepHours ?? null,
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
