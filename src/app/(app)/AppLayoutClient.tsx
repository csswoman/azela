'use client';

import { useEffect } from 'react';
import Link from 'next/link';
import { useRouter, usePathname } from 'next/navigation';
import Sidebar from '@/components/layout/Sidebar';
import SmartAssistant from '@/features/assistant/SmartAssistant';
import { useAppStore } from '@/stores/appStore';
import { supabase } from '@/lib/supabase';
import { ensureProfileLoaded, resetProfile } from '@/stores/profileStore';
import { useLanguage } from '@/i18n/LanguageContext';
import { useOfflineSync } from '@/hooks/useOfflineSync';
import { useMedicationReminders } from '@/hooks/useMedicationReminders';
import { useCareReminders } from '@/hooks/useCareReminders';
import GuestSignupModal from '@/components/layout/GuestSignupModal';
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
  useCareReminders();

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

  useEffect(() => {
    if (!mobileMenuOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMobileMenuOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [mobileMenuOpen, setMobileMenuOpen]);

  // Five mobile destinations (Phase 2): Inicio, Calendario, Registrar, Mi salud, Descubrir.
  // Descubrir opens the mobile drawer with recipes, movement, articles, optional skincare, garden, contextual AI and all tools.
  const bottomNavItems = !authReady
    ? []
    : [
        { href: '/dashboard', label: language === 'es' ? 'Inicio' : 'Home', icon: 'dashboard' },
        { href: '/period-history', label: language === 'es' ? 'Calendario' : 'Calendar', icon: 'calendar_month' },
        { href: '/log', label: language === 'es' ? 'Registrar' : 'Log', icon: 'edit_calendar' },
        { href: '/trends', label: language === 'es' ? 'Mi salud' : 'My health', icon: 'monitoring' },
      ];
  const discoverLinks = [
    { href: '/nutrition', label: language === 'es' ? 'Recetas y alimentación' : 'Recipes & nutrition', icon: 'restaurant' },
    { href: '/routines', label: language === 'es' ? 'Ejercicio y movimiento' : 'Movement & routines', icon: 'fitness_center' },
    { href: '/articles', label: language === 'es' ? 'Artículos' : 'Articles', icon: 'menu_book' },
    { href: '/skincare', label: language === 'es' ? 'Cuidado opcional' : 'Optional skincare', icon: 'skincare' },
    { href: '/garden', label: language === 'es' ? 'Mi jardín' : 'My garden', icon: 'local_florist' },
  ];
  const isDiscoverActive = discoverLinks.some((d) => pathname === d.href || pathname.startsWith(d.href + '/'));

  return (
    <div className="garden-canvas flex h-dvh w-full text-foreground font-display overflow-clip relative transition-colors duration-300">
      {/* Mobile Sidebar Overlay Drawer */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm md:hidden animate-in fade-in duration-200"
          onClick={() => setMobileMenuOpen(false)}
        >
          <div
            className="w-72 max-w-[85vw] h-full bg-background border-r border-border animate-in slide-in-from-left duration-300 flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-4 pt-4 pb-3 border-b border-border bg-card shrink-0">
              <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-2">
                {language === 'es' ? 'Descubrir' : 'Discover'}
              </p>
              <div className="grid grid-cols-2 gap-1.5">
                {discoverLinks.map((item) => {
                  const locked = isGuest && !['/routines', '/nutrition', '/articles'].includes(item.href);
                  if (locked) {
                    return (
                      <button
                        key={item.href}
                        type="button"
                        onClick={() => { setMobileMenuOpen(false); setSignupPromptOpen(true); }}
                        className="flex items-center gap-2 min-h-10 px-2.5 rounded-xl bg-muted/60 text-xs font-medium text-muted-foreground text-left cursor-pointer"
                      >
                        <Icon name={item.icon} size={16} />
                        <span className="truncate flex-1">{item.label}</span>
                        <Icon name="lock" size={12} />
                      </button>
                    );
                  }
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      onNavigate={() => setMobileMenuOpen(false)}
                      className="flex items-center gap-2 min-h-10 px-2.5 rounded-xl bg-muted/60 hover:bg-segmented text-xs font-medium text-foreground transition-colors"
                    >
                      <Icon name={item.icon} size={16} className="text-primary shrink-0" />
                      <span className="truncate">{item.label}</span>
                    </Link>
                  );
                })}
                {!isGuest && (
                  <button
                    type="button"
                    onClick={() => { setMobileMenuOpen(false); toggleAssistant(); }}
                    className="flex items-center gap-2 min-h-10 px-2.5 rounded-xl bg-rosa-soft text-vino text-xs font-semibold text-left cursor-pointer"
                  >
                    <Icon name="auto_awesome" size={16} />
                    <span className="truncate">{language === 'es' ? 'Asistente IA' : 'AI assistant'}</span>
                  </button>
                )}
              </div>
            </div>
            <div className="flex-1 min-h-0 overflow-hidden">
              <Sidebar onClose={() => setMobileMenuOpen(false)} />
            </div>
          </div>
        </div>
      )}

      {/* Desktop Sidebar */}
      <Sidebar />

      {/* Main Content Area */}
      <main className="flex-1 flex flex-col h-full relative overflow-clip min-w-0 pb-[calc(4rem+env(safe-area-inset-bottom))] md:pb-0">
        {/* Page Content */}
        <div className="flex-1 min-w-0 overflow-hidden relative">{children}</div>
      </main>
      <PinLock />
      <AiConsentDialog />

      {/* Mobile Bottom Navigation Bar: 5 destinations */}
      <nav aria-label={language === 'es' ? 'Navegación móvil' : 'Mobile navigation'} className="md:hidden fixed bottom-0 left-0 right-0 z-30 bg-card/95 backdrop-blur-xl border-t border-border pt-1 pb-[max(0.25rem,env(safe-area-inset-bottom))] pl-[max(0.25rem,env(safe-area-inset-left))] pr-[max(0.25rem,env(safe-area-inset-right))] flex items-center gap-0.5 transition-colors">
        {bottomNavItems.map((item) => {
          const isActive = pathname === item.href || pathname.startsWith(item.href + '/');
          const locked = isGuest && item.href !== '/dashboard';
          if (locked) {
            return (
              <button
                key={item.href}
                type="button"
                onClick={() => setSignupPromptOpen(true)}
                aria-label={item.label}
                aria-haspopup="dialog"
                className="flex-1 min-w-0 flex flex-col items-center justify-center gap-0.5 py-1.5 px-1 rounded-2xl min-h-12 transition-colors text-muted-foreground hover:text-foreground cursor-pointer"
              >
                <Icon name={item.icon} size={22} weight="regular" />
                <span className="text-[12px] leading-tight tracking-tight whitespace-nowrap truncate max-w-full">{item.label}</span>
              </button>
            );
          }
          return (
            <Link
              key={item.href}
              href={item.href}
              aria-current={isActive ? 'page' : undefined}
              className={`flex-1 min-w-0 flex flex-col items-center justify-center gap-0.5 py-1.5 px-1 rounded-2xl min-h-12 transition-colors ${
                isActive ? 'text-blossom font-bold' : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              <Icon name={item.icon} size={22} weight={isActive ? 'bold' : 'regular'} />
              <span className="text-[12px] leading-tight tracking-tight whitespace-nowrap truncate max-w-full">{item.label}</span>
            </Link>
          );
        })}
        <button
          type="button"
          onClick={() => setMobileMenuOpen(true)}
          aria-label={language === 'es' ? 'Descubrir y menú' : 'Discover and menu'}
          aria-expanded={mobileMenuOpen}
          className={`flex-1 min-w-0 flex flex-col items-center justify-center gap-0.5 py-1.5 px-1 rounded-2xl min-h-12 transition-colors cursor-pointer ${
            mobileMenuOpen || isDiscoverActive ? 'text-blossom font-bold' : 'text-muted-foreground hover:text-foreground'
          }`}
        >
          <Icon name="explore" size={22} weight={mobileMenuOpen || isDiscoverActive ? 'bold' : 'regular'} />
          <span className="text-[12px] leading-tight tracking-tight whitespace-nowrap truncate max-w-full">{language === 'es' ? 'Descubrir' : 'Discover'}</span>
        </button>
      </nav>

      {/* Floating AI Window */}
      {isAssistantOpen && (
        <div className="fixed bottom-20 md:bottom-24 right-3 md:right-6 left-3 md:left-auto md:w-[460px] h-[600px] max-h-[76vh] md:max-h-[82vh] z-50 animate-in fade-in slide-in-from-bottom-8 zoom-in-95 duration-300 origin-bottom-right">
          <SmartAssistant onClose={() => setAssistantOpen(false)} />
        </div>
      )}
      <GuestSignupModal />
    </div>
  );
}
