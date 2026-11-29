'use client';

import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import {
  ChevronDown, X, LogOut, User, Settings,
  PanelLeft, PanelLeftClose,
} from 'lucide-react';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth-context';
import FounderBadge from '@/components/FounderBadge';
import { useFounder } from '@/lib/use-founder';
import { usePathname } from 'next/navigation';
import Link from 'next/link';
import { m, AnimatePresence } from 'framer-motion';
import { cn } from '@/components/ui/cn';
import StudioMark from '@/components/StudioMark';
import UserPhoto from '@/components/UserPhoto';
import { NAV_GROUPS, SETTINGS_GROUP, PINNED_ITEMS, findItemByPath, isVisibleForRole, isGroupVisibleForRole, isVisibleForFeature, isGroupVisibleForFeature } from '@/lib/nav-config';
import type { NavItem } from '@/lib/nav-config';
import { useFeatures } from '@/lib/features-context';
import { useDialogA11y } from '@/hooks/useDialogA11y';
import { roleLabel } from '@/lib/roles';
import {
  LayoutDashboard, Target, Users, UserPlus, UserCheck, RefreshCw, CalendarClock, UserX, Cake,
  ClipboardList, ScanFace, User as UserIcon, Dumbbell, UserCog, Sparkles, CalendarOff, Calendar, Apple,
  LayoutGrid, Layers, PlusCircle, Ticket, Gift, CreditCard, TrendingUp, Inbox,
  List, Filter, PieChart, IndianRupee, Wallet, FileText, AlertCircle, ArrowUpRight, BarChart3, Award, Trophy,
  LineChart, FileBarChart, Activity, RefreshCcw, Clock, Megaphone, Bell, MessageCircle, Send, Tag, Star,
  UsersRound, Gauge, History, CalendarPlus, ClipboardCheck, Ruler, Camera, Percent, Bot,
  CalendarCheck, Package, Banknote, QrCode, Monitor, Shield, Zap, BookOpen, HeartPulse, Salad,
  Flag, Move, Accessibility, ShieldCheck, FileSignature,
  Receipt, Smartphone, UserRound, UserSearch, ScrollText, ToggleRight, ShieldAlert, LifeBuoy, HardDrive,
  CalendarDays, MessagesSquare, BadgeCheck, AlertTriangle, Video,
} from 'lucide-react';

const ICON_MAP: Record<string, React.ElementType> = {
  LayoutDashboard, Target, Users, UserPlus, UserCheck, RefreshCw, CalendarClock, UserX, Cake,
  ClipboardList, ScanFace, User: UserIcon, Dumbbell, UserCog, Sparkles, CalendarOff, Calendar, Apple,
  LayoutGrid, Layers, PlusCircle, Ticket, Gift, CreditCard, TrendingUp, Inbox,
  List, Filter, PieChart, IndianRupee, Wallet, FileText, AlertCircle, ArrowUpRight, BarChart3, Award, Trophy,
  LineChart, FileBarChart, Activity, RefreshCcw, Clock, Megaphone, Bell, MessageCircle, Send, Tag, Star,
  UsersRound, Gauge, History, CalendarPlus, ClipboardCheck, Ruler, Camera, Percent, Bot,
  CalendarCheck, Package, Banknote, QrCode, Monitor, Shield, Zap, BookOpen, HeartPulse, Salad,
  Flag, Move, Accessibility, ShieldCheck, FileSignature, CalendarDays, MessagesSquare, BadgeCheck,
  // An icon name that is not registered here renders with NO icon at all —
  // the map is an allowlist, not a lookup with a fallback. Anything added to
  // nav-config.ts must be added here too.
  Receipt, Smartphone, UserRound, UserSearch, ScrollText, ToggleRight, ShieldAlert, LifeBuoy, HardDrive,
  AlertTriangle, Video, Settings,
};

// ── Design constants ──────────────────────────────────────────────────────────
const BRAND = '#FFBB94';

export const SIDEBAR_GROUNDS = {
  /** Top of the gradient. */
  dark: '#0F172A',
  /** Bottom — the worst case for a light foreground, and where sub-items sit. */
  plum: '#2B1220',
} as const;

/**
 * The drawer footer's foregrounds, and the ground they sit on.
 *
 * Exported so the contrast can be asserted rather than eyeballed: these three
 * controls were at 2.59:1, 2.59:1 and 1.09:1 against DRAWER_DARKEST, which is
 * why they were reported as invisible. sidebar-footer-contrast.test.ts
 * recomputes every pairing and fails below 4.5:1, so changing one of these to
 * something prettier cannot quietly put them back.
 */
