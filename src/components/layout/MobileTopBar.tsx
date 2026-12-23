'use client';

import { useEffect, useRef } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Icon } from '@/components/ui/Icon';
import { Logo } from '@/components/ui/Logo';
import { useNavGroups } from '@/hooks/useNavGroups';
import { useLanguage } from '@/i18n/LanguageContext';
import { isGuestRoute } from '@/lib/guestAccess';
import { activeNav, mobileSections } from '@/lib/navigation';
import { useAppStore } from '@/stores/appStore';

/** Phones only: the sections of the current group, and the button that opens the full menu and account. */
export default function MobileTopBar() {
  const pathname = usePathname();
  const { language } = useLanguage();
  const es = language === 'es';
  const { user, authReady, mobileMenuOpen, setMobileMenuOpen, setSignupPromptOpen } = useAppStore();
  const isGuest = authReady && !user;
  const groups = useNavGroups();
  const { group, section } = activeNav(groups, pathname);
  const sections = group ? mobileSections(group, pathname) : [];
  const activeRef = useRef<HTMLAnchorElement>(null);

  // Keep the open section in view when the row is wider than the screen.
  useEffect(() => {
    activeRef.current?.scrollIntoView({ block: 'nearest', inline: 'center' });
  }, [section?.href]);

  const pill = 'shrink-0 inline-flex items-center gap-1.5 min-h-10 px-3.5 rounded-full text-sm whitespace-nowrap transition-colors';

  return (
    <div className="md:hidden shrink-0 flex items-center gap-2 pl-3 pr-2 pt-[max(0.25rem,env(safe-area-inset-top))] pb-1 bg-card border-b border-border">
      {group && sections.length > 0 ? (
        <nav aria-label={es ? `Secciones de ${group.label}` : `${group.label} sections`} className="flex-1 min-w-0 flex gap-1 overflow-x-auto scrollbar-hide">
          {sections.map((s) => {
            const active = s.href === section?.href;
            return isGuest && !isGuestRoute(s.href) ? (
              <button key={s.href} type="button" aria-haspopup="dialog" onClick={() => setSignupPromptOpen(true)}
                className={`${pill} text-muted-foreground cursor-pointer`}>
                {s.label}<Icon name="lock" size={12} />
              </button>
            ) : (
              <Link key={s.href} ref={active ? activeRef : undefined} href={s.href} aria-current={active ? 'page' : undefined}
                className={`${pill} ${active ? 'bg-foreground text-background font-semibold' : 'text-muted-foreground hover:text-foreground'}`}>
                {s.label}
              </Link>
            );
          })}
        </nav>
      ) : (
        <div className="flex-1 min-w-0 flex items-center gap-2">
          <Logo size={28} />
          <span className="text-base font-bold tracking-tight text-foreground">Azela</span>
        </div>
      )}
      <button type="button" onClick={() => setMobileMenuOpen(true)} aria-expanded={mobileMenuOpen}
        aria-label={es ? 'Menú y cuenta' : 'Menu and account'}
        className="shrink-0 size-10 grid place-items-center rounded-full bg-muted text-foreground cursor-pointer">
        <Icon name="person" size={20} />
      </button>
    </div>
  );
}
