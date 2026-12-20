'use client';

import { useEffect, useRef, useState, type RefObject } from 'react';

/**
 * Responsive behaviour, centralised the same way everything else in this
 * system is: a breakpoint and a set of scale factors here, a hook that reads
 * them, and every Premium* component calls that hook instead of writing its
 * own media query. Tightening how much a chart shrinks on a phone — or
 * moving the breakpoint itself — is an edit to this one file.
 */

export const breakpoint = {
  /** Below this viewport width, charts switch to their compact layout. */
  compact: 480,
} as const;

export const responsiveScale = {
  /** Scales chartMargin.* (spacing.ts) — a narrow screen needs less axis gutter. */
  margin: 0.72,
  /** Scales ChartShell's card padding. */
  padding: 0.75,
} as const;

/**
 * True when the viewport is narrower than `breakpoint.compact`. SSR-safe:
 * starts `false` (the desktop layout) and corrects itself after mount, the
 * same pattern the app's own ThemeProvider uses for the light/dark class —
 * so there is one client-only re-render, never a hydration mismatch.
 */
export function useIsCompactChart(): boolean {
  const [compact, setCompact] = useState(false);

  useEffect(() => {
    // Some embedded/test environments omit matchMedia; the desktop layout is
    // the safe default there.
    if (typeof window.matchMedia !== 'function') return;
    const mq = window.matchMedia(`(max-width: ${breakpoint.compact}px)`);
    const update = () => setCompact(mq.matches);
    update();
    mq.addEventListener('change', update);
    return () => mq.removeEventListener('change', update);
  }, []);

  return compact;
}

/**
 * Measures the chart's wrapper so axis ticks can be thinned to what fits.
 * Starts at 0 (unknown) and fills in after mount; callers fall back to a
 * nominal width until then, same as useIsCompactChart.
 */
export function useChartWidth(): [RefObject<HTMLDivElement | null>, number] {
  const ref = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);

  useEffect(() => {
    const node = ref.current;
    if (!node) return;
    const update = () => setWidth(node.clientWidth);
    update();
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(update);
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  return [ref, width];
}

/** Scales a Nivo `{top,right,bottom,left}` margin box down for the compact layout. */
export function scaleMargin<T extends { top: number; right: number; bottom: number; left: number }>(
  margin: T,
  compact: boolean,
): T {
  if (!compact) return margin;
  const s = responsiveScale.margin;
  return {
    ...margin,
    top: Math.round(margin.top * s),
    right: Math.round(margin.right * s),
    bottom: Math.round(margin.bottom * s),
    left: Math.round(margin.left * s),
  };
}
