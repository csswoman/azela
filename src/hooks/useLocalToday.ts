'use client';

import { useEffect, useState } from 'react';
import { todayLocal } from '@/features/health/pmos/shared';

/** Returns the current local YYYY-MM-DD date and updates when crossing midnight or regaining visibility. */
export function useLocalToday(): string {
  const [today, setToday] = useState(() => todayLocal());

  useEffect(() => {
    const sync = () => {
      const next = todayLocal();
      setToday((prev) => (prev === next ? prev : next));
    };

    const now = new Date();
    const nextMidnight = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1).getTime();
    const timer = window.setTimeout(sync, Math.max(1000, nextMidnight - now.getTime() + 1000));

    const onVisible = () => {
      if (document.visibilityState === 'visible') sync();
    };
    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('focus', sync);

    return () => {
      window.clearTimeout(timer);
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('focus', sync);
    };
  }, [today]);

  return today;
}
