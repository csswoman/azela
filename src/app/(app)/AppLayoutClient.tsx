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
import MobileTopBar from '@/components/layout/MobileTopBar';
import { useNavGroups } from '@/hooks/useNavGroups';
import { isGuestRoute } from '@/lib/guestAccess';
import { activeNav } from '@/lib/navigation';
import { clearSyncedLocalData } from '@/lib/signOut';

export default function AppLayoutClient({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const { language } = useLanguage();
  const {
    mobileMenuOpen,
    setMobileMenuOpen,
    setSidebarCollapsed,
    isAssistantOpen,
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

  // Same five groups as the sidebar; each one opens on its first section.
  const navGroups = useNavGroups();
  const bottomNavItems = authReady ? navGroups : [];
  const activeGroupId = activeNav(navGroups, pathname).group?.id;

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
        <MobileTopBar />
        <div className="flex-1 min-w-0 min-h-0 overflow-hidden relative">{children}</div>
      </main>
      <PinLock />
      <AiConsentDialog />

      {/* Mobile Bottom Navigation Bar: the five groups */}
      <nav aria-label={language === 'es' ? 'Navegación móvil' : 'Mobile navigation'} className="md:hidden fixed bottom-0 left-0 right-0 z-30 bg-card/95 backdrop-blur-xl border-t border-border pt-1 pb-[max(0.25rem,env(safe-area-inset-bottom))] pl-[max(0.25rem,env(safe-area-inset-left))] pr-[max(0.25rem,env(safe-area-inset-right))] flex items-center gap-0.5 transition-colors">
        {bottomNavItems.map((item) => {
          const isActive = item.id === activeGroupId;
          const locked = isGuest && !isGuestRoute(item.href);
          if (locked) {
            return (
              <button
                key={item.id}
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
              key={item.id}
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
