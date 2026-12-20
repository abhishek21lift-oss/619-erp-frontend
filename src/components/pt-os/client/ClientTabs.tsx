'use client';

// The client workspace: seven tabs instead of thirteen tiles.
//
// ── What this replaces ─────────────────────────────────────────────────────
//
// A grid of thirteen coloured tiles that all did the same thing — navigate
// away. Every one of them left the profile, so working on a client meant a
// loop of open profile → tap tile → read → back → tap tile. The grid also gave
// no hint of what was THERE: "Photos" and "Check-in" looked identical whether
// the client had two hundred photos or none.
//
// Tabs keep the trainer on the client. Each one says what it holds before you
// open it, and the ones with nothing in them say so, with the control that
// fills them.
//
// ── Nothing here duplicates a page ─────────────────────────────────────────
//
// Every destination that already exists as its own screen stays that screen.
// A tab shows what can be summarised and links into the full page for the
// rest. This is deliberately NOT a re-implementation of the workout log, the
// diet planner or the photo gallery — those exist, they work, and a second
// copy inside a tab would be two things to keep correct.
//
// ── Empty is a state, not an absence ───────────────────────────────────────
//
// Most of these tables are empty in a new studio. A tab that renders nothing
// teaches the trainer that the feature is broken; a tab that says "no
// check-ins recorded yet" and offers the button that records one teaches them
// what the system does. Every panel below has an explicit empty state and a
// way out of it.

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { m, useReducedMotion } from 'framer-motion';
import {
  LayoutGrid, Dumbbell, Salad, ClipboardCheck,
  FileSignature, Wallet, Sparkles, ChevronLeft, ChevronRight, ArrowUpRight,
} from 'lucide-react';
import { palette, rgba } from '@/lib/palette';
import { cardSurface } from '@/components/ui/Card';

const EASE = [0.16, 1, 0.3, 1] as const;

// Same five-colour rotation the dashboard's Quick Actions strip uses — this
// strip is built to read as that strip's twin, not a coincidentally similar
// one, so it draws from the exact same rotation rather than its own set.
// Exported so the panels each tab opens (LinkPanel, below) can colour their
// own icon tiles from the exact same five values, rather than the page that
// renders them inventing a second rotation that could drift from this one.
export const TAB_COLOR = {
  primary:    palette.indigo[500],
  success:    palette.emerald[500],
  warning:    palette.amber[500],
  danger:     palette.red[600],
  dangerDeep: palette.red[900],
};

export const TAB_KEYS = [
  'overview', 'training', 'checkins', 'nutrition', 'payments', 'documents', 'ai',
] as const;
export type TabKey = typeof TAB_KEYS[number];

interface TabDef {
  key: TabKey;
  label: string;
  icon: React.ReactNode;
  color: string;
  /** Shown on the tab when there is something to count. */
  count?: number;
  /**
   * This tab LEAVES the page instead of switching a panel.
   *
   * A former panel's entire content was a list of links to the screen that
   * actually does the job — a tap to reach a tap. Where that was the whole
   * panel, the tab now goes straight there. Built from the client's id,
   * because that is the only thing these destinations need.
   *
   * A tab with an `href` renders as a LINK, not a button: middle-click,
   * long-press and "open in new tab" all have to work, and a button with an
   * onClick that calls router.push has none of them.
   */
  href?: (clientId: string) => string;
}

/**
 * One link out of a tab, into the screen that already owns this job.
 *
 * `icon`/`color` are optional so a caller that has neither yet still
 * type-checks and renders a plain row rather than a broken one — but every
 * link in this app supplies both, for the icon-tile treatment `LinkPanel`
 * gives a row when they're there.
 */
export interface TabLink {
  label: string;
  href: string;
  hint?: string;
  icon?: React.ReactNode;
  color?: string;
}

