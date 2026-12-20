'use client';

// Small visual primitives shared by the dashboard and its cockpit cards.
// They import the dashboard's pastel theme directly, which is why
// palette.test.ts confines them to components/dashboards/.

import type { CSSProperties, ReactNode } from 'react';
import { ArrowUpRight, ArrowDownRight } from 'lucide-react';
import { skeletonFill, tileSurface, trendDown, trendUp } from '@/components/dashboards/pastelTheme';

/** Month-on-month change. */
export function TrendBadge({ pct }: { pct: number | null }) {
  if (pct === null) return null;
  const up = pct >= 0;
  return (
    <span className="inline-flex items-center gap-0.5 rounded-full px-2 py-0.5 text-[12px] font-[750] tabular-nums"
      style={up ? trendUp : trendDown}>
      {up ? <ArrowUpRight size={10} /> : <ArrowDownRight size={10} />}{Math.abs(pct).toFixed(0)}%
    </span>
  );
}

export function Glass({ children, className = '', style, onClick, wash }: {
  children: ReactNode; className?: string; style?: CSSProperties;
  /** The card's family colour, as a soft wash. Colour here is temperature,
   *  not emphasis: the tint stays light enough for the fixed dark ink. */
  wash?: string;
  /** Makes the whole surface a pointer target. Deliberately NOT given a
   *  button role: these cards contain their own buttons, and a button
   *  inside a button is invalid and unreachable by keyboard. Anything
   *  offered this way is also reachable from a real control inside the
   *  card — see TodayRevenue, where the card and its Collected half go to
   *  the same place.
   *
   *  `data-a11y-exempt` is the per-element form of the marker
   *  keyboard-access.test.ts reads. It is on this element, not the file, so
   *  a new click-only surface elsewhere still fails the scan. */
  onClick?: () => void;
}) {
  return (
    // eslint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/no-static-element-interactions -- inner control is the keyboard path
    <div className={`rounded-[20px] sm:rounded-[24px] ${className}`}
      onClick={onClick}
      data-a11y-exempt="function is reachable from an inner control"
      style={{
        // shortcut: the dashboard body stays a light glass island in dark
        // mode. Descendants must use the fixed C.ink/C.muted values, not theme
        // text tokens (cream on white is invisible). Convert to --bg-card
        // with a full theme-aware pass before giving this screen a dark glass
        // treatment.
        ...tileSurface(wash),
        ...style,
      }}>
      {children}
    </div>
  );
}

export function Skel({ w = 'w-full', h = 'h-4', r = 'rounded-xl' }: { w?: string; h?: string; r?: string }) {
  return <div className={`${w} ${h} ${r} animate-pulse`} style={{ background: skeletonFill }} />;
}
