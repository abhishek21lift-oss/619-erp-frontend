'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { CalendarClock, Users, ScanFace, Bot, Home, Menu } from 'lucide-react';
import { m } from 'framer-motion';
import { findItemByPath, isVisibleForFeature } from '@/lib/nav-config';
import { useFeatures } from '@/lib/features-context';
import { useNavScroll } from '@/contexts/nav-scroll-context';

// AI Coach replaced the Finance tab here. Finance was also the one tab gated
// to admin/manager, which meant trainers and reception saw a 4-tab bar and
// everyone else a 5-tab one; AI Coach is open to every studio role (see the
// ai-coach group in nav-config.ts), so the bar is now the same five tabs for
// everyone. Finance is still reachable from the sidebar's Finance group.
//
// More is the sixth tab, and it is a button rather than a link: it opens the
// same drawer as the topbar's menu control. Before it, everything outside the
// five destinations (Programs, Finance, Insights, Communication, Settings) had
// no tab — and on those pages no tab was lit at all.
//
// Two of these five are feature-gated capabilities, so they carry the same
// keys the sidebar uses. A studio with AI Suite or Attendance switched off
// gets a shorter bar rather than a tab that 403s — which is worse here than
// in the sidebar, since this is the only navigation on a phone. Home, Clients
// and Schedule are core and can never be switched off.
// Schedule opens My Schedule — what is booked, today first — rather than
// Session History, which is where the tab used to land. It stays lit on the
// other session screens (history, booking) so the bar still says where you are.
// Home opens the studio dashboard at `/` — the first screen after sign-in —
// and uses the same Home icon as the member portal's first tab. It stays lit
// on the Today queue, which the dashboard links to and which belongs to the
// same Home section. Schedule uses a calendar rather than a dumbbell — it
// opens a schedule, not a workout. Called "Schedule" rather than "Sessions"
// because the drawer's Sessions group is the booking/history category; one
// label, one meaning.
const BASE_ITEMS: { href: string; icon: typeof Home; label: string; feature?: string }[] = [
  { href: '/',                   icon: Home,          label: 'Home'     },
  { href: '/pt-os/clients',      icon: Users,         label: 'Clients'  },
  // The AI Suite spans two route prefixes: `/ai-coach` and the `/ai` analysis
  // tools. The group id covers both without a second list here.
  { href: '/ai-coach',           icon: Bot,           label: 'AI Coach', feature: 'ai_suite' },
  { href: '/pt-os/my-schedule',  icon: CalendarClock, label: 'Schedule' },
  { href: '/checkin/qr-scanner', icon: ScanFace,      label: 'Check-in', feature: 'attendance' },
];

// Each tab follows the sidebar group it belongs to, so a page added to that
// group lights the right tab without editing a hand-kept alsoActive list.
const TAB_GROUP: Record<string, string> = {
  '/pt-os/clients': 'clients',
  '/ai-coach': 'ai-coach',
  '/pt-os/my-schedule': 'sessions',
};

// This bar used to swap in four control-plane tabs — Overview, Studios,
// Finance, Activity, all pointing at /platform — whenever the signed-in
// account was a super_admin. That is gone, along with the rest of the mixing:
// the Command Center is its own portal now, with its own shell and its own
// navigation, served on its own host. This component belongs to the studio
// app's chrome, so it shows the studio's tabs and only those.
//
// An operator who is in the studio app — supporting a customer through
// impersonation, or with the org-switcher pinned to one tenant — is looking at
// a studio, and the studio's navigation is the correct navigation to give
// them. The console is a hostname away, not a tab away.

interface MobileBottomNavProps {
  sidebarOpen?: boolean;
  /** Opens the navigation drawer; the More tab's only job. */
  onMenuOpen?: () => void;
}

const EASE   = [0.22, 1, 0.36, 1] as const;
const SPRING = { type: 'spring', stiffness: 520, damping: 38, mass: 0.7 } as const;

// Exported for the contrast test. The inactive label was 0.36 white — 3.33:1
// on this bar, under AA. 0.62 is ~6.7:1 over the bar flattened on white.
export const BOTTOM_NAV_COLORS = {
  background:    'rgba(15,23,42,0.94)',
  activeLabel:   '#FFD0C6',
  activeIcon:    '#FFBB94',
  inactiveLabel: 'rgba(255,255,255,0.62)',
  inactiveIcon:  'rgba(255,255,255,0.40)',
} as const;

// The dashboard's pastel shell: solid ink bar, white active pill, legible
// white inactive labels. Scoped to `/` so the rest of the app keeps its bar.
const PASTEL_NAV_COLORS = {
  background:    'rgba(32,32,32,1)',
  activeLabel:   'rgba(32,32,32,1)',
  activeIcon:    'rgba(32,32,32,1)',
  inactiveLabel: 'rgba(255,255,255,0.72)',
  inactiveIcon:  'rgba(255,255,255,0.55)',
} as const;

