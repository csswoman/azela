'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { signOutAndClearDevice } from '@/lib/signOut';
import { supabase } from '@/lib/supabase';
import { useLanguage } from '@/i18n/LanguageContext';
import { useTheme } from '@/lib/theme';
import { useAppStore } from '@/stores/appStore';
import { isGuestRoute } from '@/lib/guestAccess';
import { useOnboardingAnswers } from '@/hooks/useOnboardingAnswers';
import { useNavGroups } from '@/hooks/useNavGroups';
import { activeNav, guestLinks, type NavGroup, type NavGroupId, type NavLink, type NavSection } from '@/lib/navigation';
import { Icon } from '@/components/ui/Icon';
import { Logo } from '@/components/ui/Logo';
import { SyncStateBadge } from '@/components/ui/SyncStateBadge';
import { useSyncSummary } from '@/hooks/useSyncSummary';
import { PIN_CHANGED_EVENT, PIN_LOCK_NOW_EVENT } from '@/components/layout/PinLock';
import { loadPinRecord } from '@/lib/privacy/pin';

const GOAL_SHORT_LABEL = {
  es: { performance: 'Rendimiento', pmos: 'SOMP', fertility: 'Fertilidad', wellness: 'Bienestar' },
  en: { performance: 'Performance', pmos: 'PMOS', fertility: 'Fertility', wellness: 'Wellness' },
} as const;

function getInitials(name?: string | null, email?: string | null, fallback = 'U'): string {
  const source = name?.trim();
  if (source) {
    const parts = source.split(/\s+/).filter(Boolean);
    if (parts.length >= 2) return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
    return source.slice(0, 2).toUpperCase();
  }
  const mail = email?.trim();
  if (mail) return mail.slice(0, 2).toUpperCase();
  return fallback;
}

interface SidebarProps {
  onClose?: () => void;
}

interface NavItemProps {
  href: string;
  label: string;
  icon: string;
  badge?: number;
  active: boolean;
  locked?: boolean;
  onClose?: () => void;
  collapsed?: boolean;
}

const NavItem: React.FC<NavItemProps> = ({ href, label, icon, badge, active: isActive, locked, onClose, collapsed }) => {
  const setSignupPromptOpen = useAppStore((s) => s.setSignupPromptOpen);
  const { language } = useLanguage();
  const className = `nav-item relative flex items-center gap-3 rounded-full cursor-pointer group transition-colors ${
    collapsed ? 'justify-center size-10 mx-auto' : 'w-full text-left px-4 py-2'
  } ${isActive ? '' : 'text-muted-foreground hover:text-foreground'}`;
  const content = (
    <>
      <Icon
        name={icon}
        size={20}
        weight={isActive ? 'bold' : 'regular'}
        className={isActive ? 'text-primary-foreground' : 'text-muted-foreground group-hover:text-foreground'}
      />
      {!collapsed && <span className={`text-sm flex-1 ${isActive ? 'font-bold' : 'font-medium'}`}>{label}</span>}
      {!locked && badge != null && badge > 0 && (
        <span
          className={
            collapsed
              ? 'absolute -top-0.5 -right-0.5 min-w-4 h-4 px-1 rounded-full bg-primary text-primary-foreground text-[10px] font-bold grid place-items-center tabular-nums'
              : `min-w-5 h-5 px-1.5 rounded-full text-xs font-semibold grid place-items-center tabular-nums ${
                  isActive ? 'bg-primary-foreground/20 text-primary-foreground' : 'bg-rosa-soft text-vino'
                }`
          }
        >
          {badge > 99 ? '99+' : badge}
        </span>
      )}
      {locked && <Icon name="lock" size={collapsed ? 10 : 16} className={collapsed ? 'absolute top-1 right-1' : ''} />}
    </>
  );

  return locked ? (
    <button type="button" onClick={() => { setSignupPromptOpen(true); onClose?.(); }}
      className={className} aria-label={`${label}, ${language === 'es' ? 'necesita una cuenta' : 'needs an account'}`} title={collapsed ? label : undefined} aria-haspopup="dialog">
      {content}
    </button>
  ) : (
    <Link href={href} onNavigate={onClose} className={className} aria-current={isActive ? 'page' : undefined}
      aria-label={collapsed ? label : undefined} title={collapsed ? label : undefined}>
      {content}
    </Link>
  );
};

