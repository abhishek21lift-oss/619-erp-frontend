'use client';

/**
 * The hero every page gets, and the container it lives in.
 *
 * ── Why this exists ────────────────────────────────────────────────────────
 *
 * The dashboard has a hero: a dark, lit slab with rounded corners, sitting
 * `pt-1` under the top bar and inside the shell's own gutter. Every
 * report page had grown its own version of the idea instead — a pale
 * `--bg-subtle` slab with `borderRadius: '0 0 36px 36px'` and
 * `padding: '52px 32px 40px'`, followed by a content block with
 * `padding: '24px 32px'`.
 *
 * Three things went wrong with that, all of them visible on a phone:
 *
 *   1. The slab reads as a container box drawn around the title rather than
 *      as the page's own header, because it is a different surface from
 *      everything below it and it is squared off against the top bar.
 *   2. That 32px is applied INSIDE `.shell-main`, which already pays 16px on
 *      mobile and 24px from `sm` up. So these pages sat at 48px from the edge
 *      while the dashboard sat at 16px, and the difference is obvious the
 *      moment you flick between them.
 *   3. 32px of it is unusable width. On a 390px screen that is a sixth of the
 *      viewport spent on nothing, which is why the KPI tiles on /reports were
 *      clipping their own values to "₹.." and "J..".
 *
 * ── What this does not copy from the dashboard ─────────────────────────────
 *
 * The dashboard hero runs a sheen sweep on an infinite repeat. One perpetual
 * animation on the screen you land on is a flourish; the same animation on
 * every report page you open is motion for its own sake, and the guidance is
 * one or two animated elements per view. The slab, the light and the shape
 * are all here — the loop is not.
 *
 * The paint itself lives in heroTheme.ts, because the dashboard and the client
 * profile wear the same one and three copies would drift.
 */

import * as React from 'react';
import { m, useReducedMotion } from 'framer-motion';
import { cn } from './cn';
import { PAGE_ACCENTS, type PageAccent } from './pageAccents';
import { heroBackground, heroCompactBackground, heroCompactShadow, heroShadow } from './heroTheme';

export interface PageHeroProps {
  title: string;
  subtitle?: string;
  icon?: React.ReactNode;
  /** Controls that belong to the page as a whole — tabs, a date range. */
  children?: React.ReactNode;
  className?: string;
  /**
   * The short, light treatment: no gradient slab, no glow, no grid, no
   * vignette — a title, a line of context and the page's own actions on the
   * page's own background.
   *
   * Opt-in, and every existing caller keeps the full hero untouched. It
   * exists for content-dense screens where the header is furniture rather
   * than the arrival moment: a trainer opening Workout Plans is there to
   * read a list, and ~200px of decorated navy above it is 200px of scroll
   * before the first card on a phone. Same component, so the shared hero
   * stays the one place a page's title is built and the two treatments
   * cannot drift into two different headers.
   */
  compact?: boolean;
  /**
   * A page's own paint, in place of the house slab: its CSS `background` and
   * the glow under it. The shape, the bevel, the grain, the spacing and the
   * layout stay the shared hero's — only the paint changes. The colours come
   * from the page's token file (e.g. components/attendance/attendanceTheme.ts).
   */
  surface?: { background: string; shadow: string };
  /**
   * A section's own light on the house slab, from components/ui/pageAccents.ts.
   * It tints the spotlight and the shadow, never the surface behind the text —
   * the hero stays dark and legible at every accent. Omitted keeps the hero's
   * amber; `surface` wins when both are given, because it is the more specific
   * escape hatch an existing page already relies on.
   */
  accent?: PageAccent;
}

