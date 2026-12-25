'use client';
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';

/** The features of the landing, shown one at a time in the same panel. */
export const CHAPTERS = [
  { id: 'registro', label: 'Registro diario', icon: 'mood', color: 'var(--rosa)' },
  { id: 'sintomas', label: 'Síntomas', icon: 'pmos', color: 'var(--lila)' },
  { id: 'ciclo', label: 'Ciclo', icon: 'calendar_month', color: 'var(--vino)' },
  { id: 'comidas', label: 'Comidas', icon: 'restaurant', color: 'var(--verde)' },
  { id: 'movimiento', label: 'Movimiento', icon: 'fitness_center', color: 'var(--agua)' },
  { id: 'piel', label: 'Piel', icon: 'skincare', color: 'var(--durazno)' },
  { id: 'consulta', label: 'Consulta', icon: 'description', color: 'var(--rosa-light)' },
] as const;
export type ChapterId = (typeof CHAPTERS)[number]['id'];

const Active = createContext<{ active: ChapterId; open: (id: ChapterId) => void }>({ active: 'registro', open: () => {} });
export const useActive = () => useContext(Active);

export function ActiveProvider({ children }: { children: ReactNode }) {
  const [active, open] = useState<ChapterId>('registro');
  // A link such as #piel opens that feature.
  useEffect(() => {
    const read = () => {
      const id = CHAPTERS.find((c) => c.id === location.hash.slice(1))?.id;
      if (id) { open(id); document.getElementById('dashboard-preview')?.scrollIntoView(); }
    };
    read();
    addEventListener('hashchange', read);
    return () => removeEventListener('hashchange', read);
  }, []);
  return <Active.Provider value={{ active, open }}>{children}</Active.Provider>;
}
