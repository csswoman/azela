'use client';

import { useCallback, useEffect, useState } from 'react';
import { useAppStore } from '@/stores/appStore';

import { userKey } from '@/lib/privacy/userStorage';

// Read and saved articles live on this device only; keyed per account so sign-out clears them.
const key = (kind: 'read' | 'saved', userId: string | null) => userKey(userId, `articles_${kind}`);

function load(k: string): string[] {
  try {
    const raw = localStorage.getItem(k);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed.filter((x) => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

function store(k: string, ids: string[]) {
  try {
    localStorage.setItem(k, JSON.stringify(ids));
  } catch {
    // Storage blocked (private mode): the list still works for this visit.
  }
}

export function useArticleShelf() {
  const userId = useAppStore((s) => s.user?.id ?? null);
  const [read, setRead] = useState<string[]>([]);
  const [saved, setSaved] = useState<string[]>([]);

  useEffect(() => {
    setRead(load(key('read', userId)));
    setSaved(load(key('saved', userId)));
  }, [userId]);

  const markRead = useCallback((id: string) => {
    setRead((prev) => {
      if (prev.includes(id)) return prev;
      const next = [...prev, id];
      store(key('read', userId), next);
      return next;
    });
  }, [userId]);

  const toggleRead = useCallback((id: string) => {
    setRead((prev) => {
      const next = prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id];
      store(key('read', userId), next);
      return next;
    });
  }, [userId]);

  const toggleSaved = useCallback((id: string) => {
    setSaved((prev) => {
      const next = prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id];
      store(key('saved', userId), next);
      return next;
    });
  }, [userId]);

  return { read, saved, markRead, toggleRead, toggleSaved };
}