export const FOOTER_COLORS = {
  /**
   * The bottom of the drawer's gradient — the worst case for a light fore.
   * Reads SIDEBAR_GROUNDS rather than repeating the value: when the gradient
   * was darkened to fix the navigation above, a second literal here would have
   * left the footer's tests measuring against a background that no longer
   * exists, and passing for the wrong reason.
   */
  drawerGround: SIDEBAR_GROUNDS.plum,
  /** Translucent white fills the Profile and Settings buttons sit on. */
  neutralFill: 'rgba(255,255,255,0.10)',
  neutralFore: 'rgba(255,255,255,0.92)',
  /** Red fails on the dark plum ground: #EF4444 is 2.03:1 here. */
  dangerFill: 'rgba(239,68,68,0.22)',
  dangerFore: '#FECACA',
  /** Sits directly on the drawer, not on a fill. */
  emailFore: 'rgba(255,255,255,0.72)',
} as const;
/**
 * The drawer's foregrounds, and the two grounds they sit on.
 *
 * ── Why these numbers are what they are ────────────────────────────────────
 *
 * The background is a gradient: near-black at the top, deep plum from 65%
 * down. Every value here was originally chosen against the dark end, and the
 * lower half of the drawer — where the expanded sub-items and the chevrons
 * live — is the light end. Measured against it, the whole navigation failed:
 *
 *   section label   1.65:1      nav icon    2.37:1
 *   chevron         1.89:1      nav label   3.20:1
 *
 * AA wants 4.5:1. Four of those failed against the DARK end too, so they were
 * never adequate; the old blue only made it obvious.
 *
 * The fix is in two parts, and the first matters more. The deep end was
 * darkened one full step, from the 700 tone to the 900 tone. Those now resolve
 * through the Rosé ramp, so the ground is a near-black plum; the step is what
 * matters, not the hue.
 *
 * The old 700 was bright enough that white at 52% — an unremarkable value on
 * a dark navigation — measured 3.20:1 on it. The 900 tone takes that to
 * 4.70:1, so an ordinary value works without being derived. That is the
 * difference between fixing today's numbers and fixing the surface: whatever
 * is added to this file next inherits a ground that already behaves.
 *
 * It is a palette value, not a hand-mixed one. The first pass solved for the
 * darkness numerically and produced a tone that was not in the families; the
 * palette guard rejected it, correctly, because a sixth near-black is exactly
 * what that rule exists to prevent. The 900 tone sits within a couple of
 * points of the computed answer and was already in the system.
 *
 * sidebar-contrast.test.ts recomputes all of it against BOTH ends.
 */
const THEME = {
  brand:        BRAND,
  iconBg:       'linear-gradient(135deg, #A33757 0%, #852E4E 100%)',
  activeBg:     'rgba(255,187,148,0.15)',
  subBorder:    'rgba(255,187,148,0.12)',
  subActiveBg:  'rgba(255,187,148,0.08)',
  inactiveText: 'rgba(255,255,255,0.82)',
  inactiveIcon: 'rgba(255,255,255,0.70)',
  hoverBg:      'rgba(255,187,148,0.08)',
  iconBgIdle:   'rgba(255,255,255,0.06)',
  /** Group headings. Were 0.22 — 1.65:1 on the old light end, effectively absent. */
  sectionLabel: 'rgba(255,255,255,0.62)',
  /** The expand/collapse arrows. Were 0.28 — 1.89:1. */
  chevron:      'rgba(255,255,255,0.65)',
};

/**
 * Every foreground the navigation draws, for the contrast test to walk.
 *
 * Listed explicitly rather than derived from THEME: THEME also holds fills,
 * borders and a gradient, and asserting 4.5:1 on a hover background would be
 * meaningless. These are the values a person has to actually read.
 */
export const SIDEBAR_FOREGROUNDS = {
  sectionLabel: THEME.sectionLabel,
  navLabel:     THEME.inactiveText,
  navIcon:      THEME.inactiveIcon,
  chevron:      THEME.chevron,
  activeLabel:  BRAND,
} as const;

// Section headings — appear above these group IDs. "Workspace" is rendered
// above the pinned direct links rather than a group, since today / schedule /
// check-in are the first screenful and the Clients and Sessions groups follow.
const SECTION_LABELS: Record<string, string> = {
  'programs':  'Personal Training',
  'finance':   'Business',
  'ai-coach':  'Intelligence',
};

// Snappy spring-like easing
const EASE = [0.16, 1, 0.3, 1] as const;

/**
 * Scroll the drawer's own container until `el` is fully visible, leaving a
 * little air. Manual rect maths rather than `scrollIntoView`, which would also
 * scroll every scrollable ancestor — on desktop that is the page behind the
 * rail, not something a nav interaction should move.
 */
function scrollDrawerTo(el: Element | null) {
  const box = el?.closest('[data-drawer-scroll]');
  if (!el || !box) return;
  const pad = 8;
  const boxRect = box.getBoundingClientRect();
  const rect = el.getBoundingClientRect();
  if (rect.top < boxRect.top + pad) box.scrollTop -= boxRect.top + pad - rect.top;
  else if (rect.bottom > boxRect.bottom - pad) box.scrollTop += rect.bottom - boxRect.bottom + pad;
}