// Seven tabs, grouped by the question each answers: who is this (Overview),
// what are they training (Training), how are they doing (Check-ins), what are
// they eating (Nutrition), what do they owe (Payments), what is on file
// (Documents), and what can the AI do (AI Coach). Workout Log, Measurements,
// Photos and Reports are no longer tiles: each destination is linked from the
// tab that already owns it, so nothing was removed, only the top row shrank.
const TABS: TabDef[] = [
  { key: 'overview', label: 'Overview', icon: <LayoutGrid size={16} />, color: TAB_COLOR.primary },
  { key: 'training', label: 'Training', icon: <Dumbbell size={16} />, color: TAB_COLOR.success },
  { key: 'checkins', label: 'Check-ins', icon: <ClipboardCheck size={16} />, color: TAB_COLOR.primary },
  {
    key: 'nutrition', label: 'Nutrition', icon: <Salad size={16} />, color: TAB_COLOR.dangerDeep,
    href: (id) => `/pt-os/diet-plans?client_id=${id}`,
  },
  { key: 'payments', label: 'Payments', icon: <Wallet size={16} />, color: TAB_COLOR.danger },
  { key: 'documents', label: 'Documents', icon: <FileSignature size={16} />, color: TAB_COLOR.dangerDeep },
  { key: 'ai', label: 'AI Coach', icon: <Sparkles size={16} />, color: TAB_COLOR.warning },
];

export interface ClientTabsProps {
  active: TabKey;
  onChange: (key: TabKey) => void;
  /** Whose profile this is. Tabs that navigate build their destination from it. */
  clientId: string;
  /** Name shown with the back control in the sticky header on phones. */
  clientName?: string;
}

/**
 * The tab strip.
 *
 * An icon grid, the way iOS's own Health or Settings tiles are: a solid
 * coloured squircle with a white glyph, a label under it, nothing else. The
 * first version of this redesign kept the pill strip's card underneath —
 * each tile sat in a rectangle tinted to match its icon — which put every
 * colour on screen twice and read as busier than the plain icon grid it was
 * reaching for. Dropping the rectangle and letting the icon carry its own
 * colour alone is what made it actually read as simple.
 *
 * Horizontally scrollable rather than wrapped: seven tabs wrap to two rows on
 * a phone, and a multi-row tab bar is a menu pretending to be a tab bar.
 * Scrolling keeps it one line.
 *
 * ── What still makes it a tab strip, not an icon-grid launcher ────────────
 *
 * A Quick Actions tile or a home-screen icon always does the same thing —
 * open something else — so none of them need a "current" state. This strip
 * switches what is on screen without leaving the page, so exactly one tile
 * is always the selected one: its icon carries a ring in its own colour and
 * sits very slightly larger, and its label picks up that same colour instead
 * of staying neutral grey. Losing that distinction would turn every tap into
 * a guess about what is currently showing.
 *
 * ── Why the edges fade ─────────────────────────────────────────────────────
 *
 * Seven tabs still do not fit a phone, so the strip was cutting the last
 * visible label in half against a hard container edge — "Paym…" — which reads
 * as a rendering fault rather than an invitation to scroll. The strip now
 * fades out at whichever end has more content, which is the one honest way to
 * say "there is more this way" without spending a row on arrows.
 *
 * It is a mask rather than a gradient overlay on purpose: this sits on a page
 * with a gradient background, and an overlay would have to know the exact
 * colour behind it to disappear into. A mask dissolves the strip itself, so it
 * is correct on any background and in either theme.
 *
 * The fades are driven by measured scroll position, not shown unconditionally
 * — a permanent fade over a strip that is not scrollable is a lie about the
 * content, and on a desktop where all seven fit it would dim two real tabs.
 */
