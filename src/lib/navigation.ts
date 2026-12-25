import type { AppModuleId } from '@/features/setup/onboarding';
import { isGuestRoute } from '@/lib/guestAccess';

export type NavGroupId = 'home' | 'cycle' | 'log' | 'health' | 'care';

export interface NavSection {
  href: string;
  label: string;
  icon: string;
  /** False when the user left this module out of their personalization: it moves to "Más herramientas". */
  prioritized: boolean;
}

export interface NavGroup {
  id: NavGroupId;
  label: string;
  icon: string;
  /** Where the group opens: its own screen, or its first prioritized section. */
  href: string;
  sections: NavSection[];
}

interface NavOptions {
  es: boolean;
  showPmos: boolean;
  isVisible: (id: AppModuleId) => boolean;
}

/** Screens without their own menu entry, and the group or section they belong to. */
const ALIASES: Record<string, string> = {
  '/garden': '/dashboard',
  '/medications': '/log',
  '/export': '/visit',
};

const HEALTH_ROUTES = ['/pmos', '/trends', '/tracking', '/progress', '/visit'];

const under = (pathname: string, href: string) => pathname === href || pathname.startsWith(href + '/');

/** The app's single menu: the sidebar, the mobile bar and the mobile section tabs read it. */
export function buildNavGroups({ es, showPmos, isVisible }: NavOptions): NavGroup[] {
  const section = (id: AppModuleId, href: string, icon: string, esLabel: string, enLabel: string): NavSection => ({
    href, icon, label: es ? esLabel : enLabel, prioritized: isVisible(id),
  });
  const single = (id: NavGroupId, href: string, icon: string, esLabel: string, enLabel: string): NavGroup => ({
    id, href, icon, label: es ? esLabel : enLabel, sections: [],
  });
  const withSections = (id: NavGroupId, icon: string, esLabel: string, enLabel: string, sections: NavSection[]): NavGroup => ({
    id, icon, label: es ? esLabel : enLabel, sections,
    href: (sections.find((s) => s.prioritized) ?? sections[0]).href,
  });

  return [
    single('home', '/dashboard', 'dashboard', 'Inicio', 'Home'),
    single('cycle', '/period-history', 'calendar_month', 'Ciclo', 'Cycle'),
    single('log', '/log', 'edit_calendar', 'Registrar', 'Log'),
    withSections('health', 'monitor_heart', 'Mi salud', 'My health', [
      ...(showPmos ? [section('pmos', '/pmos', 'spa', 'SOMP', 'PMOS')] : []),
      section('trends', '/trends', 'trending_up', 'Patrones', 'Patterns'),
      section('tracking', '/tracking', 'flag', 'Seguimientos', 'Tracking'),
      section('progress', '/progress', 'show_chart', 'Mi progreso', 'My progress'),
      section('visit', '/visit', 'event', 'Consulta', 'Visit'),
    ]),
    withSections('care', 'favorite', 'Cuidarme', 'Self-care', [
      section('nutrition', '/nutrition', 'restaurant', 'Alimentación', 'Nutrition'),
      section('routines', '/routines', 'fitness_center', 'Movimiento', 'Movement'),
      section('skincare', '/skincare', 'skincare', 'Hábitos y piel', 'Habits & skin'),
      section('planner', '/planner', 'calendar_month', 'Plan semanal', 'Weekly plan'),
      section('articles', '/articles', 'menu_book', 'Artículos', 'Articles'),
    ]),
  ];
}

/** The group, and the section if it has them, that a path belongs to. */
export function activeNav(groups: NavGroup[], pathname: string): { group?: NavGroup; section?: NavSection } {
  const alias = Object.keys(ALIASES).find((route) => under(pathname, route));
  const path = alias ? ALIASES[alias] : pathname;
  for (const group of groups) {
    const section = group.sections.find((s) => under(path, s.href));
    if (section) return { group, section };
    if (group.sections.length === 0 && under(path, group.href)) return { group };
  }
  // The PMOS page can be opened by link even when its section is hidden.
  if (HEALTH_ROUTES.some((route) => under(path, route))) return { group: groups.find((g) => g.id === 'health') };
  return {};
}

/** Section tabs for phones: the prioritized ones, plus the open one if it is not among them. */
export function mobileSections(group: NavGroup, pathname: string): NavSection[] {
  const open = activeNav([group], pathname).section;
  return group.sections.filter((s) => s.prioritized || s.href === open?.href);
}

export type NavLink = Pick<NavSection, 'href' | 'label' | 'icon'>;

/** Every screen of the menu as a flat list, split by whether a guest can open it. */
export function guestLinks(groups: NavGroup[]): { open: NavLink[]; locked: NavLink[] } {
  const links: NavLink[] = groups.flatMap((g): NavLink[] => (g.sections.length > 0 ? g.sections : [g]));
  return {
    open: links.filter((l) => isGuestRoute(l.href)),
    locked: links.filter((l) => !isGuestRoute(l.href)),
  };
}

/** Bottom bar for guests: only screens they can open. PMOS stays in the menu so the bar never passes four. */
export function guestBarLinks(groups: NavGroup[]): NavLink[] {
  return guestLinks(groups).open.filter((l) => l.href !== '/pmos');
}