// One leaf of the navigation. Shared by the pinned direct links and the items
// inside an expanded group so the two cannot drift apart visually.
function NavLeaf({ item, active, badgeCount, onLinkClick, layoutId, mobile = false }: {
  item: NavItem;
  active: boolean;
  badgeCount: number;
  onLinkClick?: () => void;
  layoutId: string;
  mobile?: boolean;
}) {
  const ItemIcon = ICON_MAP[item.icon];
  const isDisabled = !!item.comingSoon;

  const inner = (
    <>
      {active && !isDisabled && (
        <m.div
          layoutId={layoutId}
          className="absolute left-0 top-1/2 -translate-y-1/2 w-[2px] h-4 rounded-r-full"
          style={{
            background: `linear-gradient(180deg, ${BRAND}, ${BRAND}55)`,
            boxShadow: `0 0 8px ${BRAND}45`,
          }}
        />
      )}
      <div
        className="absolute inset-0 opacity-0 hover:opacity-100 transition-opacity duration-150 rounded-lg pointer-events-none"
        style={{ background: !active && !isDisabled ? THEME.hoverBg : undefined }}
      />
      <div
        className={cn(
          'flex items-center justify-center shrink-0 transition-all duration-200 relative z-10',
          mobile ? 'h-[24px] w-[24px] rounded-lg' : 'h-5 w-5 rounded-md',
        )}
        style={{ background: active && !isDisabled ? THEME.iconBg : 'transparent' }}
      >
        {ItemIcon && (
          <ItemIcon
            size={mobile ? 16 : 11}
            strokeWidth={active && !isDisabled ? 2.5 : 1.5}
            style={{ color: active && !isDisabled ? '#fff' : THEME.inactiveIcon }}
          />
        )}
      </div>
      <span
        className={cn('truncate relative z-10 flex-1', mobile ? 'text-[14px]' : 'text-[11.5px]')}
        style={{ color: active && !isDisabled ? BRAND : THEME.inactiveText }}
      >
        {item.label}
      </span>
      {isDisabled && (
        <span
          className="relative z-10 ml-1 shrink-0 rounded-full px-1.5 py-px text-[8px] font-bold uppercase tracking-wider"
          style={{ background: 'rgba(148,163,184,0.12)', color: '#94A3B8', border: '1px solid rgba(148,163,184,0.2)' }}
        >
          SOON
        </span>
      )}
      {!isDisabled && item.isNew && badgeCount === 0 && (
        <span
          className="relative z-10 ml-1 shrink-0 block h-1.5 w-1.5 rounded-full"
          style={{ background: '#10B981', boxShadow: '0 0 5px rgba(16,185,129,0.5)' }}
        />
      )}
      {!isDisabled && badgeCount > 0 && (
        <span
          className={cn(
            'relative z-10 ml-1 shrink-0 flex h-4 min-w-[1rem] items-center justify-center rounded-full px-1 font-bold text-white',
            mobile ? 'text-[10px]' : 'text-[9px]',
          )}
          style={{ background: BRAND }}
        >
          {badgeCount > 99 ? '99+' : badgeCount}
        </span>
      )}
    </>
  );

  if (isDisabled) {
    return (
      <div
        key={item.href}
        className="relative flex items-center gap-2 rounded-lg px-3 py-[7px] overflow-hidden cursor-default select-none"
        style={{ opacity: 0.4 }}
      >
        {inner}
      </div>
    );
  }

  return (
    <Link
      key={item.href}
      href={item.href}
      onClick={onLinkClick}
      aria-current={active && !isDisabled ? 'page' : undefined}
      className={cn(
        'relative flex items-center rounded-lg px-3 py-3 transition-colors duration-150 overflow-hidden',
        mobile ? 'gap-2.5 min-h-[44px]' : 'gap-2',
        'focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[rgba(255,187,148,0.55)]',
        active && 'font-semibold',
      )}
      style={{ background: active ? THEME.subActiveBg : 'transparent' }}
    >
      {inner}
    </Link>
  );
}

