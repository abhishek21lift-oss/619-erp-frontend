// frontend/src/components/ui/DonutChart.tsx
//
// Reusable, responsive donut chart. Used everywhere we want a quick "share of
// total" read — membership mix, revenue split, conversion funnel, payment
// methods, etc. Drawn as plain SVG so this legacy wrapper ships no charting
// runtime of its own; new charts use the shared visualizations system.
//
// Design choices:
//   - One clear total in the middle (because that's what the eye looks for).
//   - Soft, distinct accents — no full saturation.
//   - Legend wraps under the chart on mobile, sits to the right on desktop.
//   - Tooltips show absolute value AND percent.
//   - Empty state baked in: zero-sum data renders a friendly placeholder
//     instead of an unreadable empty ring.

'use client';

import * as React from 'react';
import { series } from '@/lib/palette';
import { cn } from './cn';

export interface DonutDatum {
  /** Display label, also serves as the legend entry. */
  name: string;
  /** Absolute value. Negative values are clamped to 0. */
  value: number;
  /** Optional override color. Falls back to the palette below. */
  color?: string;
}

export interface DonutChartProps {
  data: DonutDatum[];
  /** Total shown in the middle. If omitted, it sums `data`. */
  centerValue?: React.ReactNode;
  /** Caption under the center number, e.g. "Active members". */
  centerLabel?: string;
  /** A user-friendly formatter for tooltip values, e.g. (n) => `₹${n}`. */
  valueFormatter?: (value: number) => string;
  /** When true, renders a slim ring; when false, a thicker donut. */
  thin?: boolean;
  /** Force a specific height. Defaults to 240px and grows on desktop. */
  height?: number;
  /** Extra classes for the wrapping div. */
  className?: string;
  /** Hide the legend entirely. */
  hideLegend?: boolean;
}

/**
 * Slice colours, in order.
 *
 * This used to be a local list of eight entries whose comments named eight
 * hues — "cyan", "purple", "teal", "indigo" — while five of them held the
 * identical brand blue. A donut with five or more slices drew four slices the
 * eye could not tell apart, and the legend then named four things that looked
 * the same. The comments were the only place those hues ever existed.
 *
 * It now reads the app's own categorical ramp, which exists for exactly this
 * ("where a chart is genuinely categorical rather than semantic") and is held
 * distinct by a test. Six colours instead of eight, all of them different,
 * which is six more usable slices than before.
 */
const PALETTE = series;

const CX = 100;
const CY = 92;
const OUTER = 86;

function polar(radius: number, angle: number): [number, number] {
  return [CX + radius * Math.cos(angle), CY + radius * Math.sin(angle)];
}

function slicePath(start: number, end: number, inner: number): string {
  const [ox1, oy1] = polar(OUTER, start);
  const [ox2, oy2] = polar(OUTER, end);
  const [ix1, iy1] = polar(inner, start);
  const [ix2, iy2] = polar(inner, end);
  const large = end - start > Math.PI ? 1 : 0;
  return [
    `M ${ox1.toFixed(2)} ${oy1.toFixed(2)}`,
    `A ${OUTER} ${OUTER} 0 ${large} 1 ${ox2.toFixed(2)} ${oy2.toFixed(2)}`,
    `L ${ix2.toFixed(2)} ${iy2.toFixed(2)}`,
    `A ${inner} ${inner} 0 ${large} 0 ${ix1.toFixed(2)} ${iy1.toFixed(2)}`,
    'Z',
  ].join(' ');
}

export function DonutChart({
  data,
  centerValue,
  centerLabel,
  valueFormatter,
  thin = false,
  height = 240,
  className,
  hideLegend = false,
}: DonutChartProps) {
  // Clamp negative / non-finite to 0; zero rows would draw as invisible slivers.
  const cleaned = React.useMemo(
    () =>
      data
        .map((d) => ({ ...d, value: Number.isFinite(d.value) && d.value > 0 ? d.value : 0 }))
        .filter((d) => d.value > 0),
    [data],
  );

  const total = React.useMemo(
    () => cleaned.reduce((sum, d) => sum + d.value, 0),
    [cleaned],
  );

  const fmt = valueFormatter ?? ((v: number) => v.toLocaleString());
  const inner = OUTER * (thin ? 0.7 : 0.6);

  // Empty state — keep the layout stable for the parent.
  if (cleaned.length === 0 || total === 0) {
    return (
      <div
        role="img"
        aria-label="No data to display"
        className={cn(
          'grid place-items-center rounded-xl bg-[var(--bg-subtle)] text-xs text-[var(--text-muted)]',
          className,
        )}
        style={{ minHeight: height }}
      >
        No data yet
      </div>
    );
  }

  let angle = -Math.PI / 2;
  const slices = cleaned.map((d, idx) => {
    const start = angle;
    const sweep = (d.value / total) * Math.PI * 2;
    angle = start + sweep;
    return {
      name: d.name,
      value: d.value,
      color: d.color ?? PALETTE[idx % PALETTE.length],
      start,
      end: start + sweep,
      percent: ((d.value / total) * 100).toFixed(1),
    };
  });

  return (
    <div className={cn('relative w-full', className)} style={{ height }}>
      <svg
        viewBox="0 0 200 200"
        preserveAspectRatio="xMidYMid meet"
        className="h-full w-full"
        role="img"
        aria-label={`Donut chart, ${cleaned.length} segments, total ${fmt(total)}`}
      >
        {slices.length === 1 ? (
          <circle
            data-testid="slice"
            data-name={slices[0].name}
            fill="none"
            stroke={slices[0].color}
            strokeWidth={OUTER - inner}
            r={(OUTER + inner) / 2}
            cx={CX}
            cy={CY}
          >
            <title>{`${slices[0].name}: ${fmt(slices[0].value)} (${slices[0].percent}%)`}</title>
          </circle>
        ) : (
          slices.map((s) => (
            <path
              key={s.name}
              data-testid="slice"
              data-name={s.name}
              d={slicePath(s.start, s.end, inner)}
              fill={s.color}
              // The separator ring must be the SURFACE colour, not literal white:
              // a literal white is invisible on a light card but draws a glaring
              // white outline around every segment in dark mode.
              stroke="var(--bg-elevated)"
              strokeWidth={2}
            >
              <title>{`${s.name}: ${fmt(s.value)} (${s.percent}%)`}</title>
            </path>
          ))
        )}
      </svg>

      {/* Center label — overlay so it survives reflows. */}
      <div
        className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center"
        style={{ paddingBottom: hideLegend ? 0 : 28 }}
      >
        <span className="text-2xl font-semibold tabular-nums" style={{ color: 'var(--text-primary)' }}>
          {centerValue ?? fmt(total)}
        </span>
        {centerLabel && (
          <span
            className="mt-0.5 text-[12px] font-medium uppercase tracking-wider"
            style={{ color: 'var(--text-muted)' }}
          >
            {centerLabel}
          </span>
        )}
      </div>

      {!hideLegend && (
        <div
          className="absolute inset-x-0 bottom-0 flex flex-wrap items-center justify-center gap-x-3 gap-y-0.5 text-[12px] leading-tight"
          style={{ color: 'var(--text-secondary)' }}
        >
          {slices.map((s) => (
            <span key={s.name} className="inline-flex items-center gap-1.5">
              <span
                aria-hidden
                className="inline-block h-2 w-2 shrink-0 rounded-full"
                style={{ background: s.color }}
              />
              {s.name}
            </span>
          ))}
        </div>
      )}
    </div>
  );
}