const Sidebar: React.FC<SidebarProps> = ({ onClose }) => {
  const { t, language, setLanguage } = useLanguage();
  const { theme, setTheme } = useTheme();
  const isDarkMode = theme === 'dark';
  const pathname = usePathname();
  const router = useRouter();
  const { user, authReady, setSignupPromptOpen, sidebarCollapsed, toggleSidebarCollapsed, isAssistantOpen, toggleAssistant } = useAppStore();
  const answers = useOnboardingAnswers();
  const goal = answers.goal;
  const isGuest = authReady && !user;
  const isCollapsed = !onClose && sidebarCollapsed;

  const [profileMenuOpen, setProfileMenuOpen] = useState(false);
  const profileMenuRef = useRef<HTMLDivElement>(null);
  const [visitBadge, setVisitBadge] = useState(0);
  const [hasPin, setHasPin] = useState(false);
  const syncSummary = useSyncSummary();

  useEffect(() => {
    const syncPin = () => setHasPin(loadPinRecord() !== null);
    syncPin();
    window.addEventListener(PIN_CHANGED_EVENT, syncPin);
    return () => window.removeEventListener(PIN_CHANGED_EVENT, syncPin);
  }, []);

  useEffect(() => {
    if (!user?.id) {
      setVisitBadge(0);
      return;
    }
    let active = true;
    const loadQuestionsCount = async () => {
      try {
        const { count } = await supabase
          .from('doctor_questions')
          .select('id', { count: 'exact', head: true })
          .eq('user_id', user.id)
          .eq('done', false);
        if (active && typeof count === 'number') setVisitBadge(count);
      } catch {
        // Ignore network errors for sidebar badge
      }
    };
    void loadQuestionsCount();
    const onChanged = () => { void loadQuestionsCount(); };
    window.addEventListener('doctor-questions:changed', onChanged);
    return () => {
      active = false;
      window.removeEventListener('doctor-questions:changed', onChanged);
    };
  }, [user?.id]);

  useEffect(() => {
    if (!profileMenuOpen) return;
    const handlePointerDown = (e: MouseEvent) => {
      if (profileMenuRef.current && !profileMenuRef.current.contains(e.target as Node)) {
        setProfileMenuOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setProfileMenuOpen(false);
    };
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [profileMenuOpen]);

  const langKey = language === 'es' ? 'es' : 'en';
  const displayName = isGuest
    ? t.guestUser
    : user?.user_metadata?.full_name || (language === 'es' ? 'Usuaria' : 'User');
  const displayEmail = isGuest ? t.guestBrowsing : user?.email || '';
  const avatarUrl = !isGuest ? (user?.user_metadata?.avatar_url as string | undefined) : undefined;
  const initials = getInitials(
    isGuest ? null : (user?.user_metadata?.full_name as string | undefined),
    isGuest ? null : user?.email,
    language === 'es' ? 'U' : 'U'
  );
  const focusText = isGuest
    ? (language === 'es' ? 'Modo invitada' : 'Guest mode')
    : `${language === 'es' ? 'Enfoque' : 'Focus'}: ${goal ? GOAL_SHORT_LABEL[langKey][goal] : GOAL_SHORT_LABEL[langKey].wellness} · ${language.toUpperCase()}`;

  const groups = useNavGroups();
  const { group: activeGroup, section: activeSection } = activeNav(groups, pathname);
  const hiddenSections = groups.flatMap((g) => g.sections.filter((s) => !s.prioritized));
  const activeIsHidden = !!activeSection && !activeSection.prioritized;

  // The group you are in opens by itself; the others stay as you left them.
  const [openGroups, setOpenGroups] = useState<Partial<Record<NavGroupId | 'more', boolean>>>({});
  const activeKey = activeIsHidden ? 'more' : activeGroup?.id;
  useEffect(() => {
    if (activeKey) setOpenGroups((prev) => ({ ...prev, [activeKey]: true }));
  }, [activeKey]);
  const toggleGroup = (id: NavGroupId | 'more') => setOpenGroups((prev) => ({ ...prev, [id]: !prev[id] }));

  const renderSection = (item: NavLink) => (
    <NavItem
      key={item.href}
      href={item.href}
      label={item.label}
      icon={item.icon}
      badge={item.href === '/visit' ? visitBadge : undefined}
      active={(activeSection ?? activeGroup)?.href === item.href}
      locked={isGuest && !isGuestRoute(item.href)}
      onClose={onClose}
      collapsed={isCollapsed}
    />
  );

  const renderExpandable = (id: NavGroupId | 'more', label: string, icon: string, sections: NavSection[]) => {
    const open = !!openGroups[id];
    const isCurrent = activeKey === id;
    const badge = !open && sections.some((s) => s.href === '/visit') ? visitBadge : 0;
    return (
      <div key={id} className={`flex flex-col gap-0.5 ${isCollapsed ? 'w-full items-center' : ''}`}>
        <button
          type="button"
          aria-expanded={open}
          aria-label={isCollapsed ? label : undefined}
          title={isCollapsed ? label : undefined}
          onClick={() => toggleGroup(id)}
          className={`relative flex items-center gap-3 rounded-full transition-colors cursor-pointer hover:bg-muted/70 hover:text-foreground ${
            isCollapsed ? 'justify-center size-10' : 'w-full text-left px-4 min-h-10'
          } ${isCurrent ? 'text-foreground' : 'text-muted-foreground'}`}
        >
          <Icon name={icon} size={20} weight={isCurrent ? 'bold' : 'regular'} />
          {!isCollapsed && (
            <>
              <span className={`text-sm flex-1 ${isCurrent ? 'font-bold' : 'font-medium'}`}>{label}</span>
              {badge > 0 && (
                <span className="min-w-5 h-5 px-1.5 rounded-full text-xs font-semibold grid place-items-center tabular-nums bg-rosa-soft text-vino">
                  {badge > 99 ? '99+' : badge}
                </span>
              )}
              <Icon name="expand_more" size={18} className={`motion-safe:transition-transform ${open ? 'rotate-180' : ''}`} />
            </>
          )}
        </button>
        {open && (
          <div className={`flex flex-col gap-0.5 ${isCollapsed ? 'w-full items-center' : 'pl-3'}`}>{sections.map(renderSection)}</div>
        )}
      </div>
    );
  };

  const renderGroup = (g: NavGroup) =>
    g.sections.length > 0 ? (
      renderExpandable(g.id, g.label, g.icon, g.sections.filter((s) => s.prioritized))
    ) : (
      <NavItem
        key={g.id}
        href={g.href}
        label={g.label}
        icon={g.icon}
        active={activeGroup?.id === g.id}
        locked={isGuest && !isGuestRoute(g.href)}
        onClose={onClose}
        collapsed={isCollapsed}
      />
    );

  // The phone drawer shows everything open, under headings: nothing to unfold.
  const renderHeading = (label: string, sections: NavLink[]) => (
    <section key={label} aria-label={label} className="flex flex-col gap-0.5 pt-3">
      <h2 className="px-4 pb-1 text-xs font-semibold text-muted-foreground">{label}</h2>
      {sections.map(renderSection)}
    </section>
  );
  const renderDrawerNav = () => {
    if (isGuest) {
      const { open, locked } = guestLinks(groups);
      return (
        <>
          {open.map(renderSection)}
          {renderHeading(language === 'es' ? 'Con una cuenta' : 'With an account', locked)}
        </>
      );
    }
    return (
      <>
        {groups.filter((g) => g.sections.length === 0).map(renderSection)}
        {groups.filter((g) => g.sections.some((s) => s.prioritized)).map((g) => renderHeading(g.label, g.sections.filter((s) => s.prioritized)))}
        {hiddenSections.length > 0 && renderHeading(language === 'es' ? 'Más herramientas' : 'More tools', hiddenSections)}
      </>
    );
  };

  return (
    <aside
      className={`relative ${profileMenuOpen ? 'z-30' : 'z-10'} ${
        onClose ? 'w-full px-4 pt-[max(1rem,env(safe-area-inset-top))] pb-[max(1rem,env(safe-area-inset-bottom))]' : isCollapsed ? 'w-20 p-2.5' : 'w-64 p-4'
      } h-full flex-shrink-0 ${onClose ? '' : 'border-r border-border'} bg-card flex flex-col justify-between transition-all duration-300 ease-in-out ${
        onClose ? 'flex' : 'hidden md:flex'
      }`}
    >
      {/* Top Section: Branding & Collapse Toggle */}
      {!isCollapsed ? (
        <div className="flex items-center justify-between px-2 pb-4 border-b border-border/40 flex-shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <Logo size={40} priority />
            <div className="flex flex-col min-w-0">
              <span className="text-foreground text-xl font-bold tracking-tight truncate">Azela</span>
              <p className="text-muted-foreground text-xs font-normal truncate">
                {language === 'es' ? 'Salud integral' : 'Holistic health'}
              </p>
            </div>
          </div>

          {!onClose && (
            <button
              type="button"
              onClick={toggleSidebarCollapsed}
              className="hidden md:inline-flex text-muted-foreground hover:text-foreground size-8 items-center justify-center rounded-full hover:bg-card transition-colors"
              title={language === 'es' ? 'Colapsar menú' : 'Collapse menu'}
              aria-label={language === 'es' ? 'Colapsar menú' : 'Collapse menu'}
            >
              <Icon name="sidebar" size={19} />
            </button>
          )}

          {onClose && (
            <button
              type="button"
              onClick={onClose}
              className="md:hidden relative z-20 text-muted-foreground hover:text-foreground size-11 -mr-2 inline-flex items-center justify-center rounded-full [@media(hover:hover)]:hover:bg-card transition-colors cursor-pointer"
              aria-label={language === 'es' ? 'Cerrar menú' : 'Close menu'}
            >
              <Icon name="close" size={20} />
            </button>
          )}
        </div>
      ) : (
        <div className="flex flex-col items-center gap-2.5 pb-3 border-b border-border/40 flex-shrink-0">
          <Logo size={36} alt="Azela" />
          <button
            type="button"
            onClick={toggleSidebarCollapsed}
            className="text-muted-foreground hover:text-foreground size-10 inline-flex items-center justify-center rounded-xl hover:bg-card border border-transparent hover:border-border/60 transition-colors"
            title={language === 'es' ? 'Expandir menú' : 'Expand menu'}
            aria-label={language === 'es' ? 'Expandir menú' : 'Expand menu'}
          >
            <Icon name="sidebar" size={20} />
          </button>
        </div>
      )}

      {/* Nav Menu with independent scroll */}
      <nav
        aria-label={language === 'es' ? 'Navegación principal' : 'Main navigation'}
        className={`flex-1 overflow-y-auto min-h-0 flex flex-col gap-0.5 pt-2 pb-3 scrollbar-hide my-1 ${
          isCollapsed ? 'px-0 items-center' : 'pr-1'
        }`}
      >
        {onClose ? renderDrawerNav() : (
          <>
            {groups.map(renderGroup)}
            {hiddenSections.length > 0 &&
              renderExpandable('more', language === 'es' ? 'Más herramientas' : 'More tools', 'more_horiz', hiddenSections)}
          </>
        )}
      </nav>

      {/* Bottom Pinned Profile & Account Popover */}
      <div
        ref={profileMenuRef}
        className={`relative pt-3 border-t border-border/60 flex-shrink-0 ${isCollapsed ? 'flex justify-center' : ''}`}
      >
        {profileMenuOpen && (
          <div
            role="menu"
            aria-label={language === 'es' ? 'Menú de cuenta' : 'Account menu'}
            className={`absolute z-50 bg-popover text-popover-foreground border border-border-separator rounded-3xl p-2 ${
              isCollapsed ? 'bottom-0 left-full ml-3 w-72' : 'bottom-full left-0 right-0 mb-2'
            }`}
          >
            {/* User header */}
            <div className="flex items-center gap-3 px-2.5 py-2">
              <div className="size-9 rounded-full bg-primary text-primary-foreground flex items-center justify-center text-xs font-bold shrink-0 overflow-hidden">
                {avatarUrl ? (
                  <img src={avatarUrl} alt={displayName} className="size-full object-cover" />
                ) : (
                  initials
                )}
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold text-foreground truncate">{displayName}</p>
                {displayEmail && (
                  <p className="text-xs text-muted-foreground truncate">{displayEmail}</p>
                )}
              </div>
            </div>

            <div className="my-1.5 h-px bg-border" />

            {/* Language segmented control */}
            <div className="flex items-center justify-between gap-2 px-2.5 min-h-10">
              <div className="flex items-center gap-2.5 text-sm font-medium text-foreground">
                <Icon name="language" size={18} className="text-muted-foreground" />
                <span>{language === 'es' ? 'Idioma' : 'Language'}</span>
              </div>
              <div className="inline-flex items-center bg-segmented p-0.5 rounded-full" role="group" aria-label={language === 'es' ? 'Idioma' : 'Language'}>
                <button
                  type="button"
                  onClick={() => setLanguage('es')}
                  aria-pressed={language === 'es'}
                  className={`min-h-7 px-2.5 rounded-full text-xs font-semibold transition-colors cursor-pointer ${
                    language === 'es'
                      ? 'bg-primary text-primary-foreground'
                      : 'text-muted-foreground hover:text-foreground'
                  }`}
                >
                  ES
                </button>
                <button
                  type="button"
                  onClick={() => setLanguage('en')}
                  aria-pressed={language === 'en'}
                  className={`min-h-7 px-2.5 rounded-full text-xs font-semibold transition-colors cursor-pointer ${
                    language === 'en'
                      ? 'bg-primary text-primary-foreground'
                      : 'text-muted-foreground hover:text-foreground'
                  }`}
                >
                  EN
                </button>
              </div>
            </div>

            {/* Dark mode switch */}
            <div className="flex items-center justify-between gap-2 px-2.5 min-h-10">
              <div className="flex items-center gap-2.5 text-sm font-medium text-foreground">
                <Icon name="dark_mode" size={18} className="text-muted-foreground" />
                <span>{t.darkMode}</span>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={isDarkMode}
                aria-label={t.darkMode}
                onClick={() => setTheme(isDarkMode ? 'light' : 'dark')}
                className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors cursor-pointer ${
                  isDarkMode ? 'bg-primary' : 'bg-segmented border border-border-empty'
                }`}
              >
                <span
                  className={`inline-block size-4 rounded-full bg-card transition-transform ${
                    isDarkMode ? 'translate-x-6' : 'translate-x-1'
                  }`}
                />
              </button>
            </div>

            <div className="my-1.5 h-px bg-border" />

            {/* Account & preferences actions */}
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setProfileMenuOpen(false);
                if (isGuest) {
                  setSignupPromptOpen(true);
                } else {
                  router.push('/archetype');
                }
                onClose?.();
              }}
              className="w-full flex items-center gap-2.5 px-2.5 min-h-10 rounded-xl text-sm font-medium text-foreground hover:bg-muted transition-colors cursor-pointer text-left"
            >
              <Icon name="sparkle" size={18} className="text-muted-foreground" />
              <span className="truncate">{t.personalizeExperience}</span>
            </button>

            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setProfileMenuOpen(false);
                if (isGuest) {
                  setSignupPromptOpen(true);
                } else {
                  router.push('/settings');
                }
                onClose?.();
              }}
              className="w-full flex items-center gap-2.5 px-2.5 min-h-10 rounded-xl text-sm font-medium text-foreground hover:bg-muted transition-colors cursor-pointer text-left"
            >
              <Icon name="settings" size={18} className="text-muted-foreground" />
              <span className="truncate">{t.settings}</span>
            </button>

            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setProfileMenuOpen(false);
                router.push('/privacy');
                onClose?.();
              }}
              className="w-full flex items-center gap-2.5 px-2.5 min-h-10 rounded-xl text-sm font-medium text-foreground hover:bg-muted transition-colors cursor-pointer text-left"
            >
              <Icon name="help" size={18} className="text-muted-foreground" />
              <span className="truncate">{language === 'es' ? 'Ayuda y privacidad' : 'Help & privacy'}</span>
            </button>

            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setProfileMenuOpen(false);
                if (isGuest) {
                  setSignupPromptOpen(true);
                } else {
                  router.push('/settings#privacy');
                }
                onClose?.();
              }}
              className="w-full flex items-center justify-between gap-2 px-2.5 min-h-10 rounded-xl text-sm font-medium text-foreground hover:bg-muted transition-colors cursor-pointer text-left"
            >
              <span className="flex items-center gap-2.5 min-w-0">
                <Icon name="shield_lock" size={18} className="text-muted-foreground" />
                <span className="truncate">{language === 'es' ? 'Centro de privacidad' : 'Privacy center'}</span>
              </span>
              <SyncStateBadge state={syncSummary.state} language={language} compact />
            </button>

            {hasPin && (
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setProfileMenuOpen(false);
                  window.dispatchEvent(new Event(PIN_LOCK_NOW_EVENT));
                  onClose?.();
                }}
                className="w-full flex items-center gap-2.5 px-2.5 min-h-10 rounded-xl text-sm font-medium text-foreground hover:bg-muted transition-colors cursor-pointer text-left"
              >
                <Icon name="lock" size={18} className="text-muted-foreground" />
                <span className="truncate">{language === 'es' ? 'Bloquear app ahora' : 'Lock app now'}</span>
              </button>
            )}

            <div className="my-1.5 h-px bg-border" />

            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setProfileMenuOpen(false);
                if (isGuest) {
                  router.push('/login');
                  onClose?.();
                } else {
                  void signOutAndClearDevice(language === 'es');
                }
              }}
              className={`w-full flex items-center gap-2.5 px-2.5 min-h-10 rounded-xl text-sm font-medium transition-colors cursor-pointer text-left ${
                isGuest ? 'text-foreground hover:bg-muted' : 'text-vino hover:bg-rosa-soft'
              }`}
            >
              <Icon
                name={isGuest ? 'login' : 'logout'}
                size={18}
                className={isGuest ? 'text-muted-foreground' : 'text-vino'}
              />
              <span>{isGuest ? t.guestSignIn : t.logout}</span>
            </button>
          </div>
        )}

        {!isCollapsed ? (
          <>
            <button
              type="button"
              onClick={() => {
                if (isGuest) {
                  setSignupPromptOpen(true);
                } else {
                  toggleAssistant();
                }
                onClose?.();
              }}
              aria-label={language === 'es' ? 'Abrir asistente' : 'Toggle assistant'}
              aria-expanded={isAssistantOpen}
              className={`flex w-full items-center gap-3 px-3 min-h-10 mb-2 rounded-full text-sm font-semibold transition-colors cursor-pointer ${
                isAssistantOpen
                  ? 'bg-secondary text-foreground'
                  : 'bg-primary text-primary-foreground hover:bg-primary/90'
              }`}
            >
              <Icon name={isAssistantOpen ? 'close' : 'chat_circle_dots'} size={18} />
              <span className="flex-1 truncate text-left">{language === 'es' ? 'Asistente' : 'Assistant'}</span>
              {isGuest && <Icon name="lock" size={16} />}
            </button>
            <button
              type="button"
              onClick={() => setProfileMenuOpen((open) => !open)}
            aria-expanded={profileMenuOpen}
            aria-haspopup="menu"
            className="w-full flex items-center gap-3 px-2.5 py-2 min-h-12 rounded-2xl bg-muted hover:bg-segmented transition-colors text-left cursor-pointer"
          >
            <div className="size-9 rounded-full bg-primary text-primary-foreground flex items-center justify-center text-xs font-bold shrink-0 overflow-hidden">
              {avatarUrl ? (
                <img src={avatarUrl} alt={displayName} className="size-full object-cover" />
              ) : (
                initials
              )}
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold text-foreground truncate">{displayName}</p>
              <p className="text-xs text-muted-foreground truncate">{focusText}</p>
            </div>
            <Icon
              name={profileMenuOpen ? 'expand_less' : 'expand_more'}
              size={18}
              className="text-muted-foreground shrink-0"
            />
          </button>
          </>
        ) : (
          <div className="flex flex-col items-center gap-2">
            <button
              type="button"
              onClick={() => (isGuest ? setSignupPromptOpen(true) : toggleAssistant())}
              aria-label={language === 'es' ? 'Abrir asistente' : 'Toggle assistant'}
              aria-expanded={isAssistantOpen}
              title={language === 'es' ? 'Asistente' : 'Assistant'}
              className={`hidden md:flex size-11 rounded-full items-center justify-center transition-colors cursor-pointer ${
                isAssistantOpen
                  ? 'bg-secondary text-foreground'
                  : 'bg-primary text-primary-foreground hover:bg-primary/90'
              }`}
            >
              <Icon name={isAssistantOpen ? 'close' : 'chat_circle_dots'} size={20} />
            </button>
            <button
              type="button"
              onClick={() => setProfileMenuOpen((open) => !open)}
            aria-expanded={profileMenuOpen}
            aria-haspopup="menu"
            title={displayName}
            aria-label={displayName}
            className="size-11 rounded-full bg-primary text-primary-foreground flex items-center justify-center text-xs font-bold overflow-hidden hover:opacity-90 transition-opacity cursor-pointer"
          >
            {avatarUrl ? (
              <img src={avatarUrl} alt={displayName} className="size-full object-cover" />
            ) : (
              initials
            )}
          </button>
          </div>
        )}
      </div>
    </aside>
  );
};

export default Sidebar;