export function PageHero({ title, subtitle, icon, children, className, compact, surface, accent }: PageHeroProps) {
  const reduce = useReducedMotion();
  // `surface` outranks `accent`: Attendance paints its own mesh through it.
  const tint = !surface && accent ? PAGE_ACCENTS[accent] : null;

  if (compact) {
    return (
      <m.div
        initial={reduce ? false : { opacity: 0, y: -8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: reduce ? 0 : 0.35, ease: [0.16, 1, 0.3, 1] }}
        className={cn(
          surface || tint
            ? 'relative isolate overflow-hidden rounded-[20px] px-4 py-3.5 text-white'
            : 'pt-1',
          className,
        )}
        style={surface
          ? { background: surface.background, boxShadow: `0 16px 34px -20px ${surface.shadow}` }
          : tint
            ? { background: heroCompactBackground(tint.spot), boxShadow: heroCompactShadow(tint.glow) }
            : undefined}
      >
        {/* A 64px strip has room for the surface cues, not a light rig: the
            grain and the bevel, and nothing that would smear under the title. */}
        {(surface || tint) && (
          <>
            <span aria-hidden className="hero-grain" />
            <span aria-hidden className="hero-bevel" />
          </>
        )}
        <div className="relative flex min-w-0 items-center gap-3">
          {icon && (
            <span
              className={cn(
                'flex h-10 w-10 shrink-0 items-center justify-center rounded-[12px] text-white',
                (surface || tint) && 'hero-tile',
              )}
              style={surface || tint ? undefined : { background: 'var(--gradient-brand)' }}
            >
              {icon}
            </span>
          )}
          <div className="min-w-0">
            <h1
              className={cn('font-display truncate text-[20px] font-[800] leading-tight sm:text-[23px]', (surface || tint) && 'text-white')}
              style={{ ...(surface || tint ? undefined : { color: 'var(--text-primary)' }), letterSpacing: '-0.022em' }}
            >
              {title}
            </h1>
            {subtitle && (
              // Two lines, then ellipsis: `truncate` cut a subtitle mid-word on
              // a phone, which hid the one sentence explaining the page.
              <p className="mt-0.5 line-clamp-2 text-[12.5px] leading-snug"
                style={{ color: surface || tint ? 'rgb(var(--rgb-white) / 0.78)' : 'var(--text-muted)' }}>
                {subtitle}
              </p>
            )}
          </div>
        </div>
        {children && <div className="relative mt-3">{children}</div>}
      </m.div>
    );
  }

  return (
    <m.div
      initial={reduce ? false : { opacity: 0, y: -12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: reduce ? 0 : 0.5, ease: [0.16, 1, 0.3, 1] }}
      className={cn('relative isolate overflow-hidden rounded-[24px] p-5 sm:rounded-[30px] sm:p-7', className)}
      style={{
        background: surface ? surface.background : heroBackground(tint?.spot),
        boxShadow: surface
          ? `0 26px 56px -24px ${surface.shadow}, inset 0 1px 0 rgb(var(--rgb-white) / 0.14)`
          : heroShadow(tint?.glow),
      }}
    >
      {/* The depth layers, in paint order: the glassy sweep, the film grain,
          the vignette that darkens the corners, then the warm hairlines and
          the 1px bevel on the edge. All non-interactive and all behind the
          content — a hero you cannot read is not a hero. `isolate` on the root
          keeps the grain's overlay blend inside the card.

          A page with its own paint keeps its own lighter vignette: the house
          one is tuned for near-black and would swallow a bright mesh. */}
      <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden">
        <span className="hero-spec" />
        {surface ? (
          <span
            className="absolute inset-0"
            style={{ background: `radial-gradient(120% 120% at 50% 38%, transparent 52%, ${surface.shadow} 100%)` }}
          />
        ) : (
          <span className="hero-vignette" />
        )}
        {/* Grain last: it is the surface's texture, so it has to sit over the
            vignette as well as the paint, or the dark corners read as smooth. */}
        <span className="hero-grain" />
      </div>
      <span aria-hidden className="hero-hair-t" />
      <span aria-hidden className="hero-hair-b" />
      <span aria-hidden className="hero-bevel" />

      {/* One row: icon, title, then any page controls on their own line
          underneath. The page's actions are not here — they are `PageActions`
          below the hero. */}
      <div className="relative z-10 flex flex-wrap items-start gap-x-3.5 gap-y-4">
        {icon && (
          <span className="hero-tile flex h-11 w-11 shrink-0 items-center justify-center rounded-[14px] text-white sm:h-12 sm:w-12">
            {icon}
          </span>
        )}
        <div className="min-w-0 flex-1">
          <h1 className="font-display text-[21px] font-[800] leading-tight tracking-[-0.02em] text-white sm:text-[26px]">
            {title}
          </h1>
          {subtitle && (
            <p className="mt-1 text-[12.5px] leading-snug sm:text-[13.5px]" style={{ color: 'rgb(var(--rgb-white) / 0.72)' }}>
              {subtitle}
            </p>
          )}
        </div>
        {children && <div className="w-full">{children}</div>}
      </div>
    </m.div>
  );
}

/**
 * The page's actions, in one wrapping row immediately below the hero.
 *
 * `PageHero` used to take an `actions` slot, so the page's primary control
 * shared a line with the title — squeezed against it on a phone, and gone
 * from the first screenful once the hero grew. Actions now live here, at the
 * same width as the content below them, in the same place on every page.
 *
 * Use the app's own `Button` inside: `primary` for the page's one main
 * action, `secondary`/`outline` for the rest.
 */
export function PageActions({ children, className }: { children: React.ReactNode; className?: string }) {
  return <div className={cn('flex flex-wrap items-center gap-2', className)}>{children}</div>;
}

/** A small glass pill for facts in the hero's children — a goal, a cadence. */
export function HeroChip({ children, icon, className }: { children: React.ReactNode; icon?: React.ReactNode; className?: string }) {
  return (
    <span
      className={cn('inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[12px] font-[650] text-white', className)}
      style={{ background: 'rgb(var(--rgb-white) / 0.12)', border: '1px solid rgb(var(--rgb-white) / 0.16)' }}
    >
      {icon}
      {children}
    </span>
  );
}

/**
 * The page's scroll container, with exactly the dashboard's measurements:
 * `pt-1` under the top bar, the shell's own gutter left and right (no extra
 * padding of its own), and the same vertical rhythm between sections.
 *
 * The bottom padding clears the mobile bottom nav plus the safe-area inset —
 * without it the last card on every one of these pages sat under the nav.
 */
export function PageContainer({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <div
      className={cn(
        'relative mx-auto w-full max-w-7xl pt-1',
        'pb-[calc(4.5rem+env(safe-area-inset-bottom,0px))] lg:pb-28',
        'space-y-3.5 sm:space-y-4',
        className,
      )}
    >
      {children}
    </div>
  );
}
