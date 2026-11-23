import { create } from 'zustand';
import type { User } from '@supabase/supabase-js';

interface AppState {
  mobileMenuOpen: boolean;
  setMobileMenuOpen: (open: boolean) => void;
  toggleMobileMenu: () => void;

  sidebarCollapsed: boolean;
  setSidebarCollapsed: (collapsed: boolean) => void;
  toggleSidebarCollapsed: () => void;

  isAssistantOpen: boolean;
  toggleAssistant: () => void;
  setAssistantOpen: (open: boolean) => void;

  user: User | null;
  setUser: (user: User | null) => void;
  authReady: boolean;
  setAuthReady: (ready: boolean) => void;
  signupPromptOpen: boolean;
  setSignupPromptOpen: (open: boolean) => void;
}

export const useAppStore = create<AppState>((set) => ({
  mobileMenuOpen: false,
  setMobileMenuOpen: (open) => set({ mobileMenuOpen: open }),
  toggleMobileMenu: () => set((s) => ({ mobileMenuOpen: !s.mobileMenuOpen })),

  sidebarCollapsed: false,
  setSidebarCollapsed: (collapsed) => {
    try {
      localStorage.setItem('sidebar_collapsed', String(collapsed));
    } catch {
      // storage blocked
    }
    set({ sidebarCollapsed: collapsed });
  },
  toggleSidebarCollapsed: () => {
    set((s) => {
      const next = !s.sidebarCollapsed;
      try {
        localStorage.setItem('sidebar_collapsed', String(next));
      } catch {
        // storage blocked
      }
      return { sidebarCollapsed: next };
    });
  },

  isAssistantOpen: false,
  toggleAssistant: () => set((s) => ({ isAssistantOpen: !s.isAssistantOpen })),
  setAssistantOpen: (open) => set({ isAssistantOpen: open }),

  user: null,
  setUser: (user) => set({ user }),
  authReady: false,
  setAuthReady: (authReady) => set({ authReady }),
  signupPromptOpen: false,
  setSignupPromptOpen: (signupPromptOpen) => set({ signupPromptOpen }),
}));
