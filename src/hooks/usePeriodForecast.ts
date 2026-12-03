'use client';
import { useCycleHistory } from '@/hooks/useCycleHistory';
import { usePregnancies } from '@/hooks/usePregnancies';
import { forecastNextPeriod } from '@/lib/pmos/periodForecast';

export function usePeriodForecast() {
  const { config, periods, loading } = useCycleHistory();
  const { pregnancies, loading: pregLoading } = usePregnancies();
  const forecast = pregLoading ? null : forecastNextPeriod(
    periods.map((period) => period.start_date), config?.cycle_length ?? null,
    config?.last_period_start ?? null, new Date(), pregnancies,
  );
  return { forecast, loading: loading || pregLoading };
}
