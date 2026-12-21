'use client';

// Small visual primitives shared by the dashboard and its cockpit cards.
// They import the dashboard's pastel theme directly, which is why
// palette.test.ts confines them to components/dashboards/.

import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { ArrowUpRight, ArrowDownRight } from 'lucide-react';
import { palette } from '@/lib/palette';
import {
  pastel as vivid, skeletonFill, softIcon, tileSurface, trendDown, trendUp,
} from '@/components/dashboards/pastelTheme';

/** The house easing curve, already used inline throughout the dashboard. */
export const EASE = [0.16, 1, 0.3, 1] as const;

// Named for what the colour means, not what hue it is. The old keys were
// maroon/crimson/purple/rose/cyan, which stopped being useful the moment five
// of them resolved to the same blue.
export const C = {
  // Ink is the action colour in the pastel pass; status still reads its own
  // semantic family.
  primary:    vivid.ink,
  success:    palette.emerald[500],
  successText: palette.emerald[700],
  warning:    palette.amber[500],
  warningText: palette.amber[700],
  danger:     palette.red[600],
  ink:        vivid.ink,
  muted:      vivid.muted,
};

export function fmtINR(n: number | string | null | undefined) {
  return '₹' + Number(n ?? 0).toLocaleString('en-IN', { maximumFractionDigits: 0 });
}
export function fmtCompact(n: number | string | null | undefined) {
  const v = Number(n ?? 0);
  if (v >= 1e7) return '₹' + (v / 1e7).toFixed(2).replace(/\.00$/, '') + 'Cr';
  if (v >= 1e5) return '₹' + (v / 1e5).toFixed(2).replace(/\.00$/, '') + 'L';
  if (v >= 1e3) return '₹' + (v / 1e3).toFixed(1).replace(/\.0$/, '') + 'K';
  return fmtINR(v);
}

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

export function SectionLabel({ children, icon, tone = C.primary }: {
  children: ReactNode; icon?: ReactNode;
  /** The section's family colour, 600+ so the 12px glyph clears AA on white. */
  tone?: string;
}) {
  // A quiet overline, not a second headline: the cards below already carry
  // 18px titles, and two display sizes this close competed instead of
  // grouping. Inter, because 21st section labels are neutral UI text.
  return (
    <h2 className="mb-2 flex items-center gap-1.5 px-1 text-[12px] font-[800] uppercase tracking-[0.15em]"
      // Fixed warm ink: the ambient canvas is light in both themes.
      style={{ color: C.muted }}>
      {icon && (
        <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-[7px] [&>svg]:h-3 [&>svg]:w-3"
          style={softIcon(tone, tone)} aria-hidden>
          {icon}
        </span>
      )}
      {children}
    </h2>
  );
}

/** Counts to `value` on mount and on every change. Respects reduced motion by
 *  landing on the number immediately. */
export function CountUp({ value, format, reduce }: {
  value: number;
  format: (n: number) => string;
  reduce: boolean;
}) {
  const [shown, setShown] = useState(value);
  const fromRef = useRef(value);

  useEffect(() => {
    const from = fromRef.current;
    fromRef.current = value;
    if (reduce || from === value) { setShown(value); return; }

    const t0 = performance.now();
    let raf = 0;
    const step = (now: number) => {
      const p = Math.min((now - t0) / 650, 1);
      // easeOutCubic: quick to nearly-there, then settles. A linear ramp on a
      // money figure reads like a slot machine.
      const e = 1 - Math.pow(1 - p, 3);
      setShown(from + (value - from) * e);
      if (p < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [value, reduce]);

  return <>{format(Math.round(shown))}</>;
}
