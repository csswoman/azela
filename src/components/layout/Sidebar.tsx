'use client';

import { usePathname, useRouter } from 'next/navigation';
import { signOutAndClearDevice } from '@/lib/signOut';
import { useLanguage } from '@/i18n/LanguageContext';
import { useAppStore } from '@/stores/appStore';
import { isGuestRoute } from '@/lib/guestAccess';
import { usePmosToolsVisible, useProfileLoaded } from '@/hooks/useOnboardingAnswers';
import { Icon } from '@/components/ui/Icon';
import { Flower } from '@/components/ui/Flower';

interface SidebarProps {
  onClose?: () => void;
}

interface NavItemProps {
  href: string;
  label: string;
  icon: string;
  locked?: boolean;
  onClose?: () => void;
  collapsed?: boolean;
}

const NavItem: React.FC<NavItemProps> = ({ href, label, icon, locked, onClose, collapsed }) => {
  const pathname = usePathname();
  const router = useRouter();
  const setSignupPromptOpen = useAppStore((s) => s.setSignupPromptOpen);
  const isActive = pathname === href || pathname.startsWith(href + '/');

  const handleClick = () => {
    if (locked) {
      setSignupPromptOpen(true);
      onClose?.();
      return;
    }
    router.push(href);
    onClose?.();
  };

  if (collapsed) {
    return (
      <button
        type="button"
        onClick={handleClick}
        title={label}
        aria-label={label}
        className={`nav-item relative flex items-center justify-center size-11 mx-auto rounded-full cursor-pointer group transition-all ${
          isActive ? '' : 'text-muted-foreground hover:text-foreground'
        } ${locked ? 'opacity-60' : ''}`}
        aria-current={isActive ? 'page' : undefined}
        aria-disabled={locked || undefined}
      >
        <Icon
          name={icon}
          size={20}
          weight={isActive ? 'duotone' : 'regular'}
          className={isActive ? 'text-blossom' : 'text-muted-foreground group-hover:text-leaf transition-colors'}
        />
        {locked && (
          <span className="absolute top-1 right-1 size-3.5 rounded-full bg-card border border-border/80 flex items-center justify-center shadow-xs">
            <Icon name="lock" size={9} className="text-muted-foreground" />
          </span>
        )}
      </button>
    );
  }

  return (
    <button
      type="button"
      onClick={handleClick}
      className={`nav-item w-full text-left flex items-center gap-3 px-4 py-2.5 rounded-full cursor-pointer group ${
        isActive ? '' : 'text-muted-foreground hover:text-foreground'
      } ${locked ? 'opacity-60' : ''}`}
      aria-current={isActive ? 'page' : undefined}
      aria-disabled={locked || undefined}
    >
      <Icon
        name={icon}
        size={20}
        weight={isActive ? 'duotone' : 'regular'}
        className={isActive ? 'text-blossom' : 'text-muted-foreground group-hover:text-leaf transition-colors'}
      />
      <span className={`text-sm flex-1 ${isActive ? 'font-bold' : 'font-medium'}`}>{label}</span>
      {locked && <Icon name="lock" size={16} className="text-muted-foreground" />}
      {isActive && !locked && (
        <Flower petal="var(--petal)" center="var(--sun)" petals={5} rotate={18} className="size-4 shrink-0" />
      )}
    </button>
  );
};

