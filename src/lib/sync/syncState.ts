export type VisualSyncState = 'device' | 'synced' | 'pending';

export interface SyncCategoryCount {
  id: 'dailyLogs' | 'habitLogs' | 'pcosEntries' | 'workoutLogs' | 'cycleSigns';
  es: string;
  en: string;
  totalLocal: number;
  pending: number;
  state: VisualSyncState;
}

export const SYNC_STATE_COPY: Record<
  VisualSyncState,
  { es: string; en: string; shortEs: string; shortEn: string; icon: string; toneClass: string }
> = {
  device: {
    es: 'Guardado en el dispositivo',
    en: 'Saved on device',
    shortEs: 'En dispositivo',
    shortEn: 'On device',
    icon: 'floppy_disk',
    toneClass: 'bg-agua-soft text-agua-ink',
  },
  synced: {
    es: 'Sincronizado',
    en: 'Synced',
    shortEs: 'Sincronizado',
    shortEn: 'Synced',
    icon: 'check_circle',
    toneClass: 'bg-verde-soft text-verde-ink',
  },
  pending: {
    es: 'Pendiente de sincronización',
    en: 'Pending sync',
    shortEs: 'Pendiente',
    shortEn: 'Pending',
    icon: 'hourglass_empty',
    toneClass: 'bg-durazno-soft text-durazno-ink',
  },
};

export function resolveVisualSyncState(params: {
  signedIn: boolean;
  pendingCount: number;
  hasConflict?: boolean;
}): VisualSyncState {
  if (!params.signedIn) return 'device';
  if (params.pendingCount > 0 || params.hasConflict) return 'pending';
  return 'synced';
}

export function describeCurrentDevice(userAgent?: string): string {
  const ua = userAgent ?? (typeof navigator !== 'undefined' ? navigator.userAgent : '');
  if (!ua) return 'Navegador actual';
  const os = /Windows/i.test(ua)
    ? 'Windows'
    : /iPhone|iPad|iPod/i.test(ua)
      ? 'iOS'
      : /Android/i.test(ua)
        ? 'Android'
        : /Macintosh|Mac OS X/i.test(ua)
          ? 'macOS'
          : /Linux/i.test(ua)
            ? 'Linux'
            : 'Dispositivo';
  const browser = /Edg\//i.test(ua)
    ? 'Edge'
    : /Chrome\//i.test(ua) && !/Chromium/i.test(ua)
      ? 'Chrome'
      : /Firefox\//i.test(ua)
        ? 'Firefox'
        : /Safari\//i.test(ua)
          ? 'Safari'
          : 'Navegador';
  return `${browser} · ${os}`;
}