// ── Nav ───────────────────────────────────────────────────────────────────────
function SidebarNav({ collapsed, onLinkClick, onExpand, mobile, drawerOpen, poll = true }: {
  collapsed?: boolean;
  onLinkClick?: () => void;
  onExpand?: () => void;
  mobile?: boolean;
  drawerOpen?: boolean;
  poll?: boolean;
}) {
  const { user } = useAuth();
  const { features } = useFeatures();
  const pathname = usePathname();
  const [openGroupId, setOpenGroupId] = useState<string | null>(null);
  const navRef = useRef<HTMLElement>(null);
  // The studio app is the trainer's; the badge counts are studio business.
  const isTrainer = user?.role === 'trainer';
  const [badgeCounts, setBadgeCounts] = useState<Record<string, number>>({});
  // Both sidebar variants are mounted at once; only the visible one polls.

  // Nav badge counts, via the api client rather than hand-written fetch so they
  // inherit the 401 refresh every other call gets.
  //
  // The dues URL used to be wrong: /api/finance/dues does not exist — the
  // route is /api/reports/dues — and the failure never surfaced, because
  // allSettled never rejects and the shape-sniffing fell through to `?? 0`.
  // Rejections are logged now for exactly that reason: a counter that quietly
  // reports "nothing pending" is worse than no counter at all. (The pending
  // staff-leave badge went with the staff roles.)
  useEffect(() => {
    if (!isTrainer || !poll) return;
    let cancelled = false;

    api.insights.dues({ limit: 100 }).then(
      (dues) => { if (!cancelled) setBadgeCounts((b) => ({ ...b, duesCount: dues.length })); },
      (err) => {
        console.warn('[sidebar] dues count failed', err);
        if (!cancelled) setBadgeCounts((b) => ({ ...b, duesCount: 0 }));
      },
    );

    return () => { cancelled = true; };
  }, [isTrainer, poll]);

  // Unread member messages. Re-read on navigation, so opening a thread clears
  // it by the next page, and every minute while the studio app is open.
  useEffect(() => {
    if (!isTrainer || !poll) return;
    let cancelled = false;
    const load = () => api.clientMessages.unreadCount().then(
      (r) => { if (!cancelled) setBadgeCounts((b) => ({ ...b, messagesUnread: r.data.unread })); },
      (err) => console.warn('[sidebar] message count failed', err),
    );
    void load();
    const t = setInterval(() => { if (document.visibilityState === 'visible') void load(); }, 60_000);
    return () => { cancelled = true; clearInterval(t); };
  }, [isTrainer, pathname, poll]);

  // UPI payments waiting for approval. Re-read on navigation, so approving one
  // clears the count by the next page, and every minute while the app is open:
  // a member who has paid is waiting on this number reaching zero.
  useEffect(() => {
    if (!isTrainer || !poll) return;
    let cancelled = false;
    const load = () => api.upiPayments.pending({ status: 'VERIFICATION_PENDING', limit: 1 }).then(
      (r) => { if (!cancelled) setBadgeCounts((b) => ({ ...b, upiPending: r.stats.pending_count })); },
      (err) => console.warn('[sidebar] UPI pending count failed', err),
    );
    void load();
    const t = setInterval(() => { if (document.visibilityState === 'visible') void load(); }, 60_000);
    return () => { cancelled = true; clearInterval(t); };
  }, [isTrainer, pathname, poll]);

  // The whole nav tree, rebuilt only when something it actually reads changes.
  //
  // This ran on EVERY render, and this component re-renders on every
  // navigation because it reads usePathname() to mark the active item. So a
  // route change walked all of NAV_GROUPS and re-ran the role and feature-flag
  // predicates for every item. Neither can change as a result of the pathname
  // changing.
  //
  // The dependency list is exactly what the computation reads. `features`
  // comes from its own context, so this recomputes when flags finish loading,
  // and not on navigation. (There is no per-role permission matrix any more:
  // the trainer owns the studio and holds every studio capability.)
  const navItems = useMemo(() => {
    const filterItem = (
      i: Parameters<typeof isVisibleForRole>[0],
    ): boolean => {
      if (!isVisibleForRole(i, user?.role)) return false;
      // Feature flags sit alongside the role check, never replacing it: an
      // item has to clear both. Fails open, so a studio never loses nav to a
      // slow or failed /api/features.
      return isVisibleForFeature(i, features);
    };

    return [...NAV_GROUPS, SETTINGS_GROUP]
      .filter(g => isGroupVisibleForRole(g, user?.role))
      .filter(g => isGroupVisibleForFeature(g, features))
      .map(g => ({
        ...g,
        items: g.items.filter(i => filterItem(i)),
      }))
      .filter(g => g.items.length > 0);
  }, [user?.role, features]);

  // One group open at a time: opening a group closes whichever was open, and
  // clicking the open one closes it. This used to be a Record, so every group
  // a trainer had ever clicked stood open together.
  const toggleGroup = (id: string) => setOpenGroupId(p => (p === id ? null : id));

  // Longest-match active state, not per-item prefix matching. Plain prefix
  // matching lit up both "All Clients" and "Client Birthdays" on
  // /pt-os/clients/birthdays; findItemByPath already resolves one winner.
  const activeHref = useMemo(() => findItemByPath(pathname ?? '')?.href ?? null, [pathname]);
  const isActive = (href: string) => href === activeHref;
  const anyChildActive = (items: { href?: string }[]) =>
    items.some(i => isActive(i.href || ''));

  const visiblePinned = useMemo(
    () => PINNED_ITEMS.filter(i => isVisibleForRole(i, user?.role) && isVisibleForFeature(i, features)),
    [user?.role, features],
  );

  // Follow the route: whatever page you land on opens its own group. A single
  // id has no "open by default" fallback the way the Record had, so without
  // this the group containing the current page would start closed.
  useEffect(() => {
    const active = navItems.find(g => anyChildActive(g.items));
    // Null, not "leave it as it was": on a pinned page (Today, Schedule, Check
    // In) no group is current, and a group left open from the last page kept
    // suggesting otherwise.
    setOpenGroupId(active ? active.id : null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pathname, navItems]);

  return (
    <nav ref={navRef} role="navigation" aria-label="Main navigation" className="px-2.5 py-1">
      {/* Pinned daily destinations. Direct links, not an accordion. */}
      {visiblePinned.length > 0 && (
        <div>
          {!collapsed ? (
            <>
              <p
                className={cn('px-3 pt-2 pb-1 font-bold uppercase tracking-[0.14em]', mobile ? 'text-[10.5px]' : 'text-[9.5px]')}
                style={{ color: THEME.sectionLabel }}
              >
                Workspace
              </p>
              <div className={cn('pb-1', mobile ? 'space-y-0.5' : 'space-y-px')}>
                {visiblePinned.map(item => (
                  <NavLeaf
                    key={item.href}
                    item={item}
                    active={isActive(item.href)}
                    badgeCount={item.badge ? (badgeCounts[item.badge] ?? 0) : 0}
                    onLinkClick={onLinkClick}
                    layoutId="sidebar-active-workspace"
                    mobile={mobile}
                  />
                ))}
              </div>
            </>
          ) : (
            <div className="flex flex-col items-center gap-1.5 py-1">
              {visiblePinned.map(item => {
                const Icon = ICON_MAP[item.icon] || LayoutDashboard;
                const active = isActive(item.href);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={onLinkClick}
                    aria-label={item.label}
                    title={item.label}
                    aria-current={active ? 'page' : undefined}
                    className="flex h-9 w-9 items-center justify-center rounded-xl transition-all duration-200"
                    style={{ background: active ? THEME.iconBg : THEME.iconBgIdle }}
                  >
                    <Icon size={17} strokeWidth={active ? 2.5 : 1.5} style={{ color: active ? '#fff' : THEME.inactiveIcon }} />
                  </Link>
                );
              })}
            </div>
          )}
        </div>
      )}

      {navItems.map((group, groupIndex) => {
        const GroupIcon = ICON_MAP[group.icon] || LayoutDashboard;
        const open = openGroupId === group.id;
        const hasActiveChild = anyChildActive(group.items);
        const sectionLabel = SECTION_LABELS[group.id];

        return (
          <div key={group.id}>
            {/* Section heading — expanded mode */}
            {sectionLabel && !collapsed && (
              <div className={groupIndex === 0 ? 'pb-1' : 'pt-5 pb-1'}>
                {groupIndex > 0 && (
                  <div
                    className="mb-3 h-px"
                    style={{ background: 'linear-gradient(90deg, transparent, rgba(255,187,148,0.18), transparent)' }}
                  />
                )}
                <p
                  className={cn('px-3 font-bold uppercase tracking-[0.14em]', mobile ? 'text-[10.5px]' : 'text-[9.5px]')}
                  style={{ color: THEME.sectionLabel }}
                >
                  {sectionLabel}
                </p>
              </div>
            )}

            {/* Section divider — collapsed icon-rail */}
            {sectionLabel && collapsed && groupIndex > 0 && (
              <div className="my-2.5 mx-auto w-5 h-px" style={{ background: 'rgba(255,187,148,0.14)' }} />
            )}

            <div className="relative mb-px">
              {/* Group button */}
              <button
                onClick={() => {
                  if (collapsed) { onExpand?.(); setOpenGroupId(group.id); return; }
                  toggleGroup(group.id);
                }}
                aria-expanded={!collapsed ? open : undefined}
                aria-controls={!collapsed && open ? `sidebar-${mobile ? 'mobile' : 'desktop'}-group-${group.id}` : undefined}
                aria-current={hasActiveChild && !open ? 'true' : undefined}
                aria-label={group.label}
                title={collapsed ? group.label : undefined}
                data-nav-group={group.id}
                className={cn(
                  'relative w-full rounded-xl transition-colors duration-200 overflow-hidden',
                  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[rgba(255,187,148,0.55)] focus-visible:ring-offset-1 focus-visible:ring-offset-transparent',
                  collapsed ? 'flex justify-center px-0 py-2' : '',
                )}
                style={{ background: hasActiveChild ? THEME.activeBg : 'transparent' }}
              >
                {/* Active left accent. On mobile only the group holding the
                    current page gets the bar: an expanded group is a
                    disclosure state, and two selected-looking rows made
                    "where am I" ambiguous. Desktop keeps its existing cue. */}
                {!collapsed && (hasActiveChild || (!mobile && open)) && (
                  <div
                    className="absolute left-0 top-1/2 -translate-y-1/2 w-[3px] rounded-r-full transition-all duration-300"
                    style={{
                      background: `linear-gradient(180deg, ${BRAND}, ${BRAND}88)`,
                      height: hasActiveChild ? '55%' : '38%',
                      opacity: hasActiveChild ? 1 : 0.5,
                      boxShadow: hasActiveChild ? `0 0 10px ${BRAND}55` : 'none',
                    }}
                  />
                )}

                {/* Hover overlay */}
                <div
                  className="absolute inset-0 opacity-0 hover:opacity-100 transition-opacity duration-150 rounded-xl pointer-events-none"
                  style={{ background: THEME.hoverBg }}
                />

                {collapsed ? (
                  <div
                    className="flex h-9 w-9 items-center justify-center rounded-xl transition-all duration-200"
                    style={{
                      background: hasActiveChild ? THEME.iconBg : THEME.iconBgIdle,
                      boxShadow: hasActiveChild ? `0 0 16px ${BRAND}28` : 'none',
                    }}
                  >
                    <GroupIcon
                      size={17}
                      strokeWidth={hasActiveChild ? 2.5 : 1.5}
                      style={{ color: hasActiveChild ? '#fff' : THEME.inactiveIcon }}
                    />
                  </div>
                ) : (
                  <div
                    className={cn(
                      'relative flex items-center px-3',
                      mobile ? 'gap-2.5 min-h-[46px] py-1.5' : 'gap-2.5 py-2.5',
                    )}
                    style={{ color: hasActiveChild ? BRAND : THEME.inactiveText }}
                  >
                    <div
                      className={cn(
                        'flex items-center justify-center shrink-0 transition-all duration-200',
                        mobile ? 'h-8 w-8 rounded-lg' : 'h-7 w-7 rounded-lg',
                      )}
                      style={{
                        background: hasActiveChild || (open && !mobile)
                          ? THEME.iconBg
                          : open ? 'rgba(255,187,148,0.12)' : THEME.iconBgIdle,
                      }}
                    >
                      <GroupIcon
                        size={mobile ? 18 : 14}
                        strokeWidth={hasActiveChild ? 2.2 : 1.5}
                        style={{ color: hasActiveChild || (open && !mobile) ? '#fff' : open ? BRAND : THEME.inactiveIcon }}
                      />
                    </div>
                    <span className={cn('flex-1 text-left font-semibold tracking-tight whitespace-nowrap', mobile ? 'text-[14px]' : 'text-[12.5px]')}>
                      {group.label}
                    </span>
                    <ChevronDown
                      size={mobile ? 14 : 12}
                      strokeWidth={2.5}
                      className="shrink-0 transition-transform duration-300"
                      style={{
                        color: hasActiveChild ? BRAND : THEME.chevron,
                        transform: open ? 'rotate(180deg)' : 'rotate(0deg)',
                      }}
                    />
                  </div>
                )}
              </button>

              {/* Sub-items */}
              {!collapsed && (
                <AnimatePresence initial={false}>
                  {open && (
                    <m.div
                      key={`${group.id}-items`}
                      id={`sidebar-${mobile ? 'mobile' : 'desktop'}-group-${group.id}`}
                      initial={{ height: 0, opacity: 0 }}
                      animate={{ height: 'auto', opacity: 1 }}
                      exit={{ height: 0, opacity: 0 }}
                      transition={{ duration: 0.22, ease: EASE }}
                      className="overflow-hidden"
                      onAnimationComplete={() => {
                        // Expanding a group near the bottom used to push its
                        // children under the footer. Mobile-only: the desktop
                        // rail shares this animation but not this container.
                        if (!open || !mobile || !drawerOpen) return;
                        scrollDrawerTo(
                          navRef.current?.querySelector(`[data-nav-group="${group.id}"]`) ?? null,
                        );
                      }}
                    >
                      <div
                        className={cn(
                          'mt-1 border-l pb-1',
                          mobile ? 'ml-[26px] space-y-0.5 pl-3' : 'ml-[22px] space-y-px pl-2.5',
                        )}
                        style={{ borderColor: THEME.subBorder }}
                      >
                        {group.items.map((item) => (
                          <NavLeaf
                            key={item.href}
                            item={item}
                            active={isActive(item.href)}
                            badgeCount={item.badge ? (badgeCounts[item.badge] ?? 0) : 0}
                            onLinkClick={onLinkClick}
                            layoutId={`sidebar-active-${group.id}`}
                            mobile={mobile}
                          />
                        ))}
                      </div>
                    </m.div>
                  )}
                </AnimatePresence>
              )}
            </div>
          </div>
        );
      })}
    </nav>
  );
}

