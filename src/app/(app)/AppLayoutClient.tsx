'use client';

import { useEffect } from 'react';
import { useRouter, usePathname } from 'next/navigation';
import Sidebar from '@/components/layout/Sidebar';
import SmartAssistant from '@/features/assistant/SmartAssistant';
import { useAppStore } from '@/stores/appStore';
import { supabase } from '@/lib/supabase';
import { ensureProfileLoaded, resetProfile } from '@/stores/profileStore';
import { useLanguage } from '@/i18n/LanguageContext';
import { useOfflineSync } from '@/hooks/useOfflineSync';
import { useMedicationReminders } from '@/hooks/useMedicationReminders';
import GuestSignupModal from '@/components/layout/GuestSignupModal';
import { isGuestRoute } from '@/lib/guestAccess';
import { Icon } from '@/components/ui/Icon';
import PinLock from '@/components/layout/PinLock';
import AiConsentDialog from '@/components/layout/AiConsentDialog';
import { clearSyncedLocalData } from '@/lib/signOut';

export default function AppLayoutClient({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const { language, t } = useLanguage();
  const {
    mobileMenuOpen,
    setMobileMenuOpen,
    setSidebarCollapsed,
    isAssistantOpen,
    toggleAssistant,
    setAssistantOpen,
    user,
    setUser,
    authReady,
    setAuthReady,
    setSignupPromptOpen,
  } = useAppStore();
  const isGuest = authReady && !user;

  useOfflineSync();
  useMedicationReminders();

  useEffect(() => {
    try {
      const saved = localStorage.getItem('sidebar_collapsed');
      if (saved === 'true') {
        setSidebarCollapsed(true);
      }
    } catch {
      // storage blocked
    }

    supabase.auth.getUser()
      .then(({ data: { user } }) => setUser(user))
      .catch(() => setUser(null))
      .finally(() => setAuthReady(true));
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      setUser(session?.user ?? null);
      if (_event === 'SIGNED_IN') void ensureProfileLoaded(session?.user?.id ?? null);
      if (_event === 'SIGNED_OUT') {
        resetProfile();
        // Covers sign-outs that don't go through signOutAndClearDevice (expired session, other tab).
        void clearSyncedLocalData();
        router.push('/login');
      }
    });
    return () => subscription.unsubscribe();
  }, []);

  // Guests get the pages they can open, so the bar shows content instead of locks.
  const bottomNavItems = isGuest
    ? [
        { href: '/dashboard', label: t.overview, icon: 'dashboard' },
        { href: '/routines', label: language === 'es' ? 'Rutinas' : 'Routines', icon: 'fitness_center' },
        { href: '/nutrition', label: language === 'es' ? 'Comidas' : 'Meals', icon: 'restaurant' },
        { href: '/articles', label: t.articles, icon: 'menu_book' },
      ]
    : [
        { href: '/dashboard', label: t.overview, icon: 'dashboard' },
        { href: '/log', label: t.dailyLog, icon: 'edit_calendar' },
        { href: '/skincare', label: t.habits, icon: 'check_circle' },
        { href: '/nutrition', label: language === 'es' ? 'Comidas' : 'Meals', icon: 'restaurant' },
      ];

  return (
    <div className="garden-canvas flex h-dvh w-full text-foreground font-display overflow-clip relative transition-colors duration-300">
      {/* Mobile Sidebar Overlay Drawer */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm md:hidden animate-in fade-in duration-200"
          onClick={() => setMobileMenuOpen(false)}
        >
          <div
            className="w-72 max-w-[85vw] h-full bg-background border-r border-border shadow-2xl animate-in slide-in-from-left duration-300"
            onClick={(e) => e.stopPropagation()}
          >
            <Sidebar onClose={() => setMobileMenuOpen(false)} />
          </div>
        </div>
      )}

      {/* Desktop Sidebar */}
      <Sidebar />

      {/* Main Content Area */}
      <main className="flex-1 flex flex-col h-full relative z-10 overflow-clip min-w-0">
        {/* Page Content */}
        <div className="flex-1 overflow-hidden relative">{children}</div>
      </main>
      <PinLock />
      <AiConsentDialog />

      {/* Mobile Bottom Navigation Bar */}
      <nav className="md:hidden fixed bottom-0 left-0 right-0 z-30 bg-card/90 backdrop-blur-xl border-t border-border/60 pt-1 pb-[max(0.25rem,env(safe-area-inset-bottom))] pl-[max(0.25rem,env(safe-area-inset-left))] pr-[max(0.25rem,env(safe-area-inset-right))] flex justify-around items-center shadow-lg transition-colors">
        {bottomNavItems.map((item) => {
          const isActive = pathname === item.href || pathname.startsWith(item.href + '/');
          return (
            <button
              key={item.href}
              onClick={() =>
                isGuest && !isGuestRoute(item.href) ? setSignupPromptOpen(true) : router.push(item.href)
              }
              className={`flex-1 min-w-0 flex flex-col items-center justify-center py-1.5 px-1 rounded-2xl min-h-12 transition-all ${
                isGuest && !isGuestRoute(item.href) ? 'opacity-50' : ''
              } ${

                isActive
                  ? 'text-blossom font-bold scale-105'
                  : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              <Icon
                name={item.icon}
                size={22}
                weight={isActive ? 'bold' : 'regular'}
                className={isActive ? 'text-blossom' : ''}
              />
              <span className="text-[11px] sm:text-xs leading-tight tracking-tight whitespace-nowrap truncate max-w-full">{item.label}</span>
            </button>
          );
        })}
        <button
          type="button"
          onClick={() => setMobileMenuOpen(true)}
          aria-label={language === 'es' ? 'Abrir menú' : 'Open menu'}
          className="flex-1 min-w-0 flex flex-col items-center justify-center py-1.5 px-1 rounded-2xl min-h-12 transition-all text-muted-foreground hover:text-foreground"
        >
          <Icon name="menu" size={22} weight="regular" />
          <span className="text-[11px] sm:text-xs leading-tight tracking-tight">{language === 'es' ? 'Menú' : 'Menu'}</span>
        </button>
      </nav>

      {/* Floating AI Assistant Button */}
      <button
        onClick={() => (isGuest ? setSignupPromptOpen(true) : toggleAssistant())}
        aria-label={language === 'es' ? 'Abrir asistente' : 'Toggle assistant'}
        className={`fixed bottom-[calc(5.25rem+env(safe-area-inset-bottom))] right-3 md:bottom-6 md:right-6 z-40 flex items-center justify-center w-12 h-12 md:w-16 md:h-16 rounded-full shadow-2xl transition-all duration-300 hover:scale-105 active:scale-95 group ${
          isAssistantOpen
            ? 'bg-secondary text-foreground rotate-90 shadow-secondary/30'
            : 'bg-primary text-primary-foreground shadow-primary/35 hover:shadow-primary/50'
        }`}
      >
        {isAssistantOpen ? (
          <Icon name="close" size={26} weight="bold" />
        ) : (
          <div className="relative flex items-center justify-center">
            <Icon name="chat_circle_dots" size={32} weight="regular" />
            <span className="absolute -top-1 -right-1 flex h-3 w-3">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-sun opacity-75"></span>
              <span className="relative inline-flex rounded-full h-3 w-3 bg-sun border-2 border-primary"></span>
            </span>
          </div>
        )}
      </button>

      {/* Floating AI Window */}
      {isAssistantOpen && (
        <div className="fixed bottom-36 md:bottom-24 right-3 md:right-6 left-3 md:left-auto md:w-[460px] h-[600px] max-h-[76vh] md:max-h-[82vh] z-50 animate-in fade-in slide-in-from-bottom-8 zoom-in-95 duration-300 origin-bottom-right">
          <SmartAssistant onClose={() => setAssistantOpen(false)} />
        </div>
      )}
      <GuestSignupModal />
    </div>
  );
}
