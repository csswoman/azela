'use client';
import { useEffect, useSyncExternalStore } from 'react';
import { CYCLE_CHANGED_EVENT, RECORDS_REFRESH_EVENT } from '@/lib/sync/recordEvents';

const events = [RECORDS_REFRESH_EVENT, CYCLE_CHANGED_EVENT, 'cyclesync:today-changed', 'health:refresh'];
const subscribers = new Set<() => void>();
let revision = 0;
let channel: BroadcastChannel | null = null;
function refresh() {
  revision += 1;
  subscribers.forEach((notify) => notify());
}

function broadcastRefresh() {
  refresh();
  channel?.postMessage(null);
}

function subscribe(notify: () => void) {
  if (!subscribers.size) {
    events.forEach((event) => window.addEventListener(event, broadcastRefresh));
    if (typeof BroadcastChannel !== 'undefined') {
      channel = new BroadcastChannel('cyclesync:record-updates');
      channel.onmessage = refresh;
    }
  }
  subscribers.add(notify);
  return () => {
    subscribers.delete(notify);
    if (!subscribers.size) {
      events.forEach((event) => window.removeEventListener(event, broadcastRefresh));
      channel?.close();
      channel = null;
    }
  };
}

export function useRecordsRevision() {
  return useSyncExternalStore(subscribe, () => revision, () => 0);
}

/** Keep publishing across the app, including screens that only write records. */
export function useRecordEventBridge() {
  useEffect(() => subscribe(() => {}), []);
}