export function ClientTabs({ active, onChange, clientId, clientName }: ClientTabsProps) {
  const reduce = useReducedMotion();
  const scrollerRef = useRef<HTMLDivElement>(null);
  const [edges, setEdges] = useState({ left: false, right: false });
  const [activeOff, setActiveOff] = useState<'left' | 'right' | null>(null);

  const measure = useCallback(() => {
    const el = scrollerRef.current;
    if (!el) return;
    const max = el.scrollWidth - el.clientWidth;
    // 1px of slack: fractional layout widths mean scrollLeft rarely lands on
    // exactly 0 or exactly max, and a fade that never quite switches off is
    // worse than no fade.
    setEdges({ left: el.scrollLeft > 1, right: el.scrollLeft < max - 1 });
    // A manual swipe can leave the selected tab out of view. Keep its name
    // pinned at the edge so the current section is never invisible.
    const tab = el.querySelector<HTMLElement>(`[data-tab="${active}"]`);
    if (!tab || el.clientWidth <= 0) { setActiveOff(null); return; }
    const tabLeft = tab.offsetLeft;
    const tabRight = tabLeft + tab.offsetWidth;
    if (tabRight <= el.scrollLeft + 1) setActiveOff('left');
    else if (tabLeft >= el.scrollLeft + el.clientWidth - 1) setActiveOff('right');
    else setActiveOff(null);
  }, [active]);

  useLayoutEffect(() => {
    const el = scrollerRef.current;
    if (!el) return;
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [measure]);

  // Scroll the selected tab into view. The active tab can be set from outside
  // this component — a deep link straight to ?tab=ai, or the panel below
  // switching tabs — and landing on a strip scrolled to the far left with the
  // selected tab off-screen looks like nothing happened.
  const revealActive = useCallback((behavior: ScrollBehavior) => {
    const el = scrollerRef.current;
    const tab = el?.querySelector<HTMLElement>(`[data-tab="${active}"]`);
    if (!el || !tab) return;
    const pad = 24; // don't park it flush against a faded edge
    const left = tab.offsetLeft - pad;
    const right = tab.offsetLeft + tab.offsetWidth + pad;
    if (left < el.scrollLeft) {
      el.scrollTo({ left, behavior });
    } else if (right > el.scrollLeft + el.clientWidth) {
      el.scrollTo({ left: right - el.clientWidth, behavior });
    }
  }, [active]);

  useEffect(() => {
    revealActive(reduce ? 'auto' : 'smooth');
  }, [revealActive, reduce]);

  // Fade only the end that has more behind it. Two stops per side so the
  // transition is a soft ramp rather than a visible band.
  const mask = (() => {
    if (!edges.left && !edges.right) return undefined;
    const from = edges.left ? 'transparent 0, #000 28px' : '#000 0';
    const to = edges.right ? '#000 calc(100% - 28px), transparent 100%' : '#000 100%';
    return `linear-gradient(to right, ${from}, ${to})`;
  })();

  // Which edges are faded, as an attribute rather than only as a mask string.
  // The mask is the thing that renders; this is the thing that can be asserted
  // on — jsdom's CSS parser drops a gradient containing calc(), so reading
  // style.maskImage back tests jsdom rather than the component.
  const fade = edges.left && edges.right ? 'both' : edges.left ? 'left' : edges.right ? 'right' : 'none';

  return (
    <div className="sticky below-topbar z-20 -mx-1 mb-4 bg-[var(--bg-canvas)] px-1 pb-1 pt-2 md:static md:bg-transparent">
      {clientName && (
        <div className="mb-1.5 flex items-center gap-2 md:hidden">
          <Link href="/pt-os/clients"
            className="inline-flex min-h-[44px] shrink-0 items-center gap-1 rounded-[12px] px-2 text-[12px] font-[700]"
            style={{ color: 'var(--text-secondary)' }}>
            <ChevronLeft size={16} aria-hidden /> Clients
          </Link>
          <span className="min-w-0 flex-1 truncate text-[14px] font-[750]"
            style={{ color: 'var(--text-primary)' }}>{clientName}</span>
        </div>
      )}
      <div className="relative">
      <nav
        ref={scrollerRef}
        aria-label="Client sections"
        data-fade={fade}
        onScroll={measure}
        className="flex gap-2.5 overflow-x-auto pb-1 [&::-webkit-scrollbar]:hidden"
        style={{
          scrollbarWidth: 'none',
          WebkitMaskImage: mask,
          maskImage: mask,
        }}
      >
        {TABS.map((t, i) => {
          const on = t.key === active;
          // A tab that leaves the page is a link to its own screen. A tab that
          // switches a panel is also a real link, to this page with ?tab=, so
          // middle-click / copy-link / Back all work; a plain click is handled
          // in place instead of reloading the profile.
          const to = t.href?.(clientId) ?? `/pt-os/clients/${clientId}?tab=${t.key}`;
          const switchesPanel = !t.href;
          return (
            <Link
              key={t.key}
              href={to}
              data-tab={t.key}
              data-leaves-page={t.href ? 'true' : undefined}
              // Panel switches change what is on this page, not the page
              // itself; "page" would tell a screen reader the document
              // navigated. The outbound tile is the only real page change.
              aria-current={on ? (switchesPanel ? 'true' : 'page') : undefined}
              onClick={(e) => {
                if (!switchesPanel) return;
                if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
                e.preventDefault();
                onChange(t.key);
              }}
              className="flex shrink-0 flex-col items-center gap-1.5 rounded-[14px] px-1 py-1 text-center transition-transform active:scale-95"
              style={{ minWidth: 64 }}
            >
              {/* No card, no tint rectangle behind it — an icon-grid tile
                  carries its own colour and nothing else does, the way an
                  iOS Health or Settings tile does. Selection is a ring on the
                  tile itself, not a second box wrapped around it; two
                  concentric coloured boxes was the "little busy" this
                  simplified. */}
              <m.span
                className="relative flex h-11 w-11 items-center justify-center rounded-[14px] text-white"
                initial={reduce ? false : { opacity: 0, scale: 0.85 }}
                animate={{ opacity: 1, scale: on ? 1.06 : 1 }}
                transition={{ delay: reduce ? 0 : i * 0.03, duration: 0.25, ease: EASE }}
                style={{
                  background: `linear-gradient(135deg, ${t.color}, color-mix(in srgb, ${t.color} 80%, transparent))`,
                  boxShadow: on
                    ? `0 0 0 2.5px color-mix(in srgb, ${t.color} 34.9%, transparent), 0 6px 16px color-mix(in srgb, ${t.color} 33.33%, transparent)`
                    : `0 4px 10px color-mix(in srgb, ${t.color} 20.78%, transparent)`,
                }}
              >
                {t.icon}
                {/* A tab that leaves the page carries a small outbound arrow.
                    It is the one visual difference between "switch panel" and
                    "go somewhere else" — the strip otherwise looks uniform. */}
                {t.href && (
                  <span aria-hidden
                    className="absolute -right-1 -top-1 flex h-4 w-4 items-center justify-center rounded-full"
                    style={{ background: 'var(--bg-card)', color: 'var(--text-muted)', border: '1px solid var(--border)' }}>
                    <ArrowUpRight size={10} />
                  </span>
                )}
              </m.span>
              <span className="text-[12px] font-[680] leading-tight whitespace-nowrap"
                style={{ color: on ? 'var(--text-primary)' : 'var(--text-muted)' }}>
                {t.label}
              </span>
            </Link>
          );
        })}
      </nav>
      {activeOff && (() => {
        const current = TABS.find((t) => t.key === active);
        if (!current) return null;
        return (
          <button
            type="button"
            onClick={() => revealActive(reduce ? 'auto' : 'smooth')}
            aria-label={`Show active tab: ${current.label}`}
            className="absolute left-0 top-1/2 z-10 inline-flex min-h-[44px] -translate-y-1/2 items-center gap-1 rounded-full px-2.5 text-[12px] font-[700] shadow-sm"
            style={{ background: 'var(--bg-card)', color: 'var(--text-primary)', border: '1px solid var(--border)' }}
          >
            {activeOff === 'left' ? <ChevronLeft size={12} aria-hidden /> : <ChevronRight size={12} aria-hidden />}
            {current.label}
          </button>
        );
      })()}
      </div>
    </div>
  );
}

/** A panel stays mounted once visited, hidden when inactive. */
export function TabPanel({ id, active, children }: { id: TabKey; active: TabKey; children: React.ReactNode }) {
  const label = TABS.find((t) => t.key === id)?.label ?? 'Client section';
  // Unmounting an inactive panel threw away its state — an unsaved notes
  // draft, a one-time screening link that cannot be reissued for free. Hidden
  // is enough: it keeps the panel out of the a11y tree and out of sight.
  const [mounted, setMounted] = useState(id === active);
  useEffect(() => {
    if (id === active) setMounted(true);
  }, [id, active]);
  if (!mounted) return null;
  return (
    <div role="region" aria-label={label} hidden={id !== active}>
      {children}
    </div>
  );
}

/**
 * A panel with nothing in it yet.
 *
 * Says what would be here, why it is not, and gives the control that fills it.
 * "No data" on its own reads as a broken screen; this reads as an instruction.
 */
export function EmptyPanel({
  icon, title, body, actions, color,
}: {
  icon: React.ReactNode;
  title: string;
  body: string;
  actions?: TabLink[];
  /** Tints the icon tile with the tab's own colour. Grey when omitted. */
  color?: string;
}) {
  return (
    <div className="flex flex-col items-center gap-3 rounded-[24px] px-6 py-12 text-center"
      style={{ ...cardSurface }}>
      <div className="flex h-12 w-12 items-center justify-center rounded-[16px]"
        style={color
          ? { background: `linear-gradient(135deg, ${color}, color-mix(in srgb, ${color} 80%, transparent))`, color: '#fff', boxShadow: `0 4px 12px color-mix(in srgb, ${color} 25.1%, transparent)` }
          : { background: 'var(--bg-subtle)', color: 'var(--text-muted)' }}>
        {icon}
      </div>
      <p className="text-[14px] font-[780]" style={{ color: 'var(--text-primary)' }}>{title}</p>
      <p className="max-w-[46ch] text-[12px] leading-relaxed" style={{ color: 'var(--text-muted)' }}>{body}</p>
      {actions && actions.length > 0 && (
        <div className="mt-1 flex flex-wrap justify-center gap-2">
          {actions.map((a, i) => (
            <Link key={a.href} href={a.href}
              className="flex h-[44px] items-center gap-1.5 rounded-[12px] px-4 text-[12px] font-[750] transition-all hover:-translate-y-0.5"
              style={i === 0
                ? { background: 'var(--brand)', color: '#fff', boxShadow: `0 4px 14px ${rgba(palette.indigo[500], 0.35)}` }
                : { background: 'var(--bg-card)', border: '1px solid var(--border)', color: 'var(--text-primary)' }}>
              {a.label} <ChevronRight size={13} />
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}

/**
 * A panel whose real home is another screen.
 *
 * Carries a short summary and sends you to the page that owns the job, rather
 * than re-implementing it here — two copies of the workout log is two things
 * to keep correct, and the second one always drifts.
 *
 * ── Why every row gets an icon tile now ────────────────────────────────────
 *
 * This was a plain list — a grey chevron row per link, one flat colour for
 * all of them. It is what opens when a tab is tapped, so a row here reads as
 * a continuation of the icon grid above it rather than a different kind of
 * control; giving each row its own coloured tile is what makes tapping a tab
 * and finding what it opens feel like the same interaction instead of two.
 * Colours are drawn from `TAB_COLOR`, the exact five values the tab strip
 * itself rotates through, not a second palette invented for this list.
 */
export function LinkPanel({
  icon, title, body, links, color, action,
}: {
  icon: React.ReactNode;
  title: string;
  body?: string;
  links: TabLink[];
  /** Tints the header icon tile with the tab's own colour. Grey when omitted. */
  color?: string;
  /**
   * A primary control that acts in place, rendered above the links.
   *
   * Every entry in `links` is an `<a href>` and navigates away. A panel whose
   * main action opens a dialog on this page has nowhere to sit without this,
   * and the alternative — a link with an onClick and no real href — breaks
   * middle-click, copy-link, and what the element says it is.
   */
  action?: React.ReactNode;
}) {
  return (
    <div className="rounded-[24px] p-4 sm:p-5"
      style={{ ...cardSurface }}>
      <div className="mb-3.5 flex items-center gap-2.5 pb-3.5" style={{ borderBottom: '1px solid var(--border)' }}>
        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[11px]"
          style={color
            ? { background: `linear-gradient(135deg, ${color}, color-mix(in srgb, ${color} 80%, transparent))`, color: '#fff', boxShadow: `0 3px 10px color-mix(in srgb, ${color} 25.1%, transparent)` }
            : { background: 'var(--bg-subtle)', color: 'var(--text-muted)' }}>{icon}</div>
        <h2 className="text-[13.5px] font-[740]" style={{ color: 'var(--text-primary)' }}>{title}</h2>
      </div>
      {body && <p className="mb-3 max-w-[62ch] text-[12px]" style={{ color: 'var(--text-muted)' }}>{body}</p>}
      {action && <div className="mb-3">{action}</div>}
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        {links.map((l) => (
          <Link key={l.href} href={l.href}
            className="flex min-h-[56px] items-center gap-3 rounded-[14px] px-3 py-2.5 transition-all hover:-translate-y-0.5"
            style={{ background: 'var(--bg-subtle)', border: '1px solid var(--border)' }}>
            {l.icon && l.color && (
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[11px] text-white"
                style={{ background: `linear-gradient(135deg, ${l.color}, color-mix(in srgb, ${l.color} 80%, transparent))`, boxShadow: `0 3px 8px color-mix(in srgb, ${l.color} 25.1%, transparent)` }}>
                {l.icon}
              </span>
            )}
            <span className="min-w-0 flex-1">
              <span className="block text-[12.5px] font-[750]" style={{ color: 'var(--text-primary)' }}>{l.label}</span>
              {l.hint && <span className="mt-0.5 block text-[12px] font-[600]" style={{ color: 'var(--text-muted)' }}>{l.hint}</span>}
            </span>
            <ChevronRight size={14} style={{ color: 'var(--text-muted)' }} />
          </Link>
        ))}
      </div>
    </div>
  );
}

export { TABS };