// ── User profile footer ───────────────────────────────────────────────────────
function SidebarProfile({ collapsed, onClose, mobile }: { collapsed?: boolean; onClose?: () => void; mobile?: boolean }) {
  const { user, logout } = useAuth();

  const initials = user?.name
    ? user.name.split(' ').filter(Boolean).map(w => w[0]).join('').slice(0, 2).toUpperCase()
    : (user?.email?.[0] || '?').toUpperCase();

  const handleLogout = async () => {
    // Confirmed, because Logout sits one thumb-width from Settings and used to
    // end the session on a single tap. window.confirm rather than a nested
    // dialog keeps the drawer's focus trap out of it.
    if (!window.confirm('Log out of the studio? You will need to sign in again.')) return;
    onClose?.();
    try {
      // The provider revokes the session and the device token, retires the
      // native FCM token, then routes to this door's sign-in page. If any of
      // that fails it throws and leaves the session intact on purpose.
      await logout();
    } catch {
      window.alert('Could not sign you out. Check your connection and try again.');
    }
  };

  if (collapsed) {
    return (
      <div className="shrink-0 flex flex-col items-center gap-2 border-t border-[var(--sidebar-border)] py-3">
        <Link
          href="/settings/profile"
          onClick={onClose}
          title={`${user?.name || 'Profile'} · ${roleLabel(user?.role) || 'Trainer'}`}
          className="relative"
        >
          <UserPhoto url={user?.avatar_url} name={user?.name} size={32} radius={8} fallback={
            <div
              className="flex h-8 w-8 items-center justify-center rounded-lg text-[11px] font-bold text-white select-none"
              style={{ background: 'linear-gradient(135deg, #FBBF24 0%, #F59E0B 100%)' }}
            >
              {initials}
            </div>
          } />
          <span
            className="absolute -bottom-[1px] -right-[1px] block h-2 w-2 rounded-full border-[1.5px]"
            style={{ background: '#10B981', borderColor: '#0F172A' }}
          />
        </Link>
        <button
          type="button"
          onClick={handleLogout}
          aria-label="Logout"
          className="flex h-7 w-7 items-center justify-center rounded-lg transition-all duration-150 hover:bg-red-500/15 hover:text-red-400"
          style={{ color: THEME.inactiveIcon }}
        >
          <LogOut size={13} strokeWidth={1.5} />
        </button>
      </div>
    );
  }

  return (
    <div className="shrink-0 border-t border-[var(--sidebar-border)] p-3">
      <div
        className="rounded-xl p-3"
        style={{
          background: 'linear-gradient(135deg, rgba(255,187,148,0.08) 0%, rgba(163,55,87,0.05) 100%)',
          border: '1px solid rgba(255,187,148,0.12)',
        }}
      >
        {/* Avatar + name + email */}
        <div className="flex items-center gap-3 mb-2.5">
          <div className="relative shrink-0">
            <UserPhoto url={user?.avatar_url} name={user?.name} size={36} radius={12} fallback={
              <div
                className="flex h-9 w-9 items-center justify-center rounded-xl text-[12px] font-bold text-white select-none"
                style={{
                  background: 'linear-gradient(135deg, #FBBF24 0%, #F59E0B 100%)',
                  boxShadow: '0 2px 10px rgba(245,158,11,0.22)',
                }}
              >
                {initials}
              </div>
            } />
            <span
              className="absolute -bottom-[1px] -right-[1px] block h-2.5 w-2.5 rounded-full border-2"
              style={{ background: '#10B981', borderColor: '#0f172a' }}
            />
          </div>
          <div className="flex-1 min-w-0">
            <p className={cn('truncate font-bold leading-tight', mobile ? 'text-[14px]' : 'text-[12.5px]')} style={{ color: 'rgba(255,255,255,0.9)' }}>
              {user?.name || 'User'}
            </p>
            <p className={cn('truncate leading-tight mt-0.5', mobile ? 'text-[12px]' : 'text-[10.5px]')} style={{ color: 'rgba(255,255,255,0.72)' }}>
              {user?.email || user?.role || 'member'}
            </p>
          </div>
        </div>

        {/* Role badge */}
        <div className="mb-2.5">
          <span
            className={cn(
              'inline-flex items-center rounded-full px-2 py-0.5 font-bold uppercase tracking-wider',
              mobile ? 'text-[10px]' : 'text-[9px]',
            )}
            style={{ background: 'rgba(255,187,148,0.15)', color: BRAND, border: '1px solid rgba(255,187,148,0.2)' }}
          >
            {roleLabel(user?.role) || 'Trainer'}
          </span>
        </div>

        {/*
          Profile | Settings | Logout.

          These were unreadable, and measurably so. The drawer's background is
          a gradient ending at #2B1220, and these three sat on the plum end at
          rgba(255,255,255,0.42) and rgba(239,68,68,0.48) — 2.59:1 and 1.09:1
          against it, where AA wants 4.5:1. The logout icon was a ghost.

          The compounding mistake was recovering contrast on onMouseEnter.
          This drawer is the MOBILE navigation; a touch device never fires
          hover, so on the only screen these render, they sat at their faintest
          value permanently. Hover is now a CSS enhancement over a base that is
          already legible, rather than the only way to read the control.

          Red is the other lesson: it does not survive a saturated ground. The
          old blue left #EF4444 at 2.03:1; the pale icon and the red-tinted
          fill keep the destructive signal legible without relying on hue.

          44px targets, set in pixels — a 14px root makes every rem-based size
          land at 87.5% of its name. These were about 24px tall.
        */}
        <div className="flex items-center gap-1.5">
          <Link
            href="/settings/profile"
            onClick={onClose}
            className={cn(
              'flex flex-1 items-center justify-center gap-1.5 rounded-lg font-[600] text-white/[0.92] transition-colors duration-150 hover:bg-white/[0.18] hover:text-white',
              mobile ? 'text-[13px]' : 'text-[12px]',
            )}
            style={{ background: 'rgba(255,255,255,0.10)', height: 44 }}
          >
            <User size={mobile ? 16 : 14} strokeWidth={1.9} />
            Profile
          </Link>
          <Link
            href="/settings/profile?tab=security"
            onClick={onClose}
            title="Security settings"
            aria-label="Security settings"
            className="flex items-center justify-center rounded-lg text-white/[0.92] transition-colors duration-150 hover:bg-white/[0.18] hover:text-white"
            style={{ background: 'rgba(255,255,255,0.10)', height: 44, width: 44 }}
          >
            <Settings size={mobile ? 18 : 16} strokeWidth={1.9} />
          </Link>
          <button
            type="button"
            onClick={handleLogout}
            aria-label="Logout"
            className="flex items-center justify-center rounded-lg transition-colors duration-150 hover:bg-[rgba(239,68,68,0.34)]"
            style={{
              background: 'rgba(239,68,68,0.22)',
              border: '1px solid rgba(254,202,202,0.34)',
              color: '#FECACA',
              height: 44,
              width: 44,
            }}
          >
            <LogOut size={mobile ? 18 : 16} strokeWidth={1.9} />
          </button>
        </div>
      </div>
    </div>
  );
}

