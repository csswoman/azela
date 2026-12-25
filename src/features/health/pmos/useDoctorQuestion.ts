'use client';
import { useState } from 'react';
import { supabase } from '@/lib/supabase';
import { useAppStore } from '@/stores/appStore';

/** Adds questions to the next visit. `state` says how each one, named by an id, is going. */
export function useDoctorQuestion() {
  const userId = useAppStore((s) => s.user?.id ?? null);
  const [state, setState] = useState<Record<string, 'saving' | 'saved' | 'error'>>({});
  const ask = async (id: string, question: string) => {
    if (!userId || state[id] === 'saving' || state[id] === 'saved') return;
    setState((prev) => ({ ...prev, [id]: 'saving' }));
    const { error } = await supabase.from('doctor_questions').insert({ user_id: userId, question: question.slice(0, 500) });
    setState((prev) => ({ ...prev, [id]: error ? 'error' : 'saved' }));
    if (!error) window.dispatchEvent(new Event('doctor-questions:changed'));
  };
  return { state, ask };
}