export default function MobileBottomNav({ sidebarOpen = false, onMenuOpen }: MobileBottomNavProps) {
  const pathname = usePathname();
  const { features }     = useFeatures();
  const items            = BASE_ITEMS.filter(i => isVisibleForFeature(i, features));

  const { reducedMotion } = useNavScroll();
  const dur = reducedMotion ? 0 : 0.28;
  const pastelHome = pathname === '/';
  const colors = pastelHome ? PASTEL_NAV_COLORS : BOTTOM_NAV_COLORS;
  const current = findItemByPath(pathname ?? '');
  // Check-in owns every /checkin route and the attendance log it opens, so
  // Attendance Records lights this tab, not the Sessions tab it lives under.
  const isActive = (href: string) => {
    if (!current) return false;
    if (current.href.startsWith('/checkin/') || current.href === '/attendance') {
      return href === '/checkin/qr-scanner';
    }
    if (current.href === href) return true;
    if (href === '/') return current.href === '/pt-os/today';
    return current.groupId === TAB_GROUP[href];
  };

  // More lights when no primary tab owns the page, so Finance, Programs,
  // Insights and Settings are not left with an unlit bar.
  const moreActive = !items.some((i) => isActive(i.href));
  const tabs: Array<{ href: string; icon: typeof Home; label: string; isMore?: boolean; active: boolean }> = [
    ...items.map((i) => ({ href: i.href, icon: i.icon, label: i.label, active: isActive(i.href) })),
    { href: '', icon: Menu, label: 'More', isMore: true, active: moreActive },
  ];

  return (
    <m.nav
      // `bottom` comes from .mobile-bottom-nav rather than Tailwind's
      // bottom-0, so exactly one rule in the app decides where this bar sits.
      // That rule is `bottom: 0`. See BOTTOM-NAV.md for the two attempts at
      // making it cleverer than that, and why both were wrong.
      className="mobile-bottom-nav fixed left-0 right-0 z-40 lg:hidden"
      data-no-pull-refresh
      inert={sidebarOpen}
      style={{
        background: colors.background,
        backdropFilter: pastelHome ? 'none' : 'blur(24px) saturate(180%)',
        WebkitBackdropFilter: pastelHome ? 'none' : 'blur(24px) saturate(180%)',
        paddingBottom: 'env(safe-area-inset-bottom, 0px)',
        willChange: 'transform',
        boxShadow: pastelHome
          ? '0 -8px 24px -14px rgb(var(--rgb-pastel-ink) / 0.35)'
          : '0 -1px 16px rgb(var(--rgb-black) / 0.16)',
      }}
      animate={{ y: sidebarOpen ? '100%' : 0 }}
      transition={{ duration: dur, ease: EASE }}
      aria-label="Primary navigation"
      initial={false}
    >
      {/* Top border with purple gradient glow */}
      <div
        className="absolute top-0 left-0 right-0 h-px"
        style={{
          background: pastelHome
            ? 'linear-gradient(90deg, transparent 0%, rgb(var(--rgb-white) / 0.18) 50%, transparent 100%)'
            : 'linear-gradient(90deg, transparent 0%, rgb(var(--rgb-indigo-300) / 0.18) 30%, rgb(var(--rgb-indigo-300) / 0.30) 50%, rgb(var(--rgb-indigo-300) / 0.18) 70%, transparent 100%)',
        }}
      />

      {/* Height comes from --bottom-nav-h (globals.css), the same token every
          "clear the bottom nav" offset is derived from — so changing the nav's
          height can never leave pages overlapping it. */}
      <div className="flex items-stretch" style={{ height: 'var(--bottom-nav-h, 52px)' }}>
        {tabs.map(({ href, icon: Icon, label, isMore, active }) => {
          const content = (
            <>
              {/* Focus ring for keyboard nav */}
              <span
                className={`absolute inset-1 rounded-xl opacity-0 transition-opacity group-focus-visible:opacity-100 ring-2 ring-offset-0 ${pastelHome ? 'ring-white' : 'ring-purple-400'}`}
                aria-hidden="true"
              />

              {/* Active pill background */}
              {active && (
                <m.span
                  layoutId="bottom-nav-active"
                  className="absolute inset-x-1.5 rounded-xl pointer-events-none"
                  style={{
                    top:    3,
                    bottom: 3,
                    background: pastelHome ? 'rgb(var(--rgb-white) / 1)' : 'rgb(var(--rgb-indigo-300) / 0.13)',
                  }}
                  transition={reducedMotion ? { duration: 0 } : SPRING}
                />
              )}

              {/* Icon */}
              <m.span
                className="relative z-10 flex h-[20px] w-[20px] items-center justify-center"
                whileTap={reducedMotion ? {} : { scale: 0.76 }}
                transition={{ type: 'spring', stiffness: 700, damping: 22 }}
              >
                <Icon
                  size={17}
                  strokeWidth={active ? 2.3 : 1.7}
                  style={{
                    color: active ? colors.activeIcon : colors.inactiveIcon,
                    transition: 'color 200ms ease',
                  }}
                  aria-hidden="true"
                />
              </m.span>

              {/* Label */}
              {/* nowrap: "AI Coach" is the only label containing a space, and
                  the bar's height is fixed — letting it stack onto two lines
                  would push it out of the row. */}
              <span
                className="relative z-10 select-none whitespace-nowrap text-[12px] font-bold uppercase leading-none"
                style={{
                  letterSpacing: '0.065em',
                  color: active ? colors.activeLabel : colors.inactiveLabel,
                  transition: 'color 200ms ease',
                }}
              >
                {label}
              </span>
            </>
          );

          return isMore ? (
            <button
              key="more"
              type="button"
              onClick={onMenuOpen}
              className="group relative flex flex-1 flex-col items-center justify-center overflow-hidden focus-visible:outline-none"
              aria-current={active ? 'true' : undefined}
              style={{ gap: 1, minHeight: 44 }}
            >
              {content}
            </button>
          ) : (
            <Link
              key={href}
              href={href}
              className="group relative flex flex-1 flex-col items-center justify-center overflow-hidden focus-visible:outline-none"
              aria-current={active ? 'page' : undefined}
              style={{ gap: 1, minHeight: 44 }}
            >
              {content}
            </Link>
          );
        })}
      </div>
    </m.nav>
  );
}