// ── Main sidebar ──────────────────────────────────────────────────────────────
// The desktop rail and the mobile drawer are both mounted; this says which one
// the reader can actually see, so only that one polls the badge endpoints.
function useIsDesktop() {
  const [desktop, setDesktop] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia?.('(min-width: 1024px)');
    if (!mq) return;
    const update = () => setDesktop(mq.matches);
    update();
    mq.addEventListener('change', update);
    return () => mq.removeEventListener('change', update);
  }, []);
  return desktop;
}

export default function Sidebar({
  collapsed = false,
  onExpand,
  onCollapse,
  mobileOpen = false,
  onMobileClose,
  variant = 'desktop',
}: SidebarProps) {
  const isMobile = variant === 'mobile';
  const isDesktop = useIsDesktop();
  const { user } = useAuth();
  const studioName = user?.organization_name || 'PT Studio';
  const founderNumber = useFounder();
  const studioOwner = user?.name || '';

  // Restore the user's manual expanded/collapsed preference on mount. There is
  // NO hover auto-expand/auto-collapse — the desktop sidebar only changes width
  // when the user clicks the toggle. Defaults to expanded.
  useEffect(() => {
    if (isMobile) return;
    try {
      if (localStorage.getItem('sidebar-collapsed') === 'true') onCollapse?.();
      else onExpand?.();
    } catch { onExpand?.(); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const toggleCollapsed = useCallback(() => {
    const next = !collapsed;
    try { localStorage.setItem('sidebar-collapsed', String(next)); } catch { /* noop */ }
    if (next) onCollapse?.(); else onExpand?.();
  }, [collapsed, onExpand, onCollapse]);

  // The repo's dialog hook: focus the close button on open, trap Tab inside,
  // and restore focus on close. Escape stays in AppShell, which also owns the
  // page scroll lock.
  const closeRef = useRef<HTMLButtonElement>(null);
  const navScrollRef = useRef<HTMLDivElement>(null);
  const setDrawerRef = useDialogA11y({
    open: isMobile && mobileOpen,
    escapeCloses: false,
    initialFocus: closeRef,
  });

  // Open the drawer at the current page. It always opened at scrollTop 0, so
  // on a low group (Finance, AI Suite) the active section was expanded but
  // off-screen. The group button carries aria-current when its submenu holds
  // the current page, so a collapsed active group is still findable.
  const pathname = usePathname();
  useEffect(() => {
    if (!isMobile || !mobileOpen) return;
    const box = navScrollRef.current;
    if (!box) return;
    const target = box.querySelector<HTMLElement>('[aria-current="page"]')
      ?? box.querySelector<HTMLElement>('[aria-current="true"]');
    if (target) scrollDrawerTo(target);
    else box.scrollTop = 0;
  }, [isMobile, mobileOpen, pathname]);

  return (
    <aside
      ref={setDrawerRef}
      data-sidebar={variant}
      data-theme="dark"
      data-no-pull-refresh
      role={isMobile ? 'dialog' : undefined}
      aria-modal={isMobile && mobileOpen ? true : undefined}
      aria-label={isMobile ? 'Navigation menu' : undefined}
      id={isMobile ? 'mobile-navigation' : undefined}
      inert={isMobile && !mobileOpen}
      className={cn(
        !isMobile && [
          'fixed inset-y-0 left-0 z-40 hidden flex-col transition-all duration-300 ease-[cubic-bezier(0.16,1,0.3,1)]',
          'lg:flex',
          collapsed ? 'w-16' : 'w-64 xl:w-72',
          'border-r border-[var(--sidebar-border)]',
        ],
        isMobile && [
          'fixed left-0 z-50 flex flex-col',
          'w-[300px] max-w-[86vw]',
          'transition-transform duration-[320ms] ease-[cubic-bezier(0.32,0.72,0,1)]',
          mobileOpen ? 'translate-x-0' : '-translate-x-full',
        ],
      )}
      style={{
        background: 'linear-gradient(180deg, rgba(245,158,11,0.07) 0%, rgba(245,158,11,0.02) 18%, transparent 38%), linear-gradient(160deg, #0F172A 0%, #0F172A 30%, #2B1220 65%, #2B1220 100%)',
        paddingTop: isMobile ? 'calc(12px + env(safe-area-inset-top, 0px))' : 'env(safe-area-inset-top, 0px)',
        paddingBottom: isMobile ? 'env(safe-area-inset-bottom, 0px)' : undefined,
        willChange: isMobile ? 'transform' : undefined,
        top: isMobile ? '0' : undefined,
        bottom: isMobile ? '0' : undefined,
        borderRadius: isMobile ? '0 16px 16px 0' : undefined,
        boxShadow: isMobile
          ? '6px 0 24px rgba(0,0,0,0.30), 2px 0 8px rgba(0,0,0,0.20)'
          : 'inset 0 0 0 1px rgba(255,187,148,0.05), 4px 0 24px rgba(0,0,0,0.35)',
      }}
    >
      {/* Brand header */}
      <div className={cn('relative shrink-0', collapsed ? 'px-3 pb-2 pt-3' : 'px-4 pb-2.5 pt-3.5')}>
        {!collapsed && (
          <div className="absolute top-0 left-3 right-3 h-[1.5px] rounded-full bg-gradient-to-r from-transparent via-[#F59E0B] to-transparent opacity-40" />
        )}
        <div className={cn('flex items-center', collapsed ? 'flex-col gap-2' : 'justify-between')}>
          {/* Closes the drawer on the way out, like every other link in it.
              Without this the brand header navigated to the dashboard and left
              the drawer sitting open on top of it — the one navigation path in
              the sidebar that did not close itself, because it is the only one
              that is not a SidebarItem or part of SidebarProfile, so neither
              onLinkClick nor onClose reached it.

              isMobile-gated to match the siblings below: on desktop the
              sidebar is not a drawer and there is nothing to close. */}
          <Link
            href="/"
            onClick={isMobile ? onMobileClose : undefined}
            className={cn('flex items-center group', collapsed ? 'justify-center' : 'gap-2.5', isMobile && 'min-h-[44px]')}
          >
            <div className="relative shrink-0">
              {/* White, explicitly. This drawer is navy in both themes, so the
                  default --bg-white plate goes dark with the theme and hides
                  the black half of a two-tone logo. */}
              {/* The studio's logo; a studio with no logo yet shows its
                  trainer's photo rather than two letters. */}
              <StudioMark
                name={studioName}
                logoUrl={user?.organization_logo_url || user?.avatar_url}
                size={collapsed ? 32 : isMobile ? 40 : 38}
                background="#FFFFFF"
              />
            </div>
            <AnimatePresence initial={false}>
              {!collapsed && (
                <m.div
                  key="brand-text"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1, transition: { delay: 0.12, duration: 0.18 } }}
                  exit={{ opacity: 0, transition: { duration: 0.08 } }}
                  className="overflow-hidden"
                >
                  <h2 className={cn('truncate font-extrabold uppercase tracking-tight leading-none text-[var(--text-primary)]', isMobile ? 'max-w-[180px] text-[14px]' : 'max-w-[160px] text-[13px]')}>
                    {studioName}
                  </h2>
                  {/* Was the `compact` variant, which existed only because
                      "Founder #7/20" did not fit beside a studio name clamped
                      to 160px. Without the number the full badge fits. */}
                  {founderNumber != null && (
                    <FounderBadge number={founderNumber} size="sm" className="mt-[5px]" />
                  )}
                  {studioOwner && (
                    <p className={cn('mt-[3px] truncate font-semibold text-[var(--text-muted)] tracking-[0.06em]', isMobile ? 'max-w-[180px] text-[11px]' : 'max-w-[160px] text-[9.5px]')}>
                      {studioOwner}
                    </p>
                  )}
                </m.div>
              )}
            </AnimatePresence>
          </Link>

          {/* Manual collapse/expand toggle (desktop — both states, no hover auto behavior) */}
          {!isMobile && (
            <button
              type="button"
              onClick={toggleCollapsed}
              title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
              aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
              className="flex h-8 w-8 items-center justify-center rounded-md transition-colors duration-150"
              style={{ color: 'rgba(255,255,255,0.40)' }}
              onMouseEnter={e => { (e.currentTarget as HTMLElement).style.background = 'rgba(255,187,148,0.12)'; }}
              onMouseLeave={e => { (e.currentTarget as HTMLElement).style.background = 'transparent'; }}
            >
              {collapsed
                ? <PanelLeft size={13} strokeWidth={1.5} />
                : <PanelLeftClose size={13} strokeWidth={2} />
              }
            </button>
          )}

          {/* Mobile close */}
          {isMobile && (
            <button
              ref={closeRef}
              type="button"
              aria-label="Close sidebar"
              onClick={onMobileClose}
              className="flex h-[44px] w-[44px] items-center justify-center rounded-lg transition-colors"
              style={{ color: 'rgba(255,255,255,0.62)' }}
            >
              <X size={18} />
            </button>
          )}
        </div>
      </div>

      {/* Nav */}
      <div
        ref={navScrollRef}
        data-drawer-scroll
        className="flex-1 overflow-y-auto overflow-x-hidden overscroll-contain py-1"
        style={{ scrollbarWidth: 'thin', scrollbarColor: 'rgba(255,187,148,0.15) transparent' }}
      >
        <SidebarNav
          collapsed={collapsed}
          onLinkClick={isMobile ? onMobileClose : undefined}
          onExpand={onExpand}
          mobile={isMobile}
          drawerOpen={isMobile && mobileOpen}
          poll={isMobile ? mobileOpen : isDesktop}
        />
      </div>

      {/* User profile */}
      <SidebarProfile collapsed={collapsed} mobile={isMobile} onClose={isMobile ? onMobileClose : undefined} />
    </aside>
  );
}

interface SidebarProps {
  collapsed?: boolean;
  onExpand?: () => void;
  onCollapse?: () => void;
  mobileOpen?: boolean;
  onMobileClose?: () => void;
  variant?: 'desktop' | 'mobile';
}