const Sidebar: React.FC<SidebarProps> = ({ onClose }) => {
  const { t, language } = useLanguage();
  const router = useRouter();
  const { user, authReady, setSignupPromptOpen, sidebarCollapsed, toggleSidebarCollapsed } = useAppStore();
  const isGuest = authReady && !user;
  // Wait for the stored profile so the PMOS link does not flash in and out.
  const pmosVisible = usePmosToolsVisible();
  const showPmos = useProfileLoaded() && pmosVisible;
  const isCollapsed = !onClose && sidebarCollapsed;

  const navGroups = [
    {
      label: t.navToday,
      items: [
        { href: '/dashboard', label: t.overview, icon: 'dashboard' },
        { href: '/log', label: t.dailyLog, icon: 'edit_calendar' },
      ],
    },
    {
      label: t.navCycle,
      items: [
        { href: '/period-history', label: t.periodHistory, icon: 'history' },
        { href: '/trends', label: t.trends, icon: 'trending_up' },
      ],
    },
    {
      label: t.navPlan,
      items: [
        { href: '/routines', label: t.routines, icon: 'fitness_center' },
        { href: '/nutrition', label: t.mealIdeas, icon: 'restaurant' },
        { href: '/planner', label: t.weeklyPlanner, icon: 'calendar_month' },
      ],
    },
    {
      label: t.navHealth,
      items: [
        ...(showPmos ? [{ href: '/pmos', label: t.pmosToolkit, icon: 'spa' }] : []),
        { href: '/habits', label: t.habits, icon: 'check_circle' },
        { href: '/articles', label: t.articles, icon: 'menu_book' },
        { href: '/export', label: t.exportReport, icon: 'download' },
      ],
    },
  ];

  return (
    <aside
      className={`relative z-10 ${
        onClose ? 'w-full p-4' : isCollapsed ? 'w-20 p-2.5' : 'w-64 p-4'
      } h-full flex-shrink-0 border-r border-border/60 bg-card/70 backdrop-blur-xl flex flex-col justify-between transition-all duration-300 ease-in-out ${
        onClose ? 'flex' : 'hidden md:flex'
      }`}
    >
      {/* Top Section: Branding & Collapse Toggle */}
      {!isCollapsed ? (
        <div className="flex items-center justify-between px-2 pb-4 border-b border-border/40 flex-shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <Flower
              petal="var(--blossom-soft)"
              center="var(--sun)"
              outline="var(--blossom)"
              rotate={15}
              className="size-10 drop-shadow-sm shrink-0"
            />
            <div className="flex flex-col min-w-0">
              <h1 className="text-foreground text-xl font-bold tracking-tight truncate">CycleSync</h1>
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
              onClick={onClose}
              className="md:hidden text-muted-foreground hover:text-foreground size-11 -mr-2 inline-flex items-center justify-center rounded-full [@media(hover:hover)]:hover:bg-card transition-colors"
              aria-label={language === 'es' ? 'Cerrar menú' : 'Close menu'}
            >
              <Icon name="close" size={20} />
            </button>
          )}
        </div>
      ) : (
        <div className="flex flex-col items-center gap-2.5 pb-3 border-b border-border/40 flex-shrink-0">
          <Flower
            petal="var(--blossom-soft)"
            center="var(--sun)"
            outline="var(--blossom)"
            rotate={15}
            className="size-9 drop-shadow-sm"
          />
          <button
            type="button"
            onClick={toggleSidebarCollapsed}
            className="text-muted-foreground hover:text-foreground size-9 inline-flex items-center justify-center rounded-xl hover:bg-card border border-transparent hover:border-border/60 transition-colors"
            title={language === 'es' ? 'Expandir menú' : 'Expand menu'}
            aria-label={language === 'es' ? 'Expandir menú' : 'Expand menu'}
          >
            <Icon name="sidebar" size={20} />
          </button>
        </div>
      )}

      {/* Nav Menu with independent scroll */}
      <nav
        className={`flex-1 overflow-y-auto min-h-0 flex flex-col gap-1 pt-3 pb-8 scrollbar-hide my-1 ${
          isCollapsed ? 'px-0 items-center' : 'pr-1'
        } [mask-image:linear-gradient(to_bottom,black_calc(100%-2rem),transparent)]`}
      >
        {navGroups.map((group, groupIdx) => (
          <div key={group.label} className={`flex flex-col gap-1 mb-2 ${isCollapsed ? 'w-full items-center' : ''}`}>
            {!isCollapsed ? (
              <p className="px-4 pt-2 pb-1 text-[11px] font-bold uppercase tracking-wider text-muted-foreground/70">
                {group.label}
              </p>
            ) : groupIdx > 0 ? (
              <div className="w-8 h-px bg-border/40 mx-auto my-1.5" />
            ) : null}
            {group.items.map((item) => (
              <NavItem
                key={item.href}
                {...item}
                locked={isGuest && !isGuestRoute(item.href)}
                onClose={onClose}
                collapsed={isCollapsed}
              />
            ))}
          </div>
        ))}
      </nav>

      {/* Bottom Pinned Controls */}
      <div className={`flex flex-col gap-1.5 pt-3 border-t border-border/40 flex-shrink-0 ${isCollapsed ? 'items-center' : ''}`}>
        {!isCollapsed ? (
          <button
            onClick={() => {
              if (isGuest) {
                setSignupPromptOpen(true);
              } else {
                router.push('/archetype');
              }
              onClose?.();
            }}
            className="cta-bloom w-full rounded-2xl px-3.5 py-2.5 mb-1 flex items-center gap-3 text-left transition-transform hover:scale-[1.02] active:scale-95"
          >
            <Flower
              petal="#ffffff"
              center="var(--sun)"
              outline="#ffffff"
              petals={6}
              rotate={10}
              className="absolute -right-4 -bottom-5 size-16 opacity-25"
            />
            <span className="relative size-8 rounded-full bg-white/25 flex items-center justify-center shrink-0">
              <Icon name="sparkle" size={18} weight="fill" />
            </span>
            <span className="relative flex-1 min-w-0">
              <span className="block text-sm font-bold leading-tight">{t.personalizeExperience}</span>
            </span>
          </button>
        ) : (
          <button
            onClick={() => {
              if (isGuest) {
                setSignupPromptOpen(true);
              } else {
                router.push('/archetype');
              }
              onClose?.();
            }}
            title={t.personalizeExperience}
            aria-label={t.personalizeExperience}
            className="cta-bloom size-11 mx-auto rounded-full flex items-center justify-center mb-1 text-white shadow-sm transition-transform hover:scale-105 active:scale-95"
          >
            <Icon name="sparkle" size={20} weight="fill" />
          </button>
        )}

        <NavItem
          href="/settings"
          label={t.settings}
          icon="settings"
          locked={isGuest}
          onClose={onClose}
          collapsed={isCollapsed}
        />

        {!isCollapsed ? (
          <button
            onClick={() => (isGuest ? router.push('/login') : void signOutAndClearDevice(language === 'es'))}
            className={`flex items-center gap-3 px-4 min-h-10 py-2 rounded-full transition-all cursor-pointer group w-full text-muted-foreground ${
              isGuest ? 'hover:bg-card hover:text-foreground' : 'hover:bg-destructive/10 hover:text-destructive'
            }`}
          >
            <Icon
              name={isGuest ? 'login' : 'logout'}
              size={20}
              className={isGuest ? 'group-hover:text-foreground' : 'group-hover:text-destructive'}
            />
            <p className="text-sm font-medium">{isGuest ? t.guestSignIn : t.logout}</p>
          </button>
        ) : (
          <button
            onClick={() => (isGuest ? router.push('/login') : void signOutAndClearDevice(language === 'es'))}
            title={isGuest ? t.guestSignIn : t.logout}
            aria-label={isGuest ? t.guestSignIn : t.logout}
            className={`size-11 mx-auto flex items-center justify-center rounded-full transition-all cursor-pointer group text-muted-foreground ${
              isGuest ? 'hover:bg-card hover:text-foreground' : 'hover:bg-destructive/10 hover:text-destructive'
            }`}
          >
            <Icon
              name={isGuest ? 'login' : 'logout'}
              size={20}
              className={isGuest ? 'group-hover:text-foreground' : 'group-hover:text-destructive'}
            />
          </button>
        )}
      </div>
    </aside>
  );
};

export default Sidebar;
